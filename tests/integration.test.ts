import { describe, expect, it } from "vitest";
import { aggregate, coinbaseCandles, databentoCandles, parseDatabento, simulatedCandles } from "@/lib/market/providers";
import { readMarket } from "@/lib/market/signals";
import { parseRss } from "@/lib/market/rss";
import { parseAlert } from "@/lib/server/webhook";

const reply = (body: unknown) => new Response(typeof body === "string" ? body : JSON.stringify(body));

describe("market providers (mocked responses)", () => {
  it("maps Coinbase column order and labels freshness", async () => {
    const rows = [[1300, 9, 12, 10, 11, 5], [1000, 8, 11, 9, 10, 4]];
    const f = (async () => reply(rows)) as typeof fetch;
    const r = await coinbaseCandles("BTC", "5m", f, 1500_000);
    expect(r.candles[1]).toEqual({ time: 1300, low: 9, high: 12, open: 10, close: 11, volume: 5 });
    expect(r.status).toBe("realtime");
    expect((await coinbaseCandles("BTC", "5m", f, 999_999_000)).status).toBe("delayed");
    await expect(coinbaseCandles("BTC", "5m", (async () => new Response("", { status: 500 })) as typeof fetch)).rejects.toThrow("500");
  });
  it("parses Databento JSON, aggregates and always says delayed", async () => {
    const line = (ts: string, o: string) => JSON.stringify({ hd: { ts_event: ts }, open: o, high: "21002.25", low: "20999.00", close: "21001.00", volume: "10" });
    const body = [line("2027-01-05T14:30:00.000000000Z", "21000.00"), line("2027-01-05T14:31:00.000000000Z", "21001.00")].join("\n");
    expect(parseDatabento(line("1798986600000000000", "21000000000000"))[0]).toMatchObject({ time: 1798986600, open: 21000 });
    const calls: string[] = [];
    const f = (async (u: string) => { calls.push(u); return reply(u.includes("metadata") ? { end: "2027-01-05T15:00:00Z" } : body); }) as unknown as typeof fetch;
    const r = await databentoCandles("NQ", "5m", "k", f);
    expect(r.status).toBe("delayed");
    expect(r.candles).toEqual([{ time: Date.parse("2027-01-05T14:30:00Z") / 1000, open: 21000, high: 21002.25, low: 20999, close: 21001, volume: 20 }]);
    expect(calls).toHaveLength(2);
  });
  it("aggregates and simulates deterministically with a label", () => {
    expect(aggregate([{ time: 60, open: 1, high: 3, low: 1, close: 2, volume: 1 }, { time: 120, open: 2, high: 4, low: 0, close: 3, volume: 2 }], 300)).toEqual([{ time: 0, open: 1, high: 4, low: 0, close: 3, volume: 3 }]);
    const a = simulatedCandles("NQ", "5m", 1e12), b = simulatedCandles("NQ", "5m", 1e12);
    expect(a).toEqual(b);
    expect(a.status).toBe("simulated");
    expect(a.candles.every((c) => c.high >= Math.max(c.open, c.close) && c.low <= Math.min(c.open, c.close))).toBe(true);
    const read = readMarket(a.candles)!;
    expect(read.support.every((s) => s < read.price)).toBe(true);
    expect(read.resistance.every((s) => s > read.price)).toBe(true);
  });
  it("parses RSS and drops unsafe links", () => {
    const xml = `<rss><item><title><![CDATA[Rates &amp; policy]]></title><link>https://example.gov/a</link><pubDate>Tue, 05 Jan 2027 19:00:00 GMT</pubDate></item><item><title>bad</title><link>javascript:alert(1)</link></item></rss>`;
    expect(parseRss(xml, "Fed")).toEqual([{ title: "Rates & policy", link: "https://example.gov/a", date: "2027-01-05T19:00:00.000Z", source: "Fed" }]);
  });
});

describe("webhook payload", () => {
  const token = "a".repeat(48);
  it("accepts TradingView-style JSON and rejects the rest", () => {
    expect(parseAlert(JSON.stringify({ token, symbol: "MNQ1!", action: "BUY", price: "21000.25", timeframe: 5 }))).toMatchObject({ action: "buy", price: 21000.25, timeframe: "5" });
    expect(parseAlert("buy now")).toBeNull();
    expect(parseAlert(JSON.stringify({ token: "short", symbol: "X", action: "buy" }))).toBeNull();
    expect(parseAlert(JSON.stringify({ token, symbol: "X", action: "market-order" }))).toBeNull();
    expect(parseAlert("x".repeat(9000))).toBeNull();
  });
});
