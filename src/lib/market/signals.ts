import type { Candle } from "./types";

export function ema(values: number[], n: number) {
  const k = 2 / (n + 1);
  let e = values[0];
  return values.map((v, i) => (e = i ? v * k + e * (1 - k) : v));
}
export function atr(c: Candle[], n = 14) {
  const tr = c.slice(1).map((x, i) => Math.max(x.high - x.low, Math.abs(x.high - c[i].close), Math.abs(x.low - c[i].close)));
  const last = tr.slice(-n);
  return last.length ? last.reduce((a, b) => a + b, 0) / last.length : 0;
}
/** Swing pivots, merged when within half an ATR; nearest levels around the last close. */
export function levels(c: Candle[], width = 3) {
  const tol = atr(c) * 0.5 || 0;
  const pivots: number[] = [];
  for (let i = width; i < c.length - width; i++) {
    const win = c.slice(i - width, i + width + 1);
    if (c[i].high === Math.max(...win.map((x) => x.high))) pivots.push(c[i].high);
    if (c[i].low === Math.min(...win.map((x) => x.low))) pivots.push(c[i].low);
  }
  const groups: number[][] = [];
  for (const p of pivots.sort((a, b) => a - b)) {
    const g = groups[groups.length - 1];
    if (g && p - g[0] <= tol) g.push(p); else groups.push([p]);
  }
  const lv = groups.map((g) => g.reduce((a, b) => a + b, 0) / g.length);
  const px = c[c.length - 1]?.close ?? 0;
  return { support: lv.filter((l) => l < px).slice(-2).reverse(), resistance: lv.filter((l) => l > px).slice(0, 2) };
}
export function readMarket(c: Candle[]) {
  if (c.length < 50) return null;
  const closes = c.map((x) => x.close);
  const fast = ema(closes, 20), slow = ema(closes, 50);
  const px = closes[closes.length - 1], f = fast[fast.length - 1], s = slow[slow.length - 1];
  const rising = f > fast[fast.length - 6], falling = f < fast[fast.length - 6];
  const trend = f > s && rising && px > s ? "Uptrend" : f < s && falling && px < s ? "Downtrend" : "Range";
  const signal = trend === "Uptrend" && px > f ? "Bullish" : trend === "Downtrend" && px < f ? "Bearish" : "Neutral";
  const a = atr(c);
  const vols = c.slice(-21, -1).map((x) => x.volume);
  const av = vols.reduce((x, y) => x + y, 0) / vols.length;
  return {
    trend, signal, price: px, atr: a, atrPct: (a / px) * 100,
    reason: `EMA20 ${f > s ? "above" : "below"} EMA50, price ${px > f ? "above" : "below"} EMA20`,
    volumeRatio: av ? c[c.length - 1].volume / av : null,
    ...levels(c),
  };
}
