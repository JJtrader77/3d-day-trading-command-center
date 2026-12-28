"use client";
import { useState } from "react";
import { useStore } from "@/lib/data/store";
import type { Goals } from "@/lib/types";
import { achievements, goalProgress } from "@/lib/analytics/goals";
import { money, pct, signed, tone } from "@/lib/format";
import { Bar, Empty, Field, NumberInput, PageTitle, Panel } from "@/components/ui";

const FIELDS: [keyof Goals, string][] = [["annualProfit", "Annual profit target ($)"], ["monthlyProfit", "Monthly profit target ($)"], ["weeklyProfit", "Weekly profit target ($)"], ["dailyProfit", "Daily profit target ($)"], ["winRate", "Win rate goal (%)"], ["tradesPerDay", "Quality trades per day (max)"], ["tradingDaysPerMonth", "Trading days per month"], ["consistency", "Consistency goal (% profitable days)"]];

export default function GoalsPage() {
  const { data, saveSettings } = useStore();
  const [g, setG] = useState(data.settings.goals);
  const [maxDaily, setMaxDaily] = useState(data.settings.risk.maxDailyLoss);
  const [maxTrade, setMaxTrade] = useState(data.settings.risk.maxRiskPerTrade);
  const [saved, setSaved] = useState(false);
  const goals = data.settings.goals;
  const p = goalProgress(data.trades, goals);
  const fmt = (v: number | null, u: string) => (u === "$" ? money(v) : u === "%" ? pct(v) : String(v ?? 0));
  const daysLeft = Math.ceil((new Date(`${goals.year}-01-01T00:00`).getTime() - Date.now()) / 86400_000);

  return (
    <div className="space-y-4">
      <PageTitle sub={p.started ? "Progress from your recorded trades." : `${goals.year} starts in ${daysLeft} day${daysLeft === 1 ? "" : "s"}. Set your numbers now; annual progress begins then.`}>{goals.year} Goals</PageTitle>
      <Panel title="Progress">
        {!p.items.length ? <Empty>No targets yet. Enter your own numbers below; nothing is assumed for you.</Empty> : (
          <div className="grid gap-4 md:grid-cols-2">
            {p.items.map((i) => (
              <div key={i.label}>
                <div className="mb-1 flex justify-between text-sm"><span className="text-white">{i.label}</span><span className="num">{fmt(i.value, i.unit)} / {fmt(i.target, i.unit)}</span></div>
                <Bar percent={i.percent} label={i.label} color={i.percent >= 100 ? "bg-neon" : "bg-volt"} />
                <div className="num mt-1 text-xs text-mute">{i.percent.toFixed(0)}% · {i.remaining > 0 ? `${i.unit === "%" ? `${i.remaining.toFixed(1)} points` : fmt(i.remaining, i.unit)} remaining` : "reached"}</div>
              </div>
            ))}
          </div>
        )}
        {goals.tradesPerDay != null && <p className={`mt-3 text-sm ${p.todayTrades > goals.tradesPerDay ? "text-loss" : "text-mute"}`}>Trades today: {p.todayTrades} of {goals.tradesPerDay} max.{p.todayTrades >= goals.tradesPerDay && " You are at your limit."}</p>}
      </Panel>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title={`${goals.year} month by month`} action={<span className={`num text-sm ${tone(p.net)}`}>{signed(p.net)}</span>}>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {p.months.map((m) => (
              <div key={m.key} className={`rounded-lg border p-2 ${m.hit ? "border-neon/60 bg-neon/10" : "border-white/10"}`}>
                <div className="text-xs text-mute">{new Date(`${m.key}-15T12:00`).toLocaleString("en-US", { month: "short" })}{m.hit && " ★"}</div>
                <div className={`num text-sm ${tone(m.net)}`}>{m.days ? signed(m.net) : "—"}</div>
                {goals.monthlyProfit ? <Bar percent={(m.net / goals.monthlyProfit) * 100} label={m.key} /> : null}
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Milestones and achievements">
          {!p.milestones.length && <p className="mb-2 text-sm text-mute">Set an annual target to unlock profit milestones.</p>}
          <ul className="mb-3 space-y-1 text-sm">{p.milestones.map((m) => <li key={m.label} className={m.reached ? "text-neon" : "text-mute"}>{m.reached ? "★" : "☆"} {m.label} · <span className="num">{money(m.amount, 0)}</span></li>)}</ul>
          <div className="grid gap-2 sm:grid-cols-2">{achievements(data.trades).map((a) => (
            <div key={a.title} className={`rounded-lg border p-2 ${a.earned ? "border-neon/60 bg-neon/10" : "border-white/10"}`}>
              <div className="text-sm font-semibold text-white">{a.earned ? "★ " : ""}{a.title}</div><div className="text-xs text-mute">{a.desc} · {a.have}/{a.need}</div>
            </div>
          ))}</div>
        </Panel>
      </div>
      <Panel title="Your targets (change any time)">
        <form onSubmit={async (e) => { e.preventDefault(); await saveSettings({ ...data.settings, goals: g, risk: { ...data.settings.risk, maxDailyLoss: maxDaily, maxRiskPerTrade: maxTrade } }); setSaved(true); }} onChange={() => setSaved(false)}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FIELDS.map(([k, label]) => <Field key={k} label={label}><NumberInput aria-label={label} placeholder="not set" value={g[k]} onChange={(v) => setG((x) => ({ ...x, [k]: v }))} /></Field>)}
            <Field label="Maximum daily loss ($)"><NumberInput value={maxDaily} onChange={setMaxDaily} placeholder="not set" /></Field>
            <Field label="Maximum risk per trade ($)"><NumberInput value={maxTrade} onChange={setMaxTrade} placeholder="not set" /></Field>
            <Field label="Goal year"><NumberInput value={g.year} onChange={(v) => v && setG((x) => ({ ...x, year: Math.round(v) }))} /></Field>
          </div>
          <div className="mt-3 flex items-center gap-3"><button className="btn btn-go">Save goals</button>{saved && <span role="status" className="text-sm text-neon">Saved</span>}</div>
          <p className="mt-2 text-xs text-mute">Targets measure progress. They are never a reason to add risk or force trades.</p>
        </form>
      </Panel>
    </div>
  );
}
