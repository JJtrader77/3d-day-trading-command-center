"use client";
import { useState } from "react";
import { dayKey } from "@/lib/time";
import { money, signed, tone } from "@/lib/format";

export function Calendar({ days }: { days: Map<string, { pnl: number; trades: number }> }) {
  const [cursor, setCursor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12));
  const [sel, setSel] = useState<string | null>(null);
  const y = cursor.getFullYear(), m = cursor.getMonth();
  const lead = (new Date(y, m, 1).getDay() + 6) % 7, len = new Date(y, m + 1, 0).getDate();
  const max = Math.max(1, ...[...days.values()].map((d) => Math.abs(d.pnl)));
  const move = (d: number) => { setSel(null); setCursor(new Date(y, m + d, 1, 12)); };
  const s = sel ? days.get(sel) : null;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between"><button className="btn btn-ghost" onClick={() => move(-1)} aria-label="Previous month">‹</button><div className="text-sm font-semibold text-white">{cursor.toLocaleString("en-US", { month: "long", year: "numeric" })}</div><button className="btn btn-ghost" onClick={() => move(1)} aria-label="Next month">›</button></div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-mute">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <div key={i}>{d}</div>)}
        {Array.from({ length: lead }, (_, i) => <div key={`l${i}`} />)}
        {Array.from({ length: len }, (_, i) => {
          const k = dayKey(new Date(y, m, i + 1, 12)), d = days.get(k);
          const a = d ? 0.15 + 0.5 * (Math.abs(d.pnl) / max) : 0;
          return (
            <button key={k} onClick={() => setSel(k)} title={d ? `${signed(d.pnl)} · ${d.trades} trades` : "No trades"} className={`min-h-11 rounded-md border p-0.5 ${sel === k ? "border-volt" : "border-white/8"}`} style={d ? { background: d.pnl >= 0 ? `rgb(57 255 136 / ${a})` : `rgb(255 84 112 / ${a})` } : undefined}>
              <div>{i + 1}</div>
              {d && <div className="num truncate text-[10px] text-white">{d.pnl > 0 ? "+" : d.pnl < 0 ? "−" : ""}{money(Math.abs(d.pnl), 0).slice(1)}</div>}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-mute">{sel ? <>{sel}: {s ? <span className={`num ${tone(s.pnl)}`}>{signed(s.pnl)} across {s.trades} trade{s.trades > 1 ? "s" : ""}</span> : "no closed trades"}</> : "Select a day for detail."}</p>
    </div>
  );
}
