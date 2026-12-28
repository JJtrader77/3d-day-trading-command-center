import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type Dataset, type Trade } from "@/lib/types";
import { accountBalance, drawdown, netPnl, periodPnl, plannedRR, riskAmount, streak, summarize } from "@/lib/analytics/stats";
import { allowedRisk, checkProposed, positionSize, stopFor, targetFor, violations } from "@/lib/analytics/risk";
import { analyze } from "@/lib/analytics/coach";
import { goalProgress } from "@/lib/analytics/goals";
import { disciplineScore } from "@/lib/analytics/discipline";
import { buildReport, csvCell } from "@/lib/analytics/reports";
import { sessionOf, weekKey } from "@/lib/time";
import { demoData } from "@/lib/demo";
import { backupSchema, makeBackup } from "@/lib/data/backup";

let n = 0;
const trade = (o: Partial<Trade> = {}): Trade => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, instrument: "MNQ", direction: "long", entryTime: "2027-03-10T15:00:00.000Z", exitTime: "2027-03-10T15:10:00.000Z",
  entryPrice: 100, exitPrice: 110, stopLoss: 95, takeProfit: 110, size: 2, pointValue: 2, fees: 0, pnlOverride: null, strategyId: null,
  entryReason: "x", exitReason: "y", emotionBefore: "calm", emotionDuring: "calm", mistakes: [], lessons: "", followedPlan: true, screenshots: [], isDemo: false, ...o,
});
const rules = { maxRiskPerTrade: 50, maxDailyLoss: 100, maxWeeklyLoss: 300, maxDrawdown: 1000 };
const now = new Date("2027-03-10T20:00:00Z");

describe("trade math", () => {
  it("computes long, short, fees, override and open trades", () => {
    expect(netPnl(trade())).toBe(40);
    expect(netPnl(trade({ direction: "short", fees: 3 }))).toBe(-43);
    expect(netPnl(trade({ pnlOverride: 12 }))).toBe(12);
    expect(netPnl(trade({ exitPrice: null }))).toBe(0);
  });
  it("computes risk and planned R:R, rejecting a stop on the wrong side", () => {
    expect(riskAmount(trade())).toBe(20);
    expect(plannedRR(trade())).toBe(2);
    expect(riskAmount(trade({ stopLoss: 105 }))).toBeNull();
    expect(riskAmount(trade({ direction: "short", stopLoss: 105 }))).toBe(20);
  });
  it("summarizes", () => {
    const s = summarize([trade(), trade({ exitPrice: 95 }), trade({ exitPrice: 100 }), trade({ exitPrice: null })]);
    expect(s).toMatchObject({ total: 3, wins: 1, losses: 1, breakeven: 1, net: 20, avgWin: 40, avgLoss: -20, profitFactor: 2 });
    expect(s.winRate).toBeCloseTo(33.33, 1);
    expect(summarize([]).winRate).toBeNull();
  });
  it("tracks periods, balance, drawdown and streak", () => {
    const ts = [trade({ exitTime: "2027-02-01T16:00:00Z", entryTime: "2027-02-01T15:00:00Z" }), trade({ exitPrice: 90 }), trade({ exitPrice: 95, exitTime: "2027-03-10T15:20:00Z" })];
    expect(periodPnl(ts, now)).toEqual({ day: -60, week: -60, month: -60, year: -20 });
    expect(accountBalance(ts, { ...DEFAULT_SETTINGS, startingBalance: 1000 })).toBe(980);
    expect(accountBalance(ts, DEFAULT_SETTINGS)).toBeNull();
    expect(drawdown(ts, 1000)).toEqual({ max: 60, current: 60 });
    expect(streak(ts)).toEqual({ type: "loss", count: 2 });
  });
  it("uses Monday weeks and New York sessions", () => {
    expect(weekKey("2027-03-14T12:00:00")).toBe("2027-03-08");
    expect(sessionOf("2027-01-05T14:35:00Z")).toBe("NY open");
    expect(sessionOf("2027-07-06T13:35:00Z")).toBe("NY open"); // daylight saving
    expect(sessionOf("2027-01-05T09:00:00Z")).toBe("London");
    expect(sessionOf("2027-01-05T02:00:00Z")).toBe("Asia");
  });
});

