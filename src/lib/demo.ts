import type { Dataset, PsychEntry, Strategy, Trade } from "./types";
import { DEFAULT_SETTINGS } from "./types";
import { getInstrument } from "./instruments";
import { dayKey } from "./time";

/** Seeded PRNG so the demo looks the same on every load. */
export function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const uuid = (r: () => number) => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ ((r() * 16) >> (Number(c) / 4))).toString(16));

/** Invented trades for exploring the app. Every record is flagged isDemo. */
export function demoData(now = new Date()): Dataset {
  const r = rng(2027);
  const strategies: Strategy[] = ([["Opening range breakout", "Breakouts", 0.55], ["VWAP pullback", "Pullbacks", 0.62], ["FVG retrace", "Fair Value Gaps", 0.48], ["Sweep and reverse", "Liquidity sweeps", 0.36]] as const)
    .map(([name, category]) => ({ id: uuid(r), name, category, notes: "Sample strategy for demo mode.", rules: "Wait for confirmation. Stop beyond structure.", pineScript: "", screenshots: [], isDemo: true }));
  const winProb = [0.55, 0.62, 0.48, 0.36];
  const trades: Trade[] = [];
  const psych: PsychEntry[] = [];
  for (let back = 60; back >= 1; back--) {
    const day = new Date(now); day.setDate(day.getDate() - back);
    if (day.getDay() === 0 || day.getDay() === 6 || r() < 0.15) continue;
    const n = 1 + Math.floor(r() * 3) + (r() < 0.15 ? 2 : 0);
    let t0 = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), 14, 35);
    let lastLoss = false;
    for (let i = 0; i < n; i++) {
      const si = Math.floor(r() * 4), inst = getInstrument(r() < 0.6 ? "MNQ" : "MES")!;
      const dir = r() < 0.55 ? "long" : "short", s = dir === "long" ? 1 : -1;
      const revenge: boolean = lastLoss && r() < 0.25;
      t0 += revenge ? 5 * 60000 : (20 + r() * 70) * 60000;
      const entry = Math.round(((inst.symbol === "MNQ" ? 21000 : 6000) + (r() - 0.5) * 400) * 4) / 4;
      const dist = inst.symbol === "MNQ" ? 25 : 8;
      const size = revenge ? 4 : 2;
      const win: boolean = r() < winProb[si] - (revenge ? 0.2 : 0);
      const early = win && r() < 0.35;
      const move = win ? dist * (early ? 0.6 : 2) : -dist * (r() < 0.15 ? 1.6 : 1);
      const hold = (win ? 8 + r() * 20 : 10 + r() * 45) * 60000;
      const mistakes = [revenge && "Revenge trade", early && "Exited winner early", move < -dist && "Moved stop further away", !win && r() < 0.2 && "Chased entry"].filter(Boolean) as string[];
      trades.push({
        id: uuid(r), instrument: inst.symbol, direction: dir, entryTime: new Date(t0).toISOString(), exitTime: new Date(t0 + hold).toISOString(),
        entryPrice: entry, exitPrice: entry + s * move, stopLoss: entry - s * dist, takeProfit: entry + s * dist * 2, size, pointValue: inst.pointValue, fees: size * 1.2, pnlOverride: null,
        strategyId: strategies[si].id, entryReason: "Demo: setup triggered", exitReason: win ? "Demo: took profit" : "Demo: stopped out",
        emotionBefore: revenge ? "frustrated" : r() < 0.7 ? "calm" : "anxious", emotionDuring: win ? "focused" : "anxious",
        mistakes, lessons: r() < 0.3 ? "Demo: wait for the candle close." : "", followedPlan: mistakes.length === 0, screenshots: [], isDemo: true,
      });
      t0 += hold; lastLoss = !win;
    }
    const q = () => 4 + Math.floor(r() * 6);
    psych.push({ id: uuid(r), date: dayKey(day), phase: "post", ratings: { confidence: q(), patience: q(), discipline: q(), fear: 10 - q(), greed: 10 - q(), frustration: 10 - q(), focus: q(), emotionalControl: q() }, followedPlan: r() < 0.6 ? "yes" : "partly", notes: "Demo check-in", isDemo: true });
  }
  return {
    trades, strategies, psych, alerts: [],
    settings: { ...DEFAULT_SETTINGS, startingBalance: 25000, goals: { ...DEFAULT_SETTINGS.goals, tradesPerDay: 3 }, risk: { maxRiskPerTrade: 150, maxDailyLoss: 300, maxWeeklyLoss: 750, maxDrawdown: 2000 } },
  };
}
