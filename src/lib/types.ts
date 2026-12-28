export type Direction = "long" | "short";

export const EMOTIONS = ["calm", "confident", "focused", "patient", "anxious", "fearful", "greedy", "fomo", "frustrated", "revenge", "bored", "tired"] as const;
export type Emotion = (typeof EMOTIONS)[number];

export const MISTAKES = [
  "Chased entry", "No setup / impulse entry", "Moved stop further away", "No stop loss", "Oversized position",
  "Exited winner early", "Held loser too long", "Averaged down", "Traded against trend", "Traded during news",
  "Revenge trade", "Ignored daily limit",
] as const;

export const CATEGORIES = [
  "Breakouts", "Pullbacks", "Support and resistance", "Liquidity sweeps", "Fair Value Gaps",
  "Order blocks", "Trend continuation", "Reversals",
] as const;
export type StrategyCategory = (typeof CATEGORIES)[number];

export interface Trade {
  id: string;
  instrument: string;
  direction: Direction;
  entryTime: string; // ISO
  exitTime: string | null; // ISO; null while open
  entryPrice: number;
  exitPrice: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  size: number; // contracts or coins
  pointValue: number; // $ per 1.0 price move per unit
  fees: number;
  pnlOverride: number | null; // broker-reported net P&L, wins over the calculation
  strategyId: string | null;
  entryReason: string;
  exitReason: string;
  emotionBefore: Emotion | "";
  emotionDuring: Emotion | "";
  mistakes: string[];
  lessons: string;
  followedPlan: boolean | null;
  screenshots: string[]; // storage references
  isDemo: boolean;
}

export interface Strategy {
  id: string;
  name: string;
  category: StrategyCategory;
  notes: string;
  rules: string;
  pineScript: string;
  screenshots: string[];
  isDemo: boolean;
}

export const PSYCH_METRICS = ["confidence", "patience", "discipline", "fear", "greed", "frustration", "focus", "emotionalControl"] as const;
export type PsychMetric = (typeof PSYCH_METRICS)[number];
/** Metrics where a high rating is bad. */
export const NEGATIVE_METRICS: PsychMetric[] = ["fear", "greed", "frustration"];

export interface PsychEntry {
  id: string;
  date: string; // YYYY-MM-DD, local
  phase: "pre" | "post";
  ratings: Record<PsychMetric, number>; // 1..10
  followedPlan: "yes" | "partly" | "no" | null;
  notes: string;
  isDemo: boolean;
}

export interface Alert {
  id: string;
  receivedAt: string;
  symbol: string;
  action: "buy" | "sell" | "info";
  price: number | null;
  strategy: string;
  timeframe: string;
  message: string;
  source: "tradingview" | "test";
}

/** All targets are entered by the user; null means "not set". */
export interface Goals {
  year: number;
  annualProfit: number | null;
  monthlyProfit: number | null;
  weeklyProfit: number | null;
  dailyProfit: number | null;
  winRate: number | null; // percent
  tradesPerDay: number | null;
  tradingDaysPerMonth: number | null;
  consistency: number | null; // percent of trading days that are profitable
}

export interface RiskRules {
  maxRiskPerTrade: number | null; // $
  maxDailyLoss: number | null; // $
  maxWeeklyLoss: number | null; // $
  maxDrawdown: number | null; // $
}

export interface Settings {
  startingBalance: number | null;
  balanceAdjustment: number; // net deposits (+) / withdrawals (-)
  goals: Goals;
  risk: RiskRules;
}

export const DEFAULT_SETTINGS: Settings = {
  startingBalance: null,
  balanceAdjustment: 0,
  goals: { year: 2027, annualProfit: null, monthlyProfit: null, weeklyProfit: null, dailyProfit: null, winRate: null, tradesPerDay: null, tradingDaysPerMonth: null, consistency: null },
  risk: { maxRiskPerTrade: null, maxDailyLoss: null, maxWeeklyLoss: null, maxDrawdown: null },
};

export interface Dataset {
  trades: Trade[];
  strategies: Strategy[];
  psych: PsychEntry[];
  alerts: Alert[];
  settings: Settings;
}