describe("risk", () => {
  it("sizes down to whole contracts and never exceeds the risk", () => {
    expect(positionSize({ riskDollars: 100, entry: 21000, stop: 20980, pointValue: 2 })).toMatchObject({ size: 2, actualRisk: 80 });
    expect(positionSize({ riskDollars: 10, entry: 21000, stop: 20980, pointValue: 2 })!.size).toBe(0);
    expect(positionSize({ riskDollars: 100, entry: 50000, stop: 49000, pointValue: 1, step: 0.0001 })!.size).toBe(0.1);
    expect(positionSize({ riskDollars: 100, entry: 1, stop: 1, pointValue: 1 })).toBeNull();
    expect(stopFor(100, "long", 20, 2, 2)).toBe(95);
    expect(stopFor(100, "short", 20, 2, 2)).toBe(105);
    expect(targetFor(100, 95, 2)).toBe(110);
    expect(targetFor(100, 105, 2)).toBe(90);
  });
  it("only tightens allowed risk after losses and never loosens it after gains", () => {
    expect(allowedRisk([], rules, 1000, now)).toBe(50);
    expect(allowedRisk([trade({ exitPrice: 160 })], rules, 1000, now)).toBe(50);
    expect(allowedRisk([trade({ exitPrice: 80 })], rules, 1000, now)).toBe(20);
    expect(allowedRisk([trade({ exitPrice: 70 })], rules, 1000, now)).toBe(0);
  });
  it("warns on breaches", () => {
    const w = checkProposed(trade({ size: 10, exitPrice: null }), [trade({ exitPrice: 70 })], rules, 1000, now);
    expect(w.join(" ")).toMatch(/Daily loss limit reached/);
    expect(w.join(" ")).toMatch(/per-trade limit/);
    expect(w.join(" ")).toMatch(/Do not size up/);
    expect(checkProposed(trade({ stopLoss: null }), [], rules, 1000, now)[0]).toMatch(/No valid stop/);
    expect(checkProposed(trade(), [], rules, 1000, now)).toEqual([]);
  });
  it("finds violations", () => {
    const first = trade({ exitPrice: 70 });
    const later = trade({ entryTime: "2027-03-10T16:00:00.000Z", exitTime: "2027-03-10T16:05:00.000Z", size: 20, stopLoss: null });
    const v = violations([first, later], rules);
    expect(v.filter((x) => x.tradeId === later.id).map((x) => x.rule).sort()).toEqual(["daily", "no-stop"]);
  });
});

describe("coach, goals, discipline, reports", () => {
  const data = (trades: Trade[], extra: Partial<Dataset["settings"]> = {}): Dataset => ({ trades, strategies: [], psych: [], alerts: [], settings: { ...DEFAULT_SETTINGS, risk: rules, ...extra } });
  it("says nothing is known with no trades", () => {
    const r = analyze(data([]));
    expect(r.confidence).toBe("none");
    expect(r.weakness).toMatch(/Not enough/);
  });
  it("detects revenge trading, overtrading, early exits and held losers", () => {
    const at = (h: number, m: number) => `2027-03-10T${h}:${String(m).padStart(2, "0")}:00.000Z`;
    const ts = [
      trade({ entryTime: at(14, 0), exitTime: at(14, 40), exitPrice: 85 }),
      trade({ entryTime: at(14, 45), exitTime: at(15, 30), exitPrice: 90, size: 6 }),
      trade({ entryTime: at(16, 0), exitTime: at(16, 2), exitPrice: 102 }),
      trade({ entryTime: at(17, 0), exitTime: at(17, 2), exitPrice: 103 }),
      trade({ entryTime: at(18, 0), exitTime: at(18, 2), exitPrice: 102 }),
      trade({ entryTime: at(19, 0), exitTime: at(19, 50), exitPrice: 90 }),
    ];
    const r = analyze(data(ts, { goals: { ...DEFAULT_SETTINGS.goals, tradesPerDay: 3 } }));
    const v = Object.fromEntries(r.findings.map((f) => [f.id, f.verdict]));
    expect(v).toEqual({ overtrading: "problem", revenge: "problem", "early-exit": "problem", "hold-losers": "problem", "risk-rules": "problem" });
    expect(r.nextSession).toHaveLength(3);
  });
  it("computes goal progress only from the goal year and only for set targets", () => {
    const goals = { ...DEFAULT_SETTINGS.goals, annualProfit: 1000, winRate: 50 };
    const g = goalProgress([trade(), trade({ entryTime: "2026-12-01T15:00:00Z", exitTime: "2026-12-01T15:05:00Z" })], goals, now);
    expect(g.items.map((i) => [i.value, i.remaining])).toEqual([[40, 960], [100, 0]]);
    expect(goalProgress([], DEFAULT_SETTINGS.goals, now).items).toEqual([]);
  });
  it("scores discipline only from available parts", () => {
    expect(disciplineScore("2027-03-10", [], [], rules).score).toBeNull();
    expect(disciplineScore("2027-03-10", [trade()], [], rules).score).toBe(100);
    expect(disciplineScore("2027-03-10", [trade({ followedPlan: false, mistakes: ["Chased entry"], stopLoss: null })], [], rules).score).toBe(0);
  });
  it("builds reports and neutralizes CSV formulas", () => {
    const r = buildReport(data([trade(), trade({ exitPrice: 95 })]), "monthly", "2027-03-01");
    expect(r.summary.net).toBe(20);
    expect(r.best).toHaveLength(1);
    expect(r.worst).toHaveLength(1);
    expect(csvCell("=HYPERLINK(1)")).toBe(`"'=HYPERLINK(1)"`);
    expect(csvCell("-42.50")).toBe(`"-42.50"`);
    expect(csvCell('a"b')).toBe('"a""b"');
  });
  it("produces flagged demo data with no profit targets, which survives a backup round trip", () => {
    const d = demoData(now);
    expect(d.trades.length).toBeGreaterThan(30);
    expect(d.trades.every((t) => t.isDemo)).toBe(true);
    expect(d.settings.goals.annualProfit).toBeNull();
    expect(backupSchema.parse(JSON.parse(makeBackup(d))).trades).toHaveLength(d.trades.length);
  });
});
