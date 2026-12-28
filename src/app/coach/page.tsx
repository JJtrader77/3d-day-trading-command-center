"use client";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/data/store";
import { supabase } from "@/lib/data/supabase";
import { analyze } from "@/lib/analytics/coach";
import { closedSorted, netPnl, rMultiple, summarize } from "@/lib/analytics/stats";
import { sessionOf } from "@/lib/time";
import type { AiReview } from "@/lib/server/ai-schema";
import { money, num, pct, signed, tone } from "@/lib/format";
import { Empty, PageTitle, Panel } from "@/components/ui";

export default function Coach() {
  const { data } = useStore();
  const [from, setFrom] = useState("");
  const trades = useMemo(() => data.trades.filter((t) => !from || t.entryTime >= new Date(`${from}T00:00`).toISOString()), [data.trades, from]);
  const r = useMemo(() => analyze({ ...data, trades }), [data, trades]);
  const [ai, setAi] = useState<{ review: AiReview; model: string } | null>(null);
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);

  async function askAi() {
    setBusy(true); setErr(""); setAi(null);
    try {
      const token = (await supabase?.auth.getSession())?.data.session?.access_token;
      const digest = closedSorted(trades).slice(-150).map((t) => ({
        time: t.entryTime, session: sessionOf(t.entryTime), symbol: t.instrument, side: t.direction, pnl: Math.round(netPnl(t)), r: rMultiple(t)?.toFixed(2) ?? null,
        strategy: data.strategies.find((s) => s.id === t.strategyId)?.name ?? null, entryReason: t.entryReason.slice(0, 200), exitReason: t.exitReason.slice(0, 200),
        emotionBefore: t.emotionBefore, emotionDuring: t.emotionDuring, mistakes: t.mistakes, lesson: t.lessons.slice(0, 200), followedPlan: t.followedPlan,
      }));
      const res = await fetch("/api/coach", { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ summary: summarize(trades), findings: r.findings.map(({ title, verdict, detail }) => ({ title, verdict, detail })), strategies: r.strategies, sessions: r.sessions, mistakes: r.mistakes, trades: digest }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Request failed");
      setAi(json);
    } catch (e) { setErr(e instanceof Error ? e.message : "Request failed"); }
    setBusy(false);
  }

  const headline: [string, string, string][] = [["1 · Biggest weakness", r.weakness, "border-loss/40!"], ["2 · Biggest strength", r.strength, "border-neon/40!"], ["3 · Improve", r.improve, ""], ["4 · Stop doing", r.stopDoing, ""], ["5 · Continue doing", r.keepDoing, ""]];
  const table = (title: string, rows: typeof r.strategies) => (
    <Panel title={title}>
      {!rows.length ? <Empty>No data</Empty> : <div className="overflow-x-auto"><table className="grid-table"><thead><tr><th>Name</th><th>Trades</th><th>Win</th><th>Avg R</th><th>Net</th></tr></thead><tbody className="num">
        {rows.map((s) => <tr key={s.name}><td className="font-sans text-white">{s.name}</td><td>{s.total}</td><td>{pct(s.winRate, 0)}</td><td>{num(s.avgR)}</td><td className={tone(s.net)}>{signed(s.net)}</td></tr>)}
      </tbody></table></div>}
    </Panel>
  );

  return (
    <div className="space-y-4">
      <PageTitle sub={`Computed from ${r.sample} closed trades · confidence: ${r.confidence}`} action={<label className="text-xs text-mute">Since <input type="date" className="input w-auto!" value={from} onChange={(e) => setFrom(e.target.value)} /></label>}>AI Trading Coach</PageTitle>
      {!r.sample ? <Panel><Empty>Record some closed trades and the coach will analyze them.</Empty></Panel> : <>
        {r.confidence === "low" && <p className="rounded-lg border border-warn/40 bg-warn/10 p-3 text-sm text-warn">Fewer than 20 trades: treat these as early signals, not conclusions.</p>}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {headline.map(([k, v, c]) => <Panel key={k} title={k} className={c}><p className="text-sm text-white">{v}</p></Panel>)}
          <Panel title="6 · Next session" className="border-volt/50!"><ol className="list-decimal space-y-1 pl-4 text-sm text-white">{r.nextSession.map((x) => <li key={x}>{x}</li>)}</ol></Panel>
        </div>
        <Panel title="Behavior checks">
          <ul className="space-y-2">{r.findings.map((f) => (
            <li key={f.id} className="flex flex-wrap items-baseline gap-x-3 border-b border-white/5 pb-2 text-sm">
              <span className={`w-24 shrink-0 text-xs font-bold uppercase ${f.verdict === "problem" ? "text-loss" : f.verdict === "ok" ? "text-neon" : "text-mute"}`}>{f.verdict === "problem" ? "✕ problem" : f.verdict === "ok" ? "✓ ok" : "? no data"}</span>
              <span className="font-semibold text-white sm:w-52">{f.title}</span><span className="min-w-0 flex-1 basis-full break-words text-mute sm:basis-0">{f.detail}</span>
            </li>
          ))}</ul>
        </Panel>
        <div className="grid gap-4 xl:grid-cols-2">{table("Strategies, best to worst", r.strategies)}{table("Sessions (New York time)", r.sessions)}</div>
        <Panel title="Mistakes by cost">{!r.mistakes.length ? <Empty>No mistakes tagged.</Empty> : <div className="overflow-x-auto"><table className="grid-table"><thead><tr><th>Mistake</th><th>Times</th><th>Net on those trades</th></tr></thead><tbody>{r.mistakes.map((m) => <tr key={m.name}><td>{m.name}</td><td className="num">{m.count}</td><td className={`num ${tone(m.net)}`}>{money(m.net)}</td></tr>)}</tbody></table></div>}</Panel>
        <Panel title="Written review by Claude (optional)" action={<button className="btn" onClick={askAi} disabled={busy}>{busy ? "Reading your journal…" : "Generate review"}</button>}>
          <p className="text-xs text-mute">Sends your statistics and up to 150 recent trade notes to the Anthropic API from the server. Screenshots are never sent. Requires ANTHROPIC_API_KEY.</p>
          {err && <p role="alert" className="mt-2 text-sm text-warn">{err}</p>}
          {ai && <div className="mt-3 space-y-2 text-sm">
            {([["Biggest weakness", ai.review.biggestWeakness], ["Biggest strength", ai.review.biggestStrength], ["Improve", ai.review.improve], ["Stop", ai.review.stopDoing], ["Continue", ai.review.continueDoing]] as const).map(([k, v]) => <p key={k}><b className="text-white">{k}:</b> {v}</p>)}
            <b className="text-white">Next session</b><ol className="list-decimal pl-5">{ai.review.nextSession.map((x, i) => <li key={i}>{x}</li>)}</ol>
            {!!ai.review.patterns.length && <><b className="text-white">Patterns in your notes</b><ul className="list-disc pl-5">{ai.review.patterns.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
            <p className="text-xs text-mute">AI-generated by {ai.model}. Check it against your own records.</p>
          </div>}
        </Panel>
      </>}
    </div>
  );
}
