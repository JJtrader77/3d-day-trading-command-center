import { NextResponse } from "next/server";
import { parseRss, type NewsItem } from "@/lib/market/rss";

const FEEDS = [
  { source: "Federal Reserve · monetary policy", url: "https://www.federalreserve.gov/feeds/press_monetary.xml" },
  { source: "Federal Reserve", url: "https://www.federalreserve.gov/feeds/press_all.xml" },
];
export const dynamic = "force-dynamic";

export async function GET() {
  const errors: string[] = [];
  const lists = await Promise.all(FEEDS.map(async (f) => {
    try {
      const r = await fetch(f.url, { next: { revalidate: 300 }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return parseRss(await r.text(), f.source);
    } catch (e) { errors.push(`${f.source}: ${e instanceof Error ? e.message : "unreachable"}`); return [] as NewsItem[]; }
  }));
  const seen = new Set<string>();
  const items = lists.flat().filter((i) => !seen.has(i.link) && seen.add(i.link)).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")).slice(0, 25);
  return NextResponse.json({ items, errors });
}
