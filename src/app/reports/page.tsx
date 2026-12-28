"use client";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/data/store";
import { buildReport, tradesCsv, type Period, type Report } from "@/lib/analytics/reports";
import { netPnl } from "@/lib/analytics/stats";
import { download } from "@/lib/download";
import { dayKey } from "@/lib/time";
import { money, num, pct, signed, tone } from "@/lib/format";
import { Empty, Field, PageTitle, Panel, Stat } from "@/components/ui";

const ascii = (s: string) => s.replace(/−/g, "-").replace(/[“”]/g, '"').replace(/[—–]/g, "-").replace(/[^\x20-\x7e\xa0-\xff]/g, "");

async function pdf(r: Report, demo: boolean, name: (id: string | null) => string) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF();
  doc.setFontSize(16); doc.text(ascii(`${demo ? "DEMO DATA - " : ""}Trading report: ${r.period} (${r.label})`), 14, 16);
  const s = r.summary;
  autoTable(doc, { startY: 22, theme: "grid", body: [
    ["Net P&L", signed(s.net)], ["Gross profit / loss", `${money(r.grossProfit)} / ${money(r.grossLoss)}`], ["Trades", String(s.total)], ["Win rate", pct(s.winRate)],
    ["Profit factor", s.profitFactor === Infinity ? "no losses" : num(s.profitFactor)], ["Discipline score", r.discipline == null ? "-" : `${r.discipline}/100`],
    ["Most profitable strategy", r.topStrategy ? `${r.topStrategy.name} (${signed(r.topStrategy.net)})` : "-"],
    ["Biggest mistake", r.biggestMistake ? `${r.biggestMistake.name} (${r.biggestMistake.count}x, ${signed(r.biggestMistake.net)})` : "-"],
    ["Improvements for next period", r.improvements.join("\n") || "-"],
  ].map((row) => row.map(ascii)) });
  for (const [title, list] of [["Best trades", r.best], ["Worst trades", r.worst], ["All trades", r.trades]] as const) {
    if (!list.length) continue;
    autoTable(doc, { head: [[title, "Symbol", "Side", "Strategy", "Net P&L"]], body: list.map((t) => [new Date(t.entryTime).toLocaleString(), t.instrument, t.direction, name(t.strategyId), signed(netPnl(t))].map(ascii)) });
  }
  doc.save(`trading-report-${r.period}-${r.anchor}.pdf`);
}

export default function Reports() {
  const { data, mode } = useStore();
  const [period, setPeriod] = useState<Period>("weekly");
  const [anchor, setAnchor] = useState(dayKey(new Date()));
  const r = useMemo(() => buildReport(data, period, anchor), [data, period, anchor]);
  const name = (id: string | null) => data.strategies.find((s) => s.id === id)?.name ?? "Untagged";
  const s = r.summary;
  const list = (title: string, trades: Report["best"]) => <Panel title={title}>{!trades.length ? <Empty>None</Empty> : <ul className="space-y-1 text-sm">{trades.map((t) => <li key={t.id} className="flex justify-between gap-2"><span>{new Date(t.entryTime).toLocaleDateString()} · {t.instrument} {t.direction} · {name(t.strategyId)}</span><span className={`num ${tone(netPnl(t))}`}>{signed(netPnl(t))}</span></li>)}</ul>}</Panel>;

  return (
    <div className="space-y-4">
      <PageTitle sub={r.label} action={<div className="flex gap-2"><button className="btn" disabled={!r.trades.length} onClick={() => download(`trades-${period}-${anchor}.csv`, "\ufeff" + tradesCsv(r.trades, name), "text/csv")}>Export CSV</button><button className="btn" disabled={!r.trades.length} onClick={() => pdf(r, mode === "demo", name)}>Export PDF</button></div>}>Performance Reports</PageTitle>
      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          {(["daily", "weekly", "monthly", "annual"] as const).map((p) => <button key={p} aria-pressed={period === p} className={`btn capitalize ${period === p ? "btn-go" : "btn-ghost"}`} onClick={() => setPeriod(p)}>{p}</button>)}
          <Field label="Any date in the period"><input type="date" className="input" value={anchor} onChange={(e) => e.target.value && setAnchor(e.target.value)} /></Field>
        </div>
      </Panel>
      {!r.trades.length ? <Panel><Empty>No closed trades in this period.</Empty></Panel> : <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Net P&L" value={signed(s.net)} className={tone(s.net)} />
          <Stat label="Total profits" value={money(r.grossProfit)} className="text-neon" />
          <Stat label="Total losses" value={money(r.grossLoss)} className="text-loss" />
          <Stat label="Win rate" value={pct(s.winRate)} hint={`${s.total} trades`} />
          <Stat label="Discipline score" value={r.discipline == null ? "—" : `${r.discipline}/100`} />
          <Stat label="Profit factor" value={num(s.profitFactor)} />
          <Stat label="Top strategy" value={r.topStrategy?.name ?? "—"} hint={r.topStrategy && signed(r.topStrategy.net)} />
          <Stat label="Biggest mistake" value={r.biggestMistake?.name ?? "—"} hint={r.biggestMistake && `${r.biggestMistake.count}× · ${signed(r.biggestMistake.net)}`} />
        </div>
        <Panel title="Improvements for the next period"><ol className="list-decimal pl-5 text-sm">{r.improvements.map((x) => <li key={x}>{x}</li>)}</ol></Panel>
        <div className="grid gap-4 lg:grid-cols-2">{list("Best trades", r.best)}{list("Worst trades", r.worst)}</div>
      </>}
    </div>
  );
}
