"use client";
import { useState } from "react";
import { useStore } from "@/lib/data/store";
import { allowedRisk, checkProposed, lossUsage, positionSize, stopFor, targetFor, violations } from "@/lib/analytics/risk";
import { drawdown } from "@/lib/analytics/stats";
import { INSTRUMENTS, getInstrument } from "@/lib/instruments";
import type { Direction, RiskRules } from "@/lib/types";
import { money, num } from "@/lib/format";
import { Bar, Empty, Field, NumberInput, PageTitle, Panel, Warn } from "@/components/ui";

const Out = ({ k, v }: { k: string; v: React.ReactNode }) => <div><div className="text-xs text-mute">{k}</div><div className="num text-lg font-semibold text-white">{v}</div></div>;

export default function Risk() {
  const { data, saveSettings } = useStore();
  const { trades, settings } = data;
  const [rules, setRules] = useState(settings.risk);
  const [symbol, setSymbol] = useState("MNQ");
  const [dir, setDir] = useState<Direction>("long");
  const [entry, setEntry] = useState<number | null>(null);
  const [stop, setStop] = useState<number | null>(null);
  const [risk, setRisk] = useState<number | null>(settings.risk.maxRiskPerTrade);
  const [rr, setRr] = useState<number | null>(2);
  const [size, setSize] = useState<number | null>(1);
  const [saved, setSaved] = useState(false);

  const inst = getInstrument(symbol)!;
  const step = inst.kind === "crypto" ? 0.0001 : 1;
  const start = settings.startingBalance ?? 0;
  const wrongSide = entry != null && stop != null && (dir === "long" ? stop >= entry : stop <= entry);
  const ps = !wrongSide && entry != null && stop != null && risk != null ? positionSize({ riskDollars: risk, entry, stop, pointValue: inst.pointValue, step }) : null;
  const target = !wrongSide && entry != null && stop != null && rr != null ? targetFor(entry, stop, rr) : null;
  const stopSug = entry != null && risk != null && size != null ? stopFor(entry, dir, risk, size, inst.pointValue) : null;
  const warnings = ps && entry != null ? (ps.size === 0 ? ["Even one unit risks more than your chosen amount. Skip the trade or use the micro contract."] : checkProposed({ entryPrice: entry, stopLoss: stop, takeProfit: target, direction: dir, size: ps.size, pointValue: inst.pointValue }, trades, settings.risk, start)) : [];
  const u = lossUsage(trades), dd = drawdown(trades, start), allowed = allowedRisk(trades, settings.risk, start);
  const recent = violations(trades, settings.risk).slice(-10).reverse();
  const meter = (label: string, used: number, limit: number | null) => (
    <div><div className="mb-1 flex justify-between text-sm"><span>{label}</span><span className="num">{money(used)} / {limit == null ? "not set" : money(limit)}</span></div>
      {limit != null && limit > 0 && <><Bar percent={(used / limit) * 100} label={label} color={used >= limit ? "bg-loss" : used >= limit * 0.7 ? "bg-warn" : "bg-neon"} />{used >= limit && <p className="mt-1 text-xs font-semibold text-loss">Limit reached. Stop trading.</p>}</>}</div>
  );

  return (
    <div className="space-y-4">
      <PageTitle sub="Size every trade from the stop, never from how much you want to make back.">Risk Management Center</PageTitle>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Limits and drawdown">
          <div className="space-y-3">{meter("Today's loss", u.dayLoss, settings.risk.maxDailyLoss)}{meter("This week's loss", u.weekLoss, settings.risk.maxWeeklyLoss)}{meter("Current drawdown", dd.current, settings.risk.maxDrawdown)}</div>
          <div className="mt-4 grid grid-cols-2 gap-3"><Out k="Max risk for your next trade" v={money(allowed)} /><Out k="Worst drawdown to date" v={money(dd.max)} /></div>
        </Panel>
        <Panel title="Your rules">
          <form onSubmit={async (e) => { e.preventDefault(); await saveSettings({ ...settings, risk: rules }); setRisk(rules.maxRiskPerTrade); setSaved(true); }} onChange={() => setSaved(false)}>
            <div className="grid grid-cols-2 gap-3">{([["maxRiskPerTrade", "Risk per trade ($)"], ["maxDailyLoss", "Daily loss limit ($)"], ["maxWeeklyLoss", "Weekly loss limit ($)"], ["maxDrawdown", "Max drawdown ($)"]] as [keyof RiskRules, string][]).map(([k, l]) => <Field key={k} label={l}><NumberInput aria-label={l} placeholder="not set" value={rules[k]} onChange={(v) => setRules((r) => ({ ...r, [k]: v }))} /></Field>)}</div>
            <div className="mt-3 flex items-center gap-3"><button className="btn btn-go">Save rules</button>{saved && <span role="status" className="text-sm text-neon">Saved</span>}</div>
          </form>
        </Panel>
      </div>
      <Panel title="Position size · stop · target · risk-to-reward">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          <Field label="Instrument"><select className="input" value={symbol} onChange={(e) => setSymbol(e.target.value)}>{INSTRUMENTS.map((i) => <option key={i.symbol}>{i.symbol}</option>)}</select></Field>
          <Field label="Direction"><select className="input" value={dir} onChange={(e) => setDir(e.target.value as Direction)}><option value="long">Long</option><option value="short">Short</option></select></Field>
          <Field label="Entry"><NumberInput aria-label="Entry" value={entry} onChange={setEntry} /></Field>
          <Field label="Stop"><NumberInput aria-label="Stop" value={stop} onChange={setStop} /></Field>
          <Field label="Risk ($)"><NumberInput aria-label="Risk dollars" value={risk} onChange={setRisk} /></Field>
          <Field label="Target multiple (R)"><NumberInput value={rr} onChange={setRr} /></Field>
          <Field label="Size (for stop finder)"><NumberInput value={size} onChange={setSize} /></Field>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 rounded-lg border border-white/10 bg-black/40 p-4 md:grid-cols-5">
          <Out k="Position size" v={ps ? `${ps.size} ${inst.kind === "crypto" ? symbol : ps.size === 1 ? "contract" : "contracts"}` : "—"} />
          <Out k="Actual risk" v={money(ps?.actualRisk)} />
          <Out k="Take-profit price" v={target == null ? "—" : num(target)} />
          <Out k="Potential reward" v={money(ps && rr != null ? ps.actualRisk * rr : null)} />
          <Out k="Stop for risk ÷ size" v={stopSug == null ? "—" : num(stopSug)} />
        </div>
        <div className="mt-3"><Warn items={[...(wrongSide ? [`For a ${dir} the stop must be ${dir === "long" ? "below" : "above"} entry.`] : []), ...warnings]} /></div>
        <p className="mt-2 text-xs text-mute">${inst.pointValue} per point per unit, tick {inst.tickSize}. Excludes fees and slippage, so real losses can be larger than the risk shown.</p>
      </Panel>
      <Panel title="Recent rule violations">{!recent.length ? <Empty>None found.</Empty> : <ul className="space-y-1 text-sm">{recent.map((v, i) => <li key={i}><span className="num text-mute">{v.day}</span> · {v.detail}</li>)}</ul>}</Panel>
    </div>
  );
}
