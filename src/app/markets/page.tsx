"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { INSTRUMENTS } from "@/lib/instruments";
import type { CandleResponse, DataStatus, Interval } from "@/lib/market/types";
import { INTERVALS } from "@/lib/market/types";
import { readMarket } from "@/lib/market/signals";
import type { NewsItem } from "@/lib/market/rss";
import { supabase } from "@/lib/data/supabase";
import { upcomingFomc } from "@/lib/market/fomc";
import { dayKey, parseDay } from "@/lib/time";
import { num } from "@/lib/format";
import { Empty, PageTitle, Panel, Stat } from "@/components/ui";
import { TradingViewWidget, TV_SYMBOL } from "@/components/TradingViewWidget";

const CandleChart = dynamic(() => import("@/components/charts/CandleChart"), { ssr: false });
const BADGE: Record<DataStatus, [string, string]> = {
  realtime: ["● REAL-TIME", "border-neon/60 text-neon"], delayed: ["◷ DELAYED", "border-volt/60 text-volt"],
  simulated: ["⚠ SIMULATED", "border-warn bg-warn/15 text-warn"], unavailable: ["✕ UNAVAILABLE", "border-loss/60 text-loss"],
};
const Badge = ({ s }: { s: DataStatus }) => <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${BADGE[s][1]}`}>{BADGE[s][0]}</span>;

async function load(symbol: string, interval: Interval, simulate = false): Promise<CandleResponse> {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token;
  const res = await fetch(`/api/market?symbol=${symbol}&interval=${interval}${simulate ? "&simulate=1" : ""}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error(`Market request failed (${res.status})`);
  return res.json();
}

