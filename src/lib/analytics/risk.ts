import type { Direction, RiskRules, Trade } from "../types";
import { dayKey, weekKey } from "../time";
import { closedSorted, drawdown, isClosed, netPnl, plannedRR, riskAmount, tradeDay } from "./stats";

export function positionSize(i: { riskDollars: number; entry: number; stop: number; pointValue: number; step?: number }) {
  const dist = Math.abs(i.entry - i.stop);
  if (!(dist > 0) || !(i.riskDollars > 0) || !(i.pointValue > 0)) return null;
  const step = i.step ?? 1;
  const perUnit = dist * i.pointValue;
  // Always round down: rounding up would exceed the chosen risk.
  const size = Math.floor(i.riskDollars / perUnit / step + 1e-9) * step;
  return { size: Number(size.toFixed(8)), perUnit, actualRisk: size * perUnit };
}
export const stopFor = (entry: number, dir: Direction, riskDollars: number, size: number, pointValue: number) =>
  size > 0 && pointValue > 0 ? entry - (dir === "long" ? 1 : -1) * (riskDollars / (size * pointValue)) : null;
export const targetFor = (entry: number, stop: number, rr: number) => entry + (entry - stop) * rr;

export function lossUsage(trades: Trade[], now = new Date()) {
  const today = dayKey(now), wk = weekKey(now);
  let day = 0, week = 0;
  for (const t of trades.filter(isClosed)) {
    const k = tradeDay(t);
    if (k === today) day += netPnl(t);
    if (k >= wk && k <= today) week += netPnl(t);
  }
  return { dayPnl: day, weekPnl: week, dayLoss: Math.max(0, -day), weekLoss: Math.max(0, -week) };
}

/**
 * The most a new trade may risk right now. Only ever tightens: losses reduce the headroom and
 * gains never raise it above the per-trade limit.
 */
export function allowedRisk(trades: Trade[], rules: RiskRules, startBalance: number, now = new Date()): number | null {
  const u = lossUsage(trades, now);
  const caps: number[] = [];
  if (rules.maxRiskPerTrade != null) caps.push(rules.maxRiskPerTrade);
  const openRisk = trades.filter((t) => !isClosed(t)).reduce((a, t) => a + (riskAmount(t) ?? 0), 0);
  if (rules.maxDailyLoss != null) caps.push(rules.maxDailyLoss - u.dayLoss - openRisk);
  if (rules.maxWeeklyLoss != null) caps.push(rules.maxWeeklyLoss - u.weekLoss - openRisk);
  if (rules.maxDrawdown != null) caps.push(rules.maxDrawdown - drawdown(trades, startBalance).current - openRisk);
  return caps.length ? Math.max(0, Math.min(...caps)) : null;
}

export function checkProposed(
  p: Pick<Trade, "stopLoss" | "takeProfit" | "entryPrice" | "direction" | "size" | "pointValue">,
  trades: Trade[], rules: RiskRules, startBalance: number, now = new Date(),
): string[] {
  const out: string[] = [];
  const risk = riskAmount(p);
  if (risk == null) out.push("No valid stop loss: risk on this trade is undefined. Set a stop on the losing side of your entry.");
  const u = lossUsage(trades, now);
  if (rules.maxDailyLoss != null && u.dayLoss >= rules.maxDailyLoss) out.push("Daily loss limit reached. Stop trading for today.");
  if (rules.maxWeeklyLoss != null && u.weekLoss >= rules.maxWeeklyLoss) out.push("Weekly loss limit reached. Stop trading for this week.");
  if (risk != null) {
    if (rules.maxRiskPerTrade != null && risk > rules.maxRiskPerTrade + 0.005) out.push(`Risk $${risk.toFixed(2)} is above your $${rules.maxRiskPerTrade} per-trade limit. Reduce size.`);
    const allowed = allowedRisk(trades, rules, startBalance, now);
    if (allowed != null && risk > allowed + 0.005) out.push(`Only $${allowed.toFixed(2)} of risk room remains within your limits. Reduce size or skip the trade.`);
  }
  if (u.dayPnl < 0) out.push("You are down today. Do not size up to win it back.");
  const rr = plannedRR(p);
  if (rr != null && rr < 1) out.push(`Planned reward is smaller than risk (${rr.toFixed(2)}R).`);
  return out;
}

export interface Violation { tradeId: string; day: string; rule: "per-trade" | "daily" | "no-stop"; detail: string }
export function violations(trades: Trade[], rules: RiskRules): Violation[] {
  const out: Violation[] = [];
  const closed = closedSorted(trades);
  for (const t of trades) {
    const day = dayKey(t.entryTime), risk = riskAmount(t);
    if (t.stopLoss == null) out.push({ tradeId: t.id, day, rule: "no-stop", detail: "No stop loss recorded" });
    if (rules.maxRiskPerTrade != null && risk != null && risk > rules.maxRiskPerTrade + 0.005)
      out.push({ tradeId: t.id, day, rule: "per-trade", detail: `Risked $${risk.toFixed(0)} (limit $${rules.maxRiskPerTrade})` });
    if (rules.maxDailyLoss != null) {
      const before = closed.filter((c) => c.id !== t.id && tradeDay(c) === day && (c.exitTime ?? c.entryTime) <= t.entryTime).reduce((a, c) => a + netPnl(c), 0);
      if (-before >= rules.maxDailyLoss) out.push({ tradeId: t.id, day, rule: "daily", detail: "Entered after the daily loss limit was hit" });
    }
  }
  return out;
}
