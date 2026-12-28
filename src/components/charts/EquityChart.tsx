"use client";
import { useState } from "react";
import { money } from "@/lib/format";

/** Single-series equity line with crosshair tooltip. */
export function EquityChart({ points }: { points: { time: string; equity: number; drawdown: number }[] }) {
  const [i, setI] = useState<number | null>(null);
  if (points.length < 2) return <p className="py-10 text-center text-sm text-mute">Two closed trades are needed to draw the curve.</p>;
  const W = 600, H = 190;
  const ys = points.map((p) => p.equity), lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const x = (k: number) => (k / (points.length - 1)) * W;
  const y = (v: number) => H - 8 - ((v - lo) / span) * (H - 16);
  const line = points.map((p, k) => `${k ? "L" : "M"}${x(k).toFixed(1)},${y(p.equity).toFixed(1)}`).join("");
  const p = i == null ? null : points[i];
  return (
    <div>
      <div className="num mb-1 flex justify-between text-xs text-mute"><span>High {money(hi, 0)}</span><span className="text-white">{p ? `${new Date(p.time).toLocaleDateString()} · ${money(p.equity, 0)}` : `Latest ${money(ys.at(-1)!, 0)}`}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-48 w-full touch-pan-y" role="img" aria-label={`Equity curve from ${money(ys[0])} to ${money(ys.at(-1)!)}`}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setI(Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - r.left) / r.width) * (points.length - 1))))); }}
        onPointerLeave={() => setI(null)}>
        <defs><linearGradient id="eq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2fa8ff" stopOpacity=".35" /><stop offset="1" stopColor="#2fa8ff" stopOpacity="0" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="#ffffff" strokeOpacity=".07" />)}
        <path d={`${line}L${W},${H}L0,${H}Z`} fill="url(#eq)" />
        <path d={line} fill="none" stroke="#2fa8ff" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {i != null && <line x1={x(i)} x2={x(i)} y1="0" y2={H} stroke="#c3ccd6" strokeOpacity=".5" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="num text-xs text-mute">Low {money(lo, 0)}</div>
    </div>
  );
}
