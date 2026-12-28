export interface Instrument { symbol: string; name: string; pointValue: number; tickSize: number; kind: "future" | "crypto" }
export const INSTRUMENTS: Instrument[] = [
  { symbol: "NQ", name: "E-mini Nasdaq-100", pointValue: 20, tickSize: 0.25, kind: "future" },
  { symbol: "MNQ", name: "Micro E-mini Nasdaq-100", pointValue: 2, tickSize: 0.25, kind: "future" },
  { symbol: "ES", name: "E-mini S&P 500", pointValue: 50, tickSize: 0.25, kind: "future" },
  { symbol: "MES", name: "Micro E-mini S&P 500", pointValue: 5, tickSize: 0.25, kind: "future" },
  { symbol: "BTC", name: "Bitcoin", pointValue: 1, tickSize: 0.01, kind: "crypto" },
  { symbol: "ETH", name: "Ethereum", pointValue: 1, tickSize: 0.01, kind: "crypto" },
];
export const getInstrument = (s: string) => INSTRUMENTS.find((i) => i.symbol === s.toUpperCase());
