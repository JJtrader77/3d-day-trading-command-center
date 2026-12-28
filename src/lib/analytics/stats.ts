import type { Settings, Trade } from "../types";
import { dayKey, monthKey, weekKey } from "../time";

export const isClosed = (t: Trade) => t.pnlOverride != null || t.exitPrice != null;
const sign = (t: Trade) => (t.direction === "long" ? 1 : -1);

export function netPnl(t: Trade): number {
  if (t.pnlOverride != null) return t.pnlOverride;
  if (t.exitPrice == null) return 0;
  return (t.exitPrice - t.entryPrice) * sign(t) * t.size * t.pointValue - t.fees;
}
/** Dollars at risk to the stop. Null without a stop, or when the stop is on the profit side. */
export function riskAmount(t: Pick<Trade, "stopLoss" | "entryPrice" | "direction" | "size" | "pointValue">): number | null {
  if (t.stopLoss == null) return null;
  const d = (t.entryPrice - t.stopLoss) * (t.direction === "long" ? 1 : -1);
  return d > 0 ? d * t.size * t.pointValue : null;
}
export function plannedRR(t: Pick<Trade, "stopLoss" | "takeProfit" | "entryPrice" | "direction">): number | null {
  if (t.stopLoss == null || t.takeProfit == null) return null;
  const s = t.direction === "long" ? 1 : -1;
  const risk = (t.entryPrice - t.stopLoss) * s;
  const reward = (t.takeProfit - t.entryPrice) * s;
  return risk > 0 && reward > 0 ? reward / risk : null;
}
/** Realized result in multiples of initial risk. */
export function rMultiple(t: Trade): number | null {
  const r = riskAmount(t);
  return r && isClosed(t) ? netPnl(t) / r : null;
}

export const closedSorted = (trades: Trade[]) =>
  trades.filter(isClosed).sort((a, b) => (a.exitTime ?? a.entryTime).localeCompare(b.exitTime ?? b.entryTime));
/** A trade's P&L belongs to the day it was closed. */
export const tradeDay = (t: Trade) => dayKey(t.exitTime ?? t.entryTime);

export interface Summary {
  total: number; wins: number; losses: number; breakeven: number; net: number;
  winRate: number | null; avgWin: number | null; avgLoss: number | null; profitFactor: number | null;
  expectancy: number | null; avgR: number | null;
}
export function summarize(trades: Trade[]): Summary {
  const closed = trades.filter(isClosed);
  const pnls = closed.map(netPnl);
  const w = pnls.filter((p) => p > 0);
  const l = pnls.filter((p) => p < 0);
  const gw = w.reduce((a, b) => a + b, 0);
  const gl = -l.reduce((a, b) => a + b, 0);
  const rs = closed.map(rMultiple).filter((r): r is number => r != null);
  const n = closed.length;
  return {
    total: n, wins: w.length, losses: l.length, breakeven: n - w.length - l.length, net: gw - gl,
    winRate: n ? (w.length / n) * 100 : null,
    avgWin: w.length ? gw / w.length : null,
    avgLoss: l.length ? -gl / l.length : null,
    profitFactor: gl ? gw / gl : gw ? Infinity : null,
    expectancy: n ? (gw - gl) / n : null,
    avgR: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null,
  };
}

export function dailyPnl(trades: Trade[]): Map<string, { pnl: number; trades: number }> {
  const m = new Map<string, { pnl: number; trades: number }>();
  for (const t of closedSorted(trades)) {
    const k = tradeDay(t);
    const d = m.get(k) ?? { pnl: 0, trades: 0 };
    d.pnl += netPnl(t); d.trades += 1;
    m.set(k, d);
  }
  return m;
}

export function periodPnl(trades: Trade[], now = new Date()) {
  const today = dayKey(now), wk = weekKey(now), mo = monthKey(now), yr = today.slice(0, 4);
  const out = { day: 0, week: 0, month: 0, year: 0 };
  for (const t of trades.filter(isClosed)) {
    const k = tradeDay(t), p = netPnl(t);
    if (k > today) continue;
    if (k === today) out.day += p;
    if (k >= wk) out.week += p;
    if (k.startsWith(mo)) out.month += p;
    if (k.startsWith(yr)) out.year += p;
  }
  return out;
}

export function equityCurve(trades: Trade[], start: number) {
  let eq = start, peak = start;
  return closedSorted(trades).map((t) => {
    eq += netPnl(t);
    peak = Math.max(peak, eq);
    return { time: t.exitTime ?? t.entryTime, equity: eq, drawdown: peak - eq };
  });
}
/** Peak-to-trough on closed-trade equity (does not see intratrade excursions). */
export function drawdown(trades: Trade[], start: number) {
  const c = equityCurve(trades, start);
  const max = c.reduce((m, p) => Math.max(m, p.drawdown), 0);
  return { max, current: c.length ? c[c.length - 1].drawdown : 0 };
}

export function streak(trades: Trade[]): { type: "win" | "loss" | "none"; count: number } {
  const c = closedSorted(trades);
  let type: "win" | "loss" | "none" = "none", count = 0;
  for (let i = c.length - 1; i >= 0; i--) {
    const p = netPnl(c[i]);
    const k = p > 0 ? "win" : p < 0 ? "loss" : "none";
    if (k === "none" || (type !== "none" && k !== type)) break;
    type = k; count++;
  }
  return { type, count };
}

export const accountBalance = (trades: Trade[], s: Settings) =>
  s.startingBalance == null ? null : s.startingBalance + s.balanceAdjustment + trades.filter(isClosed).reduce((a, t) => a + netPnl(t), 0);

export function groupStats<K extends string>(trades: Trade[], key: (t: Trade) => K) {
  const m = new Map<K, Trade[]>();
  for (const t of trades.filter(isClosed)) (m.get(key(t)) ?? m.set(key(t), []).get(key(t))!).push(t);
  return [...m.entries()].map(([name, ts]) => ({ name, ...summarize(ts) })).sort((a, b) => b.net - a.net);
}
