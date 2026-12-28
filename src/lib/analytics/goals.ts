import type { Goals, Trade } from "../types";
import { dayKey, monthKey, weekKey } from "../time";
import { dailyPnl, periodPnl, summarize, tradeDay, isClosed } from "./stats";

export interface Progress { label: string; value: number | null; target: number; percent: number; remaining: number; unit: "$" | "%" | "n" }
const progress = (label: string, value: number | null, target: number, unit: Progress["unit"]): Progress => ({
  label, value, target, unit,
  percent: target > 0 ? Math.max(0, Math.min(100, ((value ?? 0) / target) * 100)) : 0,
  remaining: Math.max(0, target - (value ?? 0)),
});

export function goalProgress(trades: Trade[], g: Goals, now = new Date()) {
  const inYear = trades.filter((t) => isClosed(t) && tradeDay(t).startsWith(String(g.year)));
  const days = dailyPnl(inYear);
  const all = summarize(inYear);
  const p = periodPnl(trades, now);
  const month = monthKey(now);
  const allDays = dailyPnl(trades);
  const monthDays = [...allDays.keys()].filter((k) => k.startsWith(month)).length;
  const todayTrades = trades.filter((t) => dayKey(t.entryTime) === dayKey(now)).length;
  const greenPct = days.size ? ([...days.values()].filter((d) => d.pnl > 0).length / days.size) * 100 : null;

  const items: Progress[] = [];
  if (g.annualProfit != null) items.push(progress(`${g.year} profit`, all.net, g.annualProfit, "$"));
  if (g.monthlyProfit != null) items.push(progress("This month", p.month, g.monthlyProfit, "$"));
  if (g.weeklyProfit != null) items.push(progress("This week", p.week, g.weeklyProfit, "$"));
  if (g.dailyProfit != null) items.push(progress("Today", p.day, g.dailyProfit, "$"));
  if (g.winRate != null) items.push(progress(`${g.year} win rate`, all.winRate, g.winRate, "%"));
  if (g.tradingDaysPerMonth != null) items.push(progress("Trading days this month", monthDays, g.tradingDaysPerMonth, "n"));
  if (g.consistency != null) items.push(progress(`${g.year} profitable days`, greenPct, g.consistency, "%"));

  const months = Array.from({ length: 12 }, (_, i) => {
    const key = `${g.year}-${String(i + 1).padStart(2, "0")}`;
    const net = [...days].filter(([k]) => k.startsWith(key)).reduce((a, [, d]) => a + d.pnl, 0);
    return { key, net, days: [...days.keys()].filter((k) => k.startsWith(key)).length, hit: g.monthlyProfit != null && g.monthlyProfit > 0 && net >= g.monthlyProfit };
  });
  const milestones = g.annualProfit && g.annualProfit > 0
    ? [0.1, 0.25, 0.5, 0.75, 1].map((f) => ({ label: `${f * 100}% of ${g.year} target`, amount: g.annualProfit! * f, reached: all.net >= g.annualProfit! * f }))
    : [];
  return { items, months, milestones, net: all.net, todayTrades, started: dayKey(now) >= `${g.year}-01-01`, weekStart: weekKey(now) };
}

/** Process achievements only: nothing here rewards size or trade count beyond journaling. */
export function achievements(trades: Trade[]) {
  const closed = trades.filter(isClosed);
  const stops = closed.filter((t) => t.stopLoss != null).length;
  const planned = closed.filter((t) => t.followedPlan === true).length;
  const lessons = closed.filter((t) => t.lessons.trim()).length;
  const days = [...dailyPnl(trades)].sort(([a], [b]) => a.localeCompare(b));
  let run = 0, best = 0;
  for (const [, d] of days) { run = d.pnl > 0 ? run + 1 : 0; best = Math.max(best, run); }
  const mk = (title: string, desc: string, have: number, need: number) => ({ title, desc, have: Math.min(have, need), need, earned: have >= need });
  return [
    mk("First entry", "Record a closed trade", closed.length, 1),
    mk("Protected", "25 trades with a stop loss", stops, 25),
    mk("By the book", "25 trades where you followed the plan", planned, 25),
    mk("Student of the game", "20 trades with a lesson written", lessons, 20),
    mk("Green week", "5 profitable trading days in a row", best, 5),
    mk("Century", "100 journaled trades", closed.length, 100),
  ];
}
