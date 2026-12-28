import { INTERVALS, type Candle, type CandleResponse, type Interval } from "./types";

type Fetch = typeof fetch;

export function aggregate(c: Candle[], seconds: number): Candle[] {
  const out: Candle[] = [];
  for (const x of c) {
    const time = Math.floor(x.time / seconds) * seconds;
    const last = out[out.length - 1];
    if (last?.time === time) { last.high = Math.max(last.high, x.high); last.low = Math.min(last.low, x.low); last.close = x.close; last.volume += x.volume; }
    else out.push({ ...x, time });
  }
  return out;
}

export async function coinbaseCandles(symbol: "BTC" | "ETH", interval: Interval, f: Fetch = fetch, now = Date.now()): Promise<CandleResponse> {
  const g = INTERVALS[interval];
  const res = await f(`https://api.exchange.coinbase.com/products/${symbol}-USD/candles?granularity=${g}`, { headers: { "User-Agent": "trading-command-center" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Coinbase returned HTTP ${res.status}`);
  const rows = (await res.json()) as number[][];
  if (!Array.isArray(rows) || !rows.length) throw new Error("Coinbase returned no candles");
  // Coinbase order: [time, low, high, open, close, volume], newest first.
  const candles = rows.map(([time, low, high, open, close, volume]) => ({ time, open, high, low, close, volume })).sort((a, b) => a.time - b.time);
  const last = candles[candles.length - 1];
  const fresh = now / 1000 - last.time < g * 2 + 60;
  return { symbol, interval, status: fresh ? "realtime" : "delayed", source: "Coinbase Exchange", asOf: new Date(Math.min(now, (last.time + g) * 1000)).toISOString(), candles };
}

const price = (v: unknown) => { const s = String(v); const x = Number(s); return !s.includes(".") && Math.abs(x) > 1e8 ? x / 1e9 : x; };
export function parseDatabento(ndjson: string): Candle[] {
  return ndjson.split("\n").filter((l) => l.trim()).map((l) => {
    const r = JSON.parse(l) as { hd?: { ts_event: string }; ts_event?: string; open: string; high: string; low: string; close: string; volume: string };
    const ts = String(r.hd?.ts_event ?? r.ts_event);
    const time = /^\d+$/.test(ts) ? Number(BigInt(ts) / 1_000_000_000n) : Math.floor(Date.parse(ts) / 1000);
    return { time, open: price(r.open), high: price(r.high), low: price(r.low), close: price(r.close), volume: Number(r.volume) };
  }).filter((c) => Number.isFinite(c.time) && Number.isFinite(c.close)).sort((a, b) => a.time - b.time);
}

/** Historical API only, so results are always labelled delayed. */
export async function databentoCandles(symbol: string, interval: Interval, key: string, f: Fetch = fetch): Promise<CandleResponse> {
  const auth = { Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}` };
  const rangeRes = await f("https://hist.databento.com/v0/metadata.get_dataset_range?dataset=GLBX.MDP3", { headers: auth, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!rangeRes.ok) throw new Error(`Databento returned HTTP ${rangeRes.status}`);
  const end = new Date(((await rangeRes.json()) as { end: string }).end);
  const schema = interval === "1d" ? "ohlcv-1d" : interval === "1h" ? "ohlcv-1h" : "ohlcv-1m";
  const days = { "1m": 1, "5m": 3, "15m": 7, "1h": 30, "1d": 300 }[interval];
  const body = new URLSearchParams({
    dataset: "GLBX.MDP3", symbols: `${symbol}.v.0`, stype_in: "continuous", schema,
    start: new Date(end.getTime() - days * 86400_000).toISOString(), end: end.toISOString(),
    encoding: "json", pretty_px: "true", pretty_ts: "true",
  });
  const res = await f("https://hist.databento.com/v0/timeseries.get_range", { method: "POST", headers: auth, body, cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Databento returned HTTP ${res.status}`);
  const candles = aggregate(parseDatabento(await res.text()), INTERVALS[interval]).slice(-500);
  if (!candles.length) throw new Error("Databento returned no bars");
  return { symbol, interval, status: "delayed", source: "Databento (CME Globex, continuous front month)", asOf: new Date((candles[candles.length - 1].time + INTERVALS[interval]) * 1000).toISOString(), candles };
}

const BASE: Record<string, number> = { NQ: 20000, MNQ: 20000, ES: 5000, MES: 5000, BTC: 50000, ETH: 2500 };
const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
/** Deterministic fake bars for layout and practice. The base levels are placeholders, not quotes. */
export function simulatedCandles(symbol: string, interval: Interval, now = Date.now(), count = 200): CandleResponse {
  const g = INTERVALS[interval];
  const family = symbol.replace(/^M(?=NQ|ES)/, "");
  const seed = hash(family + interval);
  const noise = (i: number, k: number) => { let x = Math.imul((i ^ seed) + k * 7919, 2654435761) >>> 0; x ^= x >>> 16; return (x >>> 0) / 4294967296; };
  const base = BASE[symbol] ?? 100;
  const level = (i: number) => base * (1 + 0.012 * Math.sin(i / 47) + 0.006 * Math.sin(i / 13) + (noise(i, 1) - 0.5) * 0.002);
  const end = Math.floor(now / 1000 / g);
  const q = (v: number) => Math.round(v * 4) / 4;
  const candles = Array.from({ length: count }, (_, n) => {
    const i = end - count + 1 + n, open = q(level(i - 1)), close = q(level(i));
    return { time: i * g, open, close, high: q(Math.max(open, close) + noise(i, 2) * base * 0.0012), low: q(Math.min(open, close) - noise(i, 3) * base * 0.0012), volume: Math.round(200 + noise(i, 4) * 3000) };
  });
  return { symbol, interval, status: "simulated", source: "Built-in simulator", asOf: null, candles, note: "Invented data. These are not market prices." };
}
