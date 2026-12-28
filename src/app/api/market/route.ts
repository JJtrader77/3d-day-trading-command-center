import { NextResponse } from "next/server";
import { coinbaseCandles, databentoCandles, simulatedCandles } from "@/lib/market/providers";
import { INTERVALS, type CandleResponse, type Interval } from "@/lib/market/types";
import { getInstrument } from "@/lib/instruments";
import { authorize } from "@/lib/server/auth";

const cache = new Map<string, { at: number; data: CandleResponse }>();

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const inst = getInstrument(q.get("symbol") ?? "");
  const interval = (q.get("interval") ?? "5m") as Interval;
  if (!inst || !(interval in INTERVALS)) return NextResponse.json({ error: "Unknown symbol or interval" }, { status: 400 });
  const { symbol, kind } = inst;
  if (q.get("simulate") === "1") return NextResponse.json(simulatedCandles(symbol, interval));
  const key = process.env.DATABENTO_API_KEY;
  if (kind === "future") {
    if (!key) return NextResponse.json({ ...simulatedCandles(symbol, interval), note: "Simulated: no CME data key is configured (DATABENTO_API_KEY). These are not market prices." });
    const auth = await authorize(req);
    if (!auth.ok) return NextResponse.json({ ...simulatedCandles(symbol, interval), note: `Simulated: ${auth.reason} These are not market prices.` });
  }
  const id = `${symbol}:${interval}`;
  const hit = cache.get(id);
  const ttl = kind === "future" ? 60_000 : 10_000;
  if (hit && Date.now() - hit.at < ttl) return NextResponse.json(hit.data);
  try {
    const data = kind === "crypto" ? await coinbaseCandles(symbol as "BTC" | "ETH", interval) : await databentoCandles(symbol, interval, key!);
    cache.set(id, { at: Date.now(), data });
    return NextResponse.json(data);
  } catch (e) {
    // Fail visibly. Simulated bars are only served when explicitly requested.
    return NextResponse.json({ symbol, interval, status: "unavailable", source: kind === "crypto" ? "Coinbase Exchange" : "Databento", asOf: null, candles: [], note: e instanceof Error && /returned/.test(e.message) ? e.message : "The data provider could not be reached." } satisfies CandleResponse);
  }
}
