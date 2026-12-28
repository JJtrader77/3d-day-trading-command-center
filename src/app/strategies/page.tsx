"use client";
import { useState } from "react";
import { useStore } from "@/lib/data/store";
import { CATEGORIES, type Strategy, type StrategyCategory } from "@/lib/types";
import { summarize } from "@/lib/analytics/stats";
import { money, num, pct, signed, tone } from "@/lib/format";
import { Empty, Field, Modal, PageTitle, Panel, Screenshots } from "@/components/ui";

export default function Strategies() {
  const { data, put, remove, repo, mode } = useStore();
  const [cat, setCat] = useState<StrategyCategory | "">("");
  const [edit, setEdit] = useState<Strategy | null>(null);
  const [original, setOriginal] = useState<string[]>([]);
  const list = data.strategies.filter((s) => !cat || s.category === cat)
    .map((s) => ({ s, st: summarize(data.trades.filter((t) => t.strategyId === s.id)) })).sort((a, b) => b.st.net - a.st.net);
  const open = (s: Strategy) => { setOriginal(s.screenshots); setEdit(s); };
  const blank = (): Strategy => ({ id: crypto.randomUUID(), name: "", category: cat || "Breakouts", notes: "", rules: "", pineScript: "", screenshots: [], isDemo: mode === "demo" });

  return (
    <div className="space-y-4">
      <PageTitle sub="Profitability comes from the trades you tag in the journal." action={<button className="btn btn-go" onClick={() => open(blank())}>+ New strategy</button>}>Strategy Library</PageTitle>
      <div className="flex flex-wrap gap-2">
        {["", ...CATEGORIES].map((c) => <button key={c} aria-pressed={cat === c} className={`btn ${cat === c ? "btn-go" : "btn-ghost"}`} onClick={() => setCat(c as StrategyCategory | "")}>{c || "All"} <span className="text-mute">{data.strategies.filter((s) => !c || s.category === c).length}</span></button>)}
      </div>
      {!list.length && <Panel><Empty>No strategies here yet.</Empty></Panel>}
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {list.map(({ s, st }) => (
          <Panel key={s.id} title={s.category} action={<span className={`text-xs font-semibold ${!st.total ? "text-mute" : st.net > 0 ? "text-neon" : "text-loss"}`}>{!st.total ? "No trades yet" : st.total < 20 ? `${st.net > 0 ? "Profitable" : "Losing"} · small sample` : st.net > 0 ? "Makes money" : "Loses money"}</span>}>
            <h3 className="text-lg font-bold text-white">{s.name}</h3>
            <div className="num mt-2 grid grid-cols-3 gap-2 text-sm">
              <div><div className="text-xs text-mute">Net</div><div className={tone(st.net)}>{signed(st.net)}</div></div>
              <div><div className="text-xs text-mute">Win rate</div>{pct(st.winRate)}</div>
              <div><div className="text-xs text-mute">Trades</div>{st.total}</div>
              <div><div className="text-xs text-mute">Expectancy</div>{money(st.expectancy)}</div>
              <div><div className="text-xs text-mute">Profit factor</div>{num(st.profitFactor)}</div>
              <div><div className="text-xs text-mute">Avg R</div>{num(st.avgR)}</div>
            </div>
            {s.rules && <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-mute">{s.rules}</p>}
            <div className="mt-2"><Screenshots refs={s.screenshots} /></div>
            <button className="btn mt-3" onClick={() => open(s)}>Open</button>
          </Panel>
        ))}
      </div>
      {edit && (
        <Modal title={edit.name || "New strategy"} onClose={() => setEdit(null)}>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            await put("strategies", edit);
            for (const r of original) if (!edit.screenshots.includes(r)) await repo!.removeImage(r);
            setEdit(null);
          }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name"><input className="input" required maxLength={80} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
              <Field label="Category"><select className="input" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value as StrategyCategory })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
            </div>
            <Field label="Entry / exit rules"><textarea className="input" rows={4} value={edit.rules} onChange={(e) => setEdit({ ...edit, rules: e.target.value })} /></Field>
            <Field label="Notes"><textarea className="input" rows={3} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
            <Field label="Pine Script (stored for reference; it runs in TradingView, not here)"><textarea className="input num" rows={6} spellCheck={false} value={edit.pineScript} onChange={(e) => setEdit({ ...edit, pineScript: e.target.value })} /></Field>
            <Screenshots refs={edit.screenshots} onChange={(screenshots) => setEdit((x) => x && { ...x, screenshots })} />
            <div className="flex gap-2">
              <button className="btn btn-go">Save</button>
              {data.strategies.some((s) => s.id === edit.id) && <button type="button" className="btn btn-danger" onClick={async () => {
                if (!confirm("Delete this strategy? Its trades stay and become untagged.")) return;
                for (const t of data.trades.filter((t) => t.strategyId === edit.id)) await put("trades", { ...t, strategyId: null });
                await remove("strategies", edit.id);
                for (const r of original) await repo!.removeImage(r);
                setEdit(null);
              }}>Delete</button>}
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
