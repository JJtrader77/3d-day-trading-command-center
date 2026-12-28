"use client";
import { useEffect, useRef } from "react";

/** Official TradingView embed widgets. Their data and its delay are governed by TradingView. */
export function TradingViewWidget({ widget, config, height }: { widget: "advanced-chart" | "events"; config: Record<string, unknown>; height: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const json = JSON.stringify(config);
  useEffect(() => {
    const host = ref.current!;
    const inner = document.createElement("div");
    inner.className = "tradingview-widget-container__widget";
    inner.style.height = "100%";
    const script = document.createElement("script");
    script.src = `https://s3.tradingview.com/external-embedding/embed-widget-${widget}.js`;
    script.async = true;
    script.textContent = json;
    script.onerror = () => { inner.textContent = "TradingView could not be loaded (network or ad blocker)."; };
    host.replaceChildren(inner, script);
    return () => host.replaceChildren();
  }, [widget, json]);
  return <div ref={ref} className="tradingview-widget-container" style={{ height }} />;
}
/** Free embeds do not include CME futures, so index CFDs stand in and are labelled as proxies. */
export const TV_SYMBOL: Record<string, { symbol: string; proxy?: string }> = {
  NQ: { symbol: "FOREXCOM:NSXUSD", proxy: "Nasdaq-100 CFD" }, MNQ: { symbol: "FOREXCOM:NSXUSD", proxy: "Nasdaq-100 CFD" },
  ES: { symbol: "FOREXCOM:SPXUSD", proxy: "S&P 500 CFD" }, MES: { symbol: "FOREXCOM:SPXUSD", proxy: "S&P 500 CFD" },
  BTC: { symbol: "COINBASE:BTCUSD" }, ETH: { symbol: "COINBASE:ETHUSD" },
};