export default function Markets() {
  const [symbol, setSymbol] = useState("BTC");
  const [interval, setIv] = useState<Interval>("5m");
  const [main, setMain] = useState<CandleResponse | null>(null);
  const [quotes, setQuotes] = useState<Record<string, CandleResponse>>({});
  const [simulate, setSimulate] = useState(false);
  const [view, setView] = useState<"terminal" | "tradingview">("terminal");
  const [news, setNews] = useState<{ items: NewsItem[]; errors: string[] } | null>(null);

  useEffect(() => {
    let live = true;
    setMain(null);
    const run = () => load(symbol, interval, simulate).then((d) => live && setMain(d)).catch((e) => live && setMain({ symbol, interval, status: "unavailable", source: "App server", asOf: null, candles: [], note: e.message }));
    run();
    const t = window.setInterval(() => !document.hidden && run(), 15_000);
    return () => { live = false; clearInterval(t); };
  }, [symbol, interval, simulate]);
  const strip = useCallback(() => Promise.all(INSTRUMENTS.map((i) => load(i.symbol, "5m").then((d) => setQuotes((q) => ({ ...q, [i.symbol]: d }))).catch(() => {}))), []);
  useEffect(() => { strip(); const t = window.setInterval(() => !document.hidden && strip(), 60_000); return () => clearInterval(t); }, [strip]);
  useEffect(() => { const run = () => fetch("/api/news").then((r) => r.json()).then(setNews).catch(() => setNews({ items: [], errors: ["News request failed"] })); run(); const t = window.setInterval(run, 300_000); return () => clearInterval(t); }, []);

  const read = useMemo(() => (main ? readMarket(main.candles) : null), [main]);
  const none = useMemo(() => [] as number[], []);
  const tv = TV_SYMBOL[symbol];
  const last = main?.candles.at(-1);

  return (
    <div className="space-y-4">
      <PageTitle sub="Every price is labelled by source and freshness.">Live Market Terminal</PageTitle>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        {INSTRUMENTS.map((i) => {
          const q = quotes[i.symbol], c = q?.candles.at(-1);
          return (
            <button key={i.symbol} onClick={() => { setSymbol(i.symbol); setSimulate(false); }} aria-pressed={symbol === i.symbol} className={`glass p-3 text-left ${symbol === i.symbol ? "border-neon/70!" : ""}`}>
              <div className="flex items-center justify-between gap-1"><b className="text-white">{i.symbol}</b>{q && <Badge s={q.status} />}</div>
              <div className="num mt-1 text-lg text-white">{c ? c.close.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}</div>
              <div className="truncate text-[11px] text-mute">{i.name}</div>
            </button>
          );
        })}
      </div>
      <Panel title={`${symbol} chart`} action={
        <div className="flex flex-wrap gap-1">
          {(["terminal", "tradingview"] as const).map((v) => <button key={v} className={`btn ${view === v ? "btn-go" : "btn-ghost"}`} onClick={() => setView(v)}>{v === "terminal" ? "Terminal" : "TradingView"}</button>)}
          {view === "terminal" && (Object.keys(INTERVALS) as Interval[]).map((i) => <button key={i} className={`btn ${interval === i ? "" : "btn-ghost"}`} onClick={() => setIv(i)}>{i}</button>)}
        </div>}>
        {view === "tradingview" ? <>
          {tv.proxy && <p className="mb-2 text-sm text-warn">⚠ Proxy chart: this is a {tv.proxy}, not the {symbol} futures contract. Prices differ.</p>}
          <TradingViewWidget widget="advanced-chart" height={520} config={{ autosize: true, symbol: tv.symbol, interval: interval === "1d" ? "D" : String(INTERVALS[interval] / 60), theme: "dark", style: "1", timezone: "America/New_York", backgroundColor: "#05080b", allow_symbol_change: true }} />
        </> : <>
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-mute">
            {main ? <><Badge s={main.status} /><span>Source: {main.source}</span>{main.asOf && <span>· as of {new Date(main.asOf).toLocaleString()}</span>}{main.note && <span className="text-warn">· {main.note}</span>}</> : "Loading…"}
            {main?.status === "unavailable" && <button className="btn btn-ghost" onClick={() => setSimulate(true)}>Show simulated data instead</button>}
            {simulate && <button className="btn btn-ghost" onClick={() => setSimulate(false)}>Back to the live feed</button>}
          </div>
          <div className="relative">
            <CandleChart key={`${symbol}-${interval}`} candles={main?.candles ?? []} support={read?.support ?? none} resistance={read?.resistance ?? none} />
            {main?.status === "simulated" && <div aria-hidden className="pointer-events-none absolute inset-0 z-10 grid place-items-center text-4xl font-black tracking-widest text-warn/20 sm:text-6xl">SIMULATED</div>}
          </div>
          <p className="mt-1 text-xs text-mute">Blue: EMA 20 · Silver: EMA 50 · Dashed S/R: recent swing levels · Times are local.</p>
        </>}
      </Panel>
      {view === "terminal" && (
        <div>
          {main?.status === "simulated" && <p className="mb-2 text-sm text-warn">The readings below describe invented data.</p>}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            <Stat label="Trend" value={read?.trend ?? "—"} hint={read?.reason} />
            <Stat label="Signal" value={read?.signal ?? "—"} className={read?.signal === "Bullish" ? "text-neon" : read?.signal === "Bearish" ? "text-loss" : "text-silver"} hint="technical reading, not advice" />
            <Stat label="Volatility (ATR 14)" value={num(read?.atr)} hint={read ? `${read.atrPct.toFixed(2)}% of price` : undefined} />
            <Stat label="Volume (last bar)" value={last ? last.volume.toLocaleString("en-US", { maximumFractionDigits: 1 }) : "—"} hint={read?.volumeRatio ? `${read.volumeRatio.toFixed(1)}× 20-bar avg · bar may be forming` : undefined} />
            <Stat label="Support" value={read?.support.length ? num(read.support[0]) : "—"} hint={read?.support[1] ? `next ${num(read.support[1])}` : undefined} />
            <Stat label="Resistance" value={read?.resistance.length ? num(read.resistance[0]) : "—"} hint={read?.resistance[1] ? `next ${num(read.resistance[1])}` : undefined} />
            <Stat label="Last price" value={num(last?.close)} />
          </div>
        </div>
      )}
      <Panel title="Important events: FOMC meetings 2027" action={<a className="text-xs text-volt underline" href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm" target="_blank" rel="noreferrer">Official calendar</a>}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          {upcomingFomc(dayKey(new Date())).map((m, i) => (
            <div key={m.start} className={`rounded-lg border p-2 ${i === 0 ? "border-warn/60 bg-warn/10" : "border-white/10"}`}>
              <div className="num text-sm text-white">{parseDay(m.start).toLocaleDateString("en-US", { month: "short", day: "numeric" })}–{parseDay(m.end).getDate()}</div>
              <div className="text-[11px] text-mute">{m.sep ? "with projections" : "rate decision"}{i === 0 && " · next"}</div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-mute">Dates are tentative per the Federal Reserve, copied Dec 28, 2026. Statements are released on the second day.</p>
      </Panel>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Economic calendar (TradingView)"><TradingViewWidget widget="events" height={460} config={{ colorTheme: "dark", isTransparent: true, width: "100%", height: "100%", locale: "en", importanceFilter: "0,1", countryFilter: "us" }} /></Panel>
        <Panel title="Federal Reserve announcements and news">
          {!news ? <Empty>Loading…</Empty> : !news.items.length ? <Empty>No headlines available. {news.errors.join(" · ")}</Empty> : (
            <ul className="max-h-[460px] space-y-2 overflow-auto text-sm">{news.items.map((n) => <li key={n.link} className="border-b border-white/5 pb-2"><a className="text-white hover:text-volt" href={n.link} target="_blank" rel="noreferrer">{n.title}</a><div className="text-xs text-mute">{n.source}{n.date && ` · ${new Date(n.date).toLocaleDateString()}`}</div></li>)}</ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
