"use client";
import { CandlestickSeries, ColorType, createChart, HistogramSeries, LineSeries, LineStyle, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef } from "react";
import { ema } from "@/lib/market/signals";
import type { Candle } from "@/lib/market/types";

export default function CandleChart({ candles, support, resistance }: { candles: Candle[]; support: number[]; resistance: number[] }) {
  const el = useRef<HTMLDivElement>(null);
  const api = useRef<{ set: (c: Candle[], s: number[], r: number[]) => void } | null>(null);
  useEffect(() => {
    const chart = createChart(el.current!, { autoSize: true, layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#7d8896" }, grid: { vertLines: { color: "rgba(255,255,255,0.05)" }, horzLines: { color: "rgba(255,255,255,0.05)" } }, timeScale: { timeVisible: true, borderColor: "rgba(255,255,255,0.1)", tickMarkFormatter: (t: number, type: number) => type < 3 ? new Date(t * 1000).toLocaleDateString([], { month: "short", day: "numeric" }) : new Date(t * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }, rightPriceScale: { borderColor: "rgba(255,255,255,0.1)" },
      localization: { timeFormatter: (t: number) => new Date(t * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) } });
    const price = chart.addSeries(CandlestickSeries, { upColor: "#39ff88", downColor: "#ff5470", borderVisible: false, wickUpColor: "#39ff88", wickDownColor: "#ff5470" });
    const fast = chart.addSeries(LineSeries, { color: "#2fa8ff", lineWidth: 1, priceLineVisible: false, lastValueVisible: false, title: "" });
    const slow = chart.addSeries(LineSeries, { color: "#c3ccd6", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
    const volume = chart.addSeries(HistogramSeries, { priceFormat: { type: "volume" }, priceScaleId: "" });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    let lines: ReturnType<typeof price.createPriceLine>[] = [], fitted = false;
    api.current = { set: (c, s, r) => {
      const t = (x: Candle) => x.time as UTCTimestamp;
      price.setData(c.map((x) => ({ ...x, time: t(x) })));
      volume.setData(c.map((x) => ({ time: t(x), value: x.volume, color: x.close >= x.open ? "rgba(57,255,136,0.3)" : "rgba(255,84,112,0.3)" })));
      const closes = c.map((x) => x.close);
      const f = ema(closes, 20), sl = ema(closes, 50);
      fast.setData(c.map((x, i) => ({ time: t(x), value: f[i] })));
      slow.setData(c.map((x, i) => ({ time: t(x), value: sl[i] })));
      lines.forEach((l) => price.removePriceLine(l));
      lines = [...s.map((p) => [p, "S", "#39ff88"] as const), ...r.map((p) => [p, "R", "#ff5470"] as const)].map(([p, title, color]) => price.createPriceLine({ price: p, title, color, lineStyle: LineStyle.Dashed, lineWidth: 1 }));
      if (!fitted && c.length) { chart.timeScale().fitContent(); fitted = true; }
    } };
    return () => { api.current = null; chart.remove(); };
  }, []);
  useEffect(() => { api.current?.set(candles, support, resistance); }, [candles, support, resistance]);
  return <div ref={el} className="h-[340px] w-full sm:h-[440px]" />;
}
