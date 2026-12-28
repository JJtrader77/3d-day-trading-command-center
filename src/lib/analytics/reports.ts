import type { Dataset, Trade } from "../types";
import { dayKey, monthKey, weekKey, parseDay } from "../time";
import { closedSorted, netPnl, plannedRR, rMultiple, summarize, tradeDay } from "./stats";
import { analyze } from "./coach";
import { disciplineScore } from "./discipline";

export type Period = "daily" | "weekly" | "monthly" | "annual";
export function inPeriod(t: Trade, period: Period, anchor: string) {
  const d = tradeDay(t), a = parseDay(anchor);
  if (period === "daily") return d === anchor;
  if (period === "weekly") return weekKey(d) === weekKey(a);
  if (period === "monthly") return monthKey(d) === monthKey(a);
  return d.slice(0, 4) === anchor.slice(0, 4);
}

export function buildReport(data: Dataset, period: Period, anchor: string) {
  const trades = closedSorted(data.trades).filter((t) => inPeriod(t, period, anchor));
  const coach = analyze({ ...data, trades });
  const byPnl = [...trades].sort((a, b) => netPnl(b) - netPnl(a));
  const days = [...new Set(trades.map((t) => dayKey(t.entryTime)))];
  const scores = days.map((d) => disciplineScore(d, data.trades, data.psych, data.settings.risk).score).filter((x): x is number => x != null);
  const pnls = trades.map(netPnl);
  return {
    period, anchor,
    label: period === "daily" ? anchor : period === "weekly" ? `Week of ${weekKey(parseDay(anchor))}` : period === "monthly" ? anchor.slice(0, 7) : anchor.slice(0, 4),
    trades, summary: summarize(trades),
    grossProfit: pnls.filter((p) => p > 0).reduce((a, b) => a + b, 0),
    grossLoss: pnls.filter((p) => p < 0).reduce((a, b) => a + b, 0),
    best: byPnl.filter((t) => netPnl(t) > 0).slice(0, 3),
    worst: byPnl.filter((t) => netPnl(t) < 0).slice(-3).reverse(),
    topStrategy: coach.strategies.find((s) => s.net > 0 && s.name !== "Untagged") ?? null,
    biggestMistake: coach.mistakes[0] ?? null,
    discipline: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    improvements: trades.length ? coach.nextSession : [],
  };
}
export type Report = ReturnType<typeof buildReport>;

/** Quotes every field and neutralizes spreadsheet formula injection. */
export function csvCell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
export function tradesCsv(trades: Trade[], strategyName: (id: string | null) => string) {
  const head = ["entry_time", "exit_time", "instrument", "direction", "entry", "exit", "stop", "target", "size", "point_value", "fees", "net_pnl", "planned_rr", "r_multiple", "strategy", "entry_reason", "exit_reason", "emotion_before", "emotion_during", "mistakes", "lessons", "followed_plan", "demo"];
  const rows = trades.map((t) => [t.entryTime, t.exitTime, t.instrument, t.direction, t.entryPrice, t.exitPrice, t.stopLoss, t.takeProfit, t.size, t.pointValue, t.fees, netPnl(t).toFixed(2), plannedRR(t)?.toFixed(2), rMultiple(t)?.toFixed(2), strategyName(t.strategyId), t.entryReason, t.exitReason, t.emotionBefore, t.emotionDuring, t.mistakes.join("; "), t.lessons, t.followedPlan, t.isDemo]);
  return [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}
