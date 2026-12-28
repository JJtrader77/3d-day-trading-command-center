import { z } from "zod";
import { CATEGORIES, EMOTIONS, PSYCH_METRICS, type Dataset } from "../types";

const n = z.number().finite();
const id = z.string().uuid();
const emotion = z.union([z.enum(EMOTIONS), z.literal("")]);
const trade = z.object({
  id, instrument: z.string().min(1).max(20), direction: z.enum(["long", "short"]),
  entryTime: z.string().datetime({ offset: true }), exitTime: z.string().datetime({ offset: true }).nullable(),
  entryPrice: n, exitPrice: n.nullable(), stopLoss: n.nullable(), takeProfit: n.nullable(),
  size: n.positive(), pointValue: n.positive(), fees: n, pnlOverride: n.nullable(), strategyId: id.nullable(),
  entryReason: z.string(), exitReason: z.string(), emotionBefore: emotion, emotionDuring: emotion,
  mistakes: z.array(z.string()), lessons: z.string(), followedPlan: z.boolean().nullable(), screenshots: z.array(z.string()), isDemo: z.boolean(),
});
const strategy = z.object({ id, name: z.string(), category: z.enum(CATEGORIES), notes: z.string(), rules: z.string(), pineScript: z.string(), screenshots: z.array(z.string()), isDemo: z.boolean() });
const psych = z.object({
  id, date: z.string().regex(/^\d{4}-\d\d-\d\d$/), phase: z.enum(["pre", "post"]),
  ratings: z.object(Object.fromEntries(PSYCH_METRICS.map((m) => [m, n.min(1).max(10)])) as Record<(typeof PSYCH_METRICS)[number], z.ZodNumber>),
  followedPlan: z.enum(["yes", "partly", "no"]).nullable(), notes: z.string(), isDemo: z.boolean(),
});
const nn = n.nullable();
const settings = z.object({
  startingBalance: nn, balanceAdjustment: n,
  goals: z.object({ year: n, annualProfit: nn, monthlyProfit: nn, weeklyProfit: nn, dailyProfit: nn, winRate: nn, tradesPerDay: nn, tradingDaysPerMonth: nn, consistency: nn }),
  risk: z.object({ maxRiskPerTrade: nn, maxDailyLoss: nn, maxWeeklyLoss: nn, maxDrawdown: nn }),
});
export const backupSchema = z.object({ version: z.literal(1), trades: z.array(trade), strategies: z.array(strategy), psych: z.array(psych), settings });

/** Screenshots are not included in backups. */
export const makeBackup = (d: Dataset) => JSON.stringify({ version: 1, trades: d.trades.map((t) => ({ ...t, screenshots: [] })), strategies: d.strategies.map((s) => ({ ...s, screenshots: [] })), psych: d.psych, settings: d.settings }, null, 1);
