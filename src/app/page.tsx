"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/data/store";
import { accountBalance, dailyPnl, drawdown, equityCurve, periodPnl, streak, summarize } from "@/lib/analytics/stats";
import { disciplineScore } from "@/lib/analytics/discipline";
import { lossUsage } from "@/lib/analytics/risk";
import { money, num, pct, signed, tone } from "@/lib/format";
import { dayKey } from "@/lib/time";
import { PageTitle, Panel, Stat, Modal } from "@/components/ui";
import { PortalStage } from "@/components/three/PortalStage";
import { EquityChart } from "@/components/charts/EquityChart";
import { Calendar } from "@/components/charts/Calendar";
import { CheckIn } from "@/components/CheckIn";

export default function Dashboard() {
  const { data, mode, setDemo } = useStore();
  const { trades, settings, psych } = data;
  const [check, setCheck] = useState<"pre" | "post" | null>(null);
  const s = summarize(trades), p = periodPnl(trades), dd = drawdown(trades, settings.startingBalance ?? 0), st = streak(trades);
  const days = useMemo(() => dailyPnl(trades), [trades]);
  const bars = useMemo(() => [...days].sort(([a], [b]) => a.localeCompare(b)).slice(-30).map(([day, d]) => ({ day, pnl: d.pnl })), [days]);
  const balance = accountBalance(trades, settings);
  const today = dayKey(new Date());
  const needPre = !psych.some((e) => e.date === today && e.phase === "pre");
  const needPost = trades.some((t) => dayKey(t.entryTime) === today) && !psych.some((e) => e.date === today && e.phase === "post");
  const score = disciplineScore(today, trades, psych, settings.risk).score;
  const limitHit = settings.risk.maxDailyLoss != null && lossUsage(trades).dayLoss >= settings.risk.maxDailyLoss;

  return (
    <div className="space-y-4">
      <PageTitle sub={new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
        action={<Link href="/journal?new=1" className="btn btn-go">+ Record trade</Link>}>Command Center</PageTitle>
      {limitHit && <div role="alert" className="rounded-lg border border-loss/60 bg-loss/15 p-3 text-sm font-semibold text-loss">Daily loss limit reached. You are done for today. Do not trade to win it back.</div>}
      {mode !== "demo" && !trades.length && <Panel><p className="text-sm">Your journal is empty. <Link className="text-volt underline" href="/settings">Set your starting balance</Link>, record a trade, or <button className="text-neon underline" onClick={() => setDemo(true)}>explore with demo data</button> (kept completely separate from your own).</p></Panel>}
      {(needPre || needPost) && (
        <div className="glass flex flex-wrap items-center justify-between gap-2 border-volt/40! p-3 text-sm">
          <span>{needPre ? "Before trading: how do you feel today?" : "You traded today. Did you follow your plan?"}</span>
          <button className="btn" onClick={() => setCheck(needPre ? "pre" : "post")}>{needPre ? "Pre-session check-in" : "Post-session check-in"}</button>
        </div>
      )}
      <PortalStage bars={bars} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Account balance" value={money(balance)} hint={balance == null ? <Link href="/settings" className="text-volt underline">Set starting balance</Link> : "start + realized P&L"} />
        <Stat label="Today" value={signed(p.day)} className={tone(p.day)} />
        <Stat label="This week" value={signed(p.week)} className={tone(p.week)} />
        <Stat label="This month" value={signed(p.month)} className={tone(p.month)} />
        <Stat label="Year to date" value={signed(p.year)} className={tone(p.year)} />
        <Stat label="Win rate" value={pct(s.winRate)} hint={`${s.wins}W · ${s.losses}L · ${s.breakeven}BE`} />
        <Stat label="Total trades" value={s.total} />
        <Stat label="Avg win" value={money(s.avgWin)} className="text-neon" />
        <Stat label="Avg loss" value={money(s.avgLoss)} className="text-loss" />
        <Stat label="Profit factor" value={num(s.profitFactor)} />
        <Stat label="Max drawdown" value={money(dd.max)} hint={`current ${money(dd.current)}`} />
        <Stat label="Streak" value={st.count ? `${st.count} ${st.type}${st.count > 1 ? (st.type === "loss" ? "es" : "s") : ""}` : "—"} className={st.type === "win" ? "text-neon" : st.type === "loss" ? "text-loss" : "text-silver"} />
        <Stat label="Discipline today" value={score == null ? "—" : `${score}/100`} hint={<Link href="/psychology" className="text-volt underline">details</Link>} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Equity curve (closed trades)"><EquityChart points={equityCurve(trades, settings.startingBalance ?? 0)} />{settings.startingBalance == null && <p className="text-xs text-mute">Shown as cumulative P&L until a starting balance is set.</p>}</Panel>
        <Panel title="Performance calendar"><Calendar days={days} /></Panel>
      </div>
      {check && <Modal title={check === "pre" ? "Pre-session check-in" : "Post-session check-in"} onClose={() => setCheck(null)}><CheckIn phase={check} onDone={() => setCheck(null)} /></Modal>}
    </div>
  );
}
