"use client";
import { useState } from "react";
import { useStore } from "@/lib/data/store";
import { disciplineScore } from "@/lib/analytics/discipline";
import { NEGATIVE_METRICS, PSYCH_METRICS } from "@/lib/types";
import { dayKey } from "@/lib/time";
import { Bar, Empty, PageTitle, Panel } from "@/components/ui";
import { CheckIn, METRIC_LABEL } from "@/components/CheckIn";

export default function Psychology() {
  const { data, remove } = useStore();
  const [phase, setPhase] = useState<"pre" | "post">(data.psych.some((p) => p.date === dayKey(new Date()) && p.phase === "pre") ? "post" : "pre");
  const today = dayKey(new Date());
  const score = disciplineScore(today, data.trades, data.psych, data.settings.risk);
  const days = [...new Set([...data.psych.map((p) => p.date), ...data.trades.map((t) => dayKey(t.entryTime))])].sort().reverse().slice(0, 14);
  const recent = data.psych.filter((p) => days.includes(p.date));
  return (
    <div className="space-y-4">
      <PageTitle sub="Check in before and after each session.">Trading Psychology</PageTitle>
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <Panel title="Today's check-in" action={<div className="flex gap-2">{(["pre", "post"] as const).map((p) => <button key={p} className={`btn ${phase === p ? "btn-go" : "btn-ghost"}`} aria-pressed={phase === p} onClick={() => setPhase(p)}>{p === "pre" ? "Before" : "After"}</button>)}</div>}><CheckIn key={phase} phase={phase} /></Panel>
        <Panel title="Today's discipline score">
          <div className="num text-5xl font-bold text-white">{score.score ?? "—"}<span className="text-lg text-mute">/100</span></div>
          <div className="mt-3 space-y-3">{score.parts.map((p) => <div key={p.label}><div className="flex justify-between text-sm"><span>{p.label}</span><span className="num">{p.score.toFixed(0)}/{p.max}</span></div><Bar percent={(p.score / p.max) * 100} label={p.label} /><div className="text-xs text-mute">{p.detail}</div></div>)}</div>
          <p className="mt-3 text-xs text-mute">Weights: plan 40, rules and mistakes 30, self-ratings 20, journaling 10. Parts with no data are left out and the rest rescaled.</p>
        </Panel>
      </div>
      <Panel title="14-day discipline">
        {!days.length ? <Empty>No history yet.</Empty> : <div className="flex h-36 items-end gap-1">{[...days].reverse().map((d) => { const s = disciplineScore(d, data.trades, data.psych, data.settings.risk).score; return <div key={d} className="flex h-full flex-1 flex-col items-center justify-end" title={`${d}: ${s ?? "no score"}`}><span className="num text-[10px] text-mute">{s ?? ""}</span><div className="w-full max-w-8 rounded-t bg-volt" style={{ height: `${(s ?? 0) * 0.8}%` }} /><span className="text-[10px] text-mute">{d.slice(8)}</span></div>; })}</div>}
      </Panel>
      <Panel title="Average ratings (same period)">
        {!recent.length ? <Empty>No check-ins yet.</Empty> : <div className="grid gap-3 sm:grid-cols-2">{PSYCH_METRICS.map((m) => { const v = recent.reduce((a, p) => a + p.ratings[m], 0) / recent.length; return <div key={m}><div className="flex justify-between text-sm"><span>{METRIC_LABEL[m]}{NEGATIVE_METRICS.includes(m) && <span className="text-xs text-mute"> (lower is better)</span>}</span><span className="num">{v.toFixed(1)}</span></div><Bar percent={v * 10} label={METRIC_LABEL[m]} color={NEGATIVE_METRICS.includes(m) ? "bg-warn" : "bg-neon"} /></div>; })}</div>}
      </Panel>
      <Panel title="History">
        {!data.psych.length ? <Empty>No check-ins yet.</Empty> : <div className="max-h-80 overflow-auto"><table className="grid-table"><thead><tr><th>Date</th><th>Phase</th><th>Plan</th><th>Notes</th><th /></tr></thead><tbody>{[...data.psych].sort((a, b) => b.date.localeCompare(a.date)).map((p) => <tr key={p.id}><td className="num">{p.date}</td><td>{p.phase === "pre" ? "Before" : "After"}</td><td>{p.followedPlan ?? "—"}</td><td className="max-w-80 truncate">{p.notes}</td><td><button className="text-loss" onClick={() => confirm("Delete this check-in?") && remove("psych", p.id)}>Delete</button></td></tr>)}</tbody></table></div>}
      </Panel>
    </div>
  );
}
