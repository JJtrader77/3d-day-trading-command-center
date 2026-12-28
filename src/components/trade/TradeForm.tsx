"use client";
import { useState } from "react";
import { useStore } from "@/lib/data/store";
import { EMOTIONS, MISTAKES, type Trade, type Emotion } from "@/lib/types";
import { INSTRUMENTS, getInstrument } from "@/lib/instruments";
import { netPnl, plannedRR, riskAmount, isClosed } from "@/lib/analytics/stats";
import { allowedRisk, checkProposed } from "@/lib/analytics/risk";
import { toLocalInput, dayKey } from "@/lib/time";
import { money, num, signed, tone } from "@/lib/format";
import { Field, NumberInput, Screenshots, Warn } from "@/components/ui";
import { readiness } from "@/components/CheckIn";

type Draft = Omit<Trade, "entryPrice" | "size" | "pointValue" | "fees"> & { entryPrice: number | null; size: number | null; pointValue: number | null; fees: number | null };

export function TradeForm({ initial, onDone }: { initial?: Trade; onDone: () => void }) {
  const { data, put, mode, repo } = useStore();
  const [t, setT] = useState<Draft>(initial ?? {
    id: crypto.randomUUID(), instrument: "MNQ", direction: "long", entryTime: new Date().toISOString(), exitTime: null,
    entryPrice: null, exitPrice: null, stopLoss: null, takeProfit: null, size: 1, pointValue: getInstrument("MNQ")!.pointValue, fees: 0, pnlOverride: null,
    strategyId: null, entryReason: "", exitReason: "", emotionBefore: "", emotionDuring: "", mistakes: [], lessons: "", followedPlan: null, screenshots: [], isDemo: mode === "demo",
  });
  const [custom, setCustom] = useState(!getInstrument(t.instrument));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setT((x) => ({ ...x, [k]: v }));

  const complete = t.entryPrice != null && t.size != null && t.pointValue != null && t.size > 0 && t.pointValue > 0;
  const full = complete ? ({ ...t, fees: t.fees ?? 0 } as Trade) : null;
  const risk = full && riskAmount(full), rr = full && plannedRR(full);
  const start = data.settings.startingBalance ?? 0;
  const others = data.trades.filter((x) => x.id !== t.id);
  // Limit warnings apply to trades being planned or taken today.
  const warnings = full && dayKey(full.entryTime) === dayKey(new Date()) && !isClosed(full) ? checkProposed(full, others, data.settings.risk, start) : [];
  const allowed = allowedRisk(others, data.settings.risk, start);
  const pre = data.psych.find((p) => p.date === dayKey(new Date()) && p.phase === "pre");
  const stateWarn = !initial && pre ? readiness(pre.ratings) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!full) return setError("Entry price, position size and point value are required.");
    if (!full.instrument.trim()) return setError("Enter an instrument.");
    const closed = full.exitPrice != null || full.pnlOverride != null;
    if (closed && !full.exitTime) return setError("A closed trade needs an exit time.");
    if (!closed && full.exitTime) return setError("Enter an exit price (or broker P&L), or clear the exit time.");
    if (full.exitTime && full.exitTime < full.entryTime) return setError("Exit time is before entry time.");
    setBusy(true);
    try {
      await put("trades", full);
      if (initial) for (const r of initial.screenshots) if (!full.screenshots.includes(r)) await repo!.removeImage(r);
      onDone();
    } catch (x) { setError(x instanceof Error ? x.message : "Could not save"); setBusy(false); }
  }

  const emo = (label: string, k: "emotionBefore" | "emotionDuring") => (
    <Field label={label}><select className="input capitalize" value={t[k]} onChange={(e) => set(k, e.target.value as Emotion)}><option value="">—</option>{EMOTIONS.map((x) => <option key={x}>{x}</option>)}</select></Field>
  );
  const price = (label: string, k: "entryPrice" | "exitPrice" | "stopLoss" | "takeProfit" | "size" | "pointValue" | "fees" | "pnlOverride") => (
    <Field label={label}><NumberInput aria-label={label} value={t[k]} onChange={(v) => set(k, v)} /></Field>
  );
  const area = (label: string, k: "entryReason" | "exitReason" | "lessons") => (
    <Field label={label}><textarea className="input" rows={2} value={t[k]} onChange={(e) => set(k, e.target.value)} /></Field>
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      {stateWarn && <Warn items={[`From your check-in: ${stateWarn}`]} />}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Instrument">
          <select className="input" value={custom ? "other" : t.instrument} onChange={(e) => {
            const i = getInstrument(e.target.value);
            setCustom(!i);
            setT((x) => ({ ...x, instrument: i?.symbol ?? "", pointValue: i?.pointValue ?? 1 }));
          }}>{INSTRUMENTS.map((i) => <option key={i.symbol}>{i.symbol}</option>)}<option value="other">Other…</option></select>
        </Field>
        {custom && <Field label="Symbol"><input className="input" value={t.instrument} maxLength={20} onChange={(e) => set("instrument", e.target.value.toUpperCase())} /></Field>}
        <Field label="Direction"><select className="input" value={t.direction} onChange={(e) => set("direction", e.target.value as Trade["direction"])}><option value="long">Long</option><option value="short">Short</option></select></Field>
        <Field label="Entry time"><input type="datetime-local" required className="input" value={toLocalInput(t.entryTime)} onChange={(e) => e.target.value && set("entryTime", new Date(e.target.value).toISOString())} /></Field>
        <Field label="Exit time (blank = open)"><input type="datetime-local" className="input" value={toLocalInput(t.exitTime)} onChange={(e) => set("exitTime", e.target.value ? new Date(e.target.value).toISOString() : null)} /></Field>
        {price("Entry price", "entryPrice")}{price("Exit price", "exitPrice")}{price("Stop loss", "stopLoss")}{price("Take profit", "takeProfit")}
        {price("Position size", "size")}{price("$ per point", "pointValue")}{price("Fees ($)", "fees")}{price("Broker net P&L (optional)", "pnlOverride")}
      </div>
      <div className="num flex flex-wrap gap-x-6 gap-y-1 rounded-lg border border-white/10 bg-black/40 p-3 text-sm">
        <span>Risk: <b className="text-white">{money(risk)}</b></span>
        <span>Planned R:R: <b className="text-white">{rr ? `1 : ${num(rr)}` : "—"}</b></span>
        <span>Net P&L: <b className={tone(full && isClosed(full) ? netPnl(full) : null)}>{full && isClosed(full) ? signed(netPnl(full)) : "open"}</b></span>
        {allowed != null && <span>Risk room now: <b className="text-white">{money(allowed)}</b></span>}
      </div>
      <Warn items={warnings} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Strategy"><select className="input" value={t.strategyId ?? ""} onChange={(e) => set("strategyId", e.target.value || null)}><option value="">Untagged</option>{data.strategies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label="Followed your plan?"><select className="input" value={t.followedPlan == null ? "" : String(t.followedPlan)} onChange={(e) => set("followedPlan", e.target.value === "" ? null : e.target.value === "true")}><option value="">—</option><option value="true">Yes</option><option value="false">No</option></select></Field>
        {area("Reason for entering", "entryReason")}{area("Reason for exiting", "exitReason")}
        {emo("Emotion before", "emotionBefore")}{emo("Emotion during", "emotionDuring")}
      </div>
      <fieldset><legend className="mb-1 text-xs text-mute">Mistakes made</legend><div className="flex flex-wrap gap-1.5">
        {[...new Set([...MISTAKES, ...t.mistakes])].map((m) => {
          const on = t.mistakes.includes(m);
          return <button type="button" key={m} aria-pressed={on} onClick={() => set("mistakes", on ? t.mistakes.filter((x) => x !== m) : [...t.mistakes, m])} className={`rounded-full border px-2.5 py-1 text-xs ${on ? "border-loss bg-loss/20 text-white" : "border-white/15 text-mute"}`}>{m}</button>;
        })}
      </div></fieldset>
      {area("Lessons learned", "lessons")}
      <Field label="Screenshots"><span /></Field>
      <Screenshots refs={t.screenshots} onChange={(r) => set("screenshots", r)} />
      {error && <p role="alert" className="text-sm text-loss">{error}</p>}
      <div className="flex gap-2"><button className="btn btn-go" disabled={busy}>{initial ? "Save changes" : "Save trade"}</button><button type="button" className="btn btn-ghost" onClick={onDone}>Cancel</button></div>
    </form>
  );
}
