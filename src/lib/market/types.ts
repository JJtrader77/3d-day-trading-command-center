export interface Candle { time: number; open: number; high: number; low: number; close: number; volume: number } // time: unix seconds
export const INTERVALS = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "1d": 86400 } as const;
export type Interval = keyof typeof INTERVALS;
export type DataStatus = "realtime" | "delayed" | "simulated" | "unavailable";
export interface CandleResponse { symbol: string; interval: Interval; status: DataStatus; source: string; asOf: string | null; candles: Candle[]; note?: string }
