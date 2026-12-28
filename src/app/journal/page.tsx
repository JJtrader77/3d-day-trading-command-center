"use client";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/data/store";
import type { Trade } from "@/lib/types";
import { isClosed, netPnl, plannedRR, riskAmount, rMultiple, summarize } from "@/lib/analytics/stats";
import { dayKey, sessionOf } from "@/lib/time";
import { money, num, pct, signed, tone } from "@/lib/format";
import { Empty, Field, Modal, PageTitle, Panel, Screenshots } from "@/components/ui";
import { TradeForm } from "@/components/trade/TradeForm";

const BLANK = { q: "", instrument: "", direction: "", strategy: "", result: "", from: "", to: "" };

export default function Journal() {
  const { data, remove, repo } = useStore();
  const [f, setF] = useState(BLANK);
  const [edit, setEdit] = useState<Trade | "new" | null>(null);
  const [view, setView] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  useEffect(() => { if (new URLSearchParams(location.search).get("new")) { setEdit("new"); history.replaceState(null, "", "/journal"); } }, []);
  const sname = (id: string | null) => data.strategies.find((s) => s.id === id)?.name ?? "—";

  const rows = useMemo(() => data.trades.filter((t) => {
    const d = dayKey(t.entryTime), p = netPnl(t);
    const text = `${t.instrument} ${t.entryReason} ${t.exitReason} ${t.lessons} ${t.mistakes.join(" ")} ${sname(t.strategyId)}`.toLowerCase();
    return (!f.q || text.includes(f.q.toLowerCase())) && (!f.instrument || t.instrument === f.instrument) && (!f.direction || t.direction === f.direction)
      && (!f.strategy || t.strategyId === f.strategy) && (!f.from || d >= f.from) && (!f.to || d <= f.to)
      && (!f.result || (f.result === "open" ? !isClosed(t) : isClosed(t) && (f.result === "win" ? p > 0 : p < 0)));
  }).sort((a, b) => b.entryTime.localeCompare(a.entryTime)), [data, f]);
  const s = summarize(rows);
  const PER = 50, pages = Math.max(1, Math.ceil(rows.length / PER)), cur = Math.min(page, pages - 1);
  const open = data.trades.find((t) => t.id === view);
  const filter = (k: keyof typeof BLANK, v: string) => { setPage(0); setF({ ...f, [k]: v }); };
  const select = (label: string, k: keyof typeof BLANK, opts: [string, string][]) => (
    <Field label={label}><select className="input" value={f[k]} onChange={(e) => filter(k, e.target.value)}><option value="">All</option>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
  );

  return (
    <div className="space-y-4">
      <PageTitle sub="Record every trade. Your statistics and coach are built from this." action={<button className="btn btn-go" onClick={() => setEdit("new")}>+ Record trade</button>}>Trade Journal</PageTitle>
      <Panel title="Filter">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          <Field label="Search"><input className="input" value={f.q} placeholder="reason, lesson, mistake…" onChange={(e) => filter("q", e.target.value)} /></Field>
          {select("Instrument", "instrument", [...new Set(data.trades.map((t) => t.instrument))].sort().map((x) => [x, x]))}
          {select("Direction", "direction", [["long", "Long"], ["short", "Short"]])}
          {select("Strategy", "strategy", data.strategies.map((x) => [x.id, x.name]))}
          {select("Result", "result", [["win", "Winners"], ["loss", "Losers"], ["open", "Open"]])}
          <Field label="From"><input type="date" className="input" value={f.from} onChange={(e) => filter("from", e.target.value)} /></Field>
          <Field label="To"><input type="date" className="input" value={f.to} onChange={(e) => filter("to", e.target.value)} /></Field>
        </div>
        <p className="num mt-3 text-sm">{rows.length} trades · net <span className={tone(s.net)}>{signed(s.net)}</span> · win rate {pct(s.winRate)} · PF {num(s.profitFactor)} <button className="ml-3 text-volt underline" onClick={() => { setF(BLANK); setPage(0); }}>reset</button></p>
      </Panel>
      <Panel>
        {!rows.length ? <Empty>No trades match. {data.trades.length ? "Reset the filters." : "Record your first trade."}</Empty> : (
          <div className="overflow-x-auto">
            <table className="grid-table">
              <thead><tr><th>Entry</th><th>Symbol</th><th>Side</th><th>Size</th><th>In → Out</th><th>Planned</th><th>R</th><th>Strategy</th><th>Net P&L</th><th /></tr></thead>
              <tbody className="num">
                {rows.slice(cur * PER, (cur + 1) * PER).map((t) => (
                  <tr key={t.id} className="hover:bg-white/5">
                    <td>{new Date(t.entryTime).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                    <td className="font-semibold text-white">{t.instrument}{t.isDemo && <span className="ml-1 text-[10px] text-warn">DEMO</span>}</td>
                    <td className={t.direction === "long" ? "text-neon" : "text-loss"}>{t.direction}</td>
                    <td>{t.size}</td><td>{t.entryPrice} → {t.exitPrice ?? "open"}</td>
                    <td>{plannedRR(t) ? `1:${num(plannedRR(t), 1)}` : "—"}</td><td>{num(rMultiple(t))}</td>
                    <td className="font-sans">{sname(t.strategyId)}</td>
                    <td className={tone(isClosed(t) ? netPnl(t) : null)}>{isClosed(t) ? signed(netPnl(t)) : "open"}</td>
                    <td><button className="btn btn-ghost" onClick={() => setView(t.id)}>Review</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && <div className="mt-3 flex items-center gap-3 text-sm"><button className="btn btn-ghost" disabled={!cur} onClick={() => setPage(cur - 1)}>Previous</button>Page {cur + 1} of {pages}<button className="btn btn-ghost" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Next</button></div>}
      </Panel>

      {edit && <Modal title={edit === "new" ? "Record a trade" : "Edit trade"} onClose={() => setEdit(null)}><TradeForm initial={edit === "new" ? undefined : edit} onDone={() => setEdit(null)} /></Modal>}
      {open && !edit && (
        <Modal title={`${open.instrument} ${open.direction} · ${isClosed(open) ? signed(netPnl(open)) : "open"}`} onClose={() => setView(null)}>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {([["Entry time", new Date(open.entryTime).toLocaleString()], ["Exit time", open.exitTime ? new Date(open.exitTime).toLocaleString() : "—"], ["Session", sessionOf(open.entryTime)], ["Strategy", sname(open.strategyId)],
              ["Entry", open.entryPrice], ["Exit", open.exitPrice ?? "—"], ["Stop", open.stopLoss ?? "—"], ["Target", open.takeProfit ?? "—"],
              ["Size", open.size], ["Risk", money(riskAmount(open))], ["Planned R:R", plannedRR(open) ? `1 : ${num(plannedRR(open))}` : "—"], ["R result", num(rMultiple(open))],
              ["Emotion before", open.emotionBefore || "—"], ["Emotion during", open.emotionDuring || "—"], ["Followed plan", open.followedPlan == null ? "—" : open.followedPlan ? "Yes" : "No"], ["Fees", money(open.fees)]] as [string, React.ReactNode][])
              .map(([k, v]) => <div key={k}><dt className="text-xs text-mute">{k}</dt><dd className="num text-white">{v}</dd></div>)}
          </dl>
          {([["Why I entered", open.entryReason], ["Why I exited", open.exitReason], ["Mistakes", open.mistakes.join(", ")], ["Lessons", open.lessons]] as const).map(([k, v]) => <div key={k} className="mt-3"><div className="text-xs text-mute">{k}</div><p className="whitespace-pre-wrap text-sm">{v || "—"}</p></div>)}
          <div className="mt-3"><Screenshots refs={open.screenshots} /></div>
          <div className="mt-4 flex gap-2">
            <button className="btn" onClick={() => setEdit(open)}>Edit</button>
            <button className="btn btn-danger" onClick={async () => {
              if (!confirm("Delete this trade permanently?")) return;
              await remove("trades", open.id);
              for (const r of open.screenshots) await repo!.removeImage(r);
              setView(null);
            }}>Delete</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
