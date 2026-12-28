import type { Dataset, Trade } from "../types";
import { SESSIONS, sessionOf, dayKey } from "../time";
import { closedSorted, groupStats, netPnl, plannedRR, riskAmount, rMultiple, summarize } from "./stats";
import { violations } from "./risk";

const usd = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(n).toFixed(0)}`;
const sum = (ts: Trade[]) => ts.reduce((a, t) => a + netPnl(t), 0);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const minutes = (t: Trade) => (t.exitTime ? (Date.parse(t.exitTime) - Date.parse(t.entryTime)) / 60000 : null);
export const REVENGE_WINDOW_MIN = 15;
const MIN_GROUP = 3;

export interface Finding {
  id: string; title: string; verdict: "problem" | "ok" | "unknown"; detail: string;
  cost: number; // dollars lost that this behaviour is associated with (>= 0)
  fix: string; stop: string;
}
export interface CoachReport {
  sample: number;
  confidence: "none" | "low" | "medium" | "high";
  mistakes: { name: string; count: number; net: number }[];
  strategies: ReturnType<typeof groupStats>;
  sessions: ReturnType<typeof groupStats>;
  findings: Finding[];
  weakness: string; strength: string; improve: string; stopDoing: string; keepDoing: string;
  nextSession: string[];
}

export function analyze(data: Pick<Dataset, "trades" | "strategies" | "settings">): CoachReport {
  const { trades, strategies, settings } = data;
  const closed = closedSorted(trades);
  const sname = (id: string | null) => strategies.find((s) => s.id === id)?.name ?? "Untagged";
  const byStrategy = groupStats(closed, (t) => sname(t.strategyId));
  const sessions = groupStats(closed, (t) => sessionOf(t.entryTime));
  const mistakeMap = new Map<string, Trade[]>();
  for (const t of closed) for (const m of t.mistakes) (mistakeMap.get(m) ?? mistakeMap.set(m, []).get(m)!).push(t);
  const mistakes = [...mistakeMap].map(([name, ts]) => ({ name, count: ts.length, net: sum(ts) })).sort((a, b) => a.net - b.net || b.count - a.count);
  const findings: Finding[] = [];
  const add = (f: Finding) => findings.push(f);

  // Overtrading
  {
    const limit = settings.goals.tradesPerDay;
    const days = new Map<string, Trade[]>();
    for (const t of closed) { const k = dayKey(t.entryTime); (days.get(k) ?? days.set(k, []).get(k)!).push(t); }
    if (limit == null) add({ id: "overtrading", title: "Overtrading", verdict: "unknown", cost: 0, detail: "Set “quality trades per day” in Goals to measure this.", fix: "", stop: "" });
    else {
      const extra = [...days.values()].flatMap((d) => [...d].sort((a, b) => a.entryTime.localeCompare(b.entryTime)).slice(limit));
      const over = [...days.values()].filter((d) => d.length > limit).length;
      add({ id: "overtrading", title: "Overtrading", verdict: over ? "problem" : "ok", cost: Math.max(0, -sum(extra)),
        detail: over ? `${over} of ${days.size} days exceeded ${limit} trades. The ${extra.length} extra trades netted ${usd(sum(extra))}.` : `No day exceeded your ${limit}-trade limit.`,
        fix: `Hard stop after trade #${limit}; close the platform.`, stop: `Stop taking more than ${limit} trades a day.` });
    }
  }
  // Revenge trading
  {
    const hits = closed.filter((t) => {
      const prior = closed.filter((p) => p.id !== t.id && p.exitTime && p.exitTime <= t.entryTime).at(-1);
      const quick = prior && netPnl(prior) < 0 && Date.parse(t.entryTime) - Date.parse(prior.exitTime!) <= REVENGE_WINDOW_MIN * 60000;
      const tagged = t.emotionBefore === "revenge" || t.mistakes.includes("Revenge trade");
      return tagged || (quick && (t.size > prior!.size || t.emotionBefore === "frustrated"));
    });
    add({ id: "revenge", title: "Revenge trading", verdict: hits.length ? "problem" : closed.length ? "ok" : "unknown", cost: Math.max(0, -sum(hits)),
      detail: hits.length ? `${hits.length} trades were tagged revenge, or opened within ${REVENGE_WINDOW_MIN} min of a loss with bigger size or frustration. Net ${usd(sum(hits))}.` : "No revenge pattern found.",
      fix: `After any losing trade, wait ${REVENGE_WINDOW_MIN} minutes and keep size the same or smaller.`, stop: "Stop re-entering right after a loss." });
  }
  // Early exits
  {
    const w = closed.filter((t) => netPnl(t) > 0 && plannedRR(t) != null && rMultiple(t) != null);
    const early = w.filter((t) => rMultiple(t)! < plannedRR(t)! * 0.6 || t.mistakes.includes("Exited winner early"));
    const left = early.reduce((a, t) => a + Math.max(0, plannedRR(t)! * riskAmount(t)! - netPnl(t)), 0);
    add({ id: "early-exit", title: "Exiting winners early", verdict: w.length < MIN_GROUP ? "unknown" : early.length / w.length >= 0.4 ? "problem" : "ok", cost: 0,
      detail: w.length < MIN_GROUP ? "Needs at least 3 winners with a stop and target recorded." : `${early.length} of ${w.length} winners closed under 60% of the planned target (${usd(left)} short of plan; the target may not have been reached).`,
      fix: "Set the target as a resting order and only move it by a written rule.", stop: "Stop closing winners on nerves before your plan says so." });
  }
  // Holding losers
  {
    const losers = closed.filter((t) => netPnl(t) < 0), winners = closed.filter((t) => netPnl(t) > 0);
    const lm = avg(losers.map(minutes).filter((x): x is number => x != null));
    const wm = avg(winners.map(minutes).filter((x): x is number => x != null));
    const blown = losers.filter((t) => { const r = rMultiple(t); return r != null && r < -1.15; });
    const excess = blown.reduce((a, t) => a + (-netPnl(t) - riskAmount(t)!), 0);
    const slow = lm != null && wm != null && losers.length >= MIN_GROUP && winners.length >= MIN_GROUP && lm > wm * 1.5;
    add({ id: "hold-losers", title: "Holding losers too long", verdict: losers.length < MIN_GROUP ? "unknown" : slow || blown.length ? "problem" : "ok", cost: excess,
      detail: losers.length < MIN_GROUP ? "Needs at least 3 losing trades." : `Losers held ${lm?.toFixed(0) ?? "?"} min on average vs ${wm?.toFixed(0) ?? "?"} min for winners. ${blown.length} lost more than planned risk (${usd(excess)} beyond the stop).`,
      fix: "Enter the stop as a live order at entry and never widen it.", stop: "Stop letting losses run past your stop." });
  }
  // Risk rules
  {
    const v = violations(closed, settings.risk);
    const ids = new Set(v.map((x) => x.tradeId));
    add({ id: "risk-rules", title: "Breaking risk rules", verdict: v.length ? "problem" : closed.length ? "ok" : "unknown", cost: Math.max(0, -sum(closed.filter((t) => ids.has(t.id)))),
      detail: v.length ? `${ids.size} trades broke a rule: ${v.filter((x) => x.rule === "per-trade").length} oversized, ${v.filter((x) => x.rule === "daily").length} after the daily limit, ${v.filter((x) => x.rule === "no-stop").length} without a stop.`
        : settings.risk.maxRiskPerTrade == null && settings.risk.maxDailyLoss == null ? "Every trade had a stop. Set risk limits to check more." : "No rule violations.",
      fix: "Run each order through the Risk Center before placing it.", stop: "Stop placing trades that break your own limits." });
  }

  const problems = findings.filter((f) => f.verdict === "problem").sort((a, b) => b.cost - a.cost);
  const ranked = byStrategy.filter((s) => s.total >= MIN_GROUP && s.name !== "Untagged");
  const best = ranked.find((s) => s.net > 0);
  const worst = [...ranked].reverse().find((s) => s.net < 0);
  const bestSession = sessions.find((s) => s.total >= MIN_GROUP && s.net > 0);
  const worstSession = [...sessions].reverse().find((s) => s.total >= MIN_GROUP && s.net < 0);
  const planned = closed.filter((t) => t.followedPlan === true), unplanned = closed.filter((t) => t.followedPlan === false);
  const costly = mistakes.find((m) => m.net < 0);
  const s = summarize(closed);
  const empty = "Not enough journal data yet.";

  const weakness = !closed.length ? empty
    : costly && costly.net < -(problems[0]?.cost ?? 0) ? `“${costly.name}” — ${costly.count} trades, net ${usd(costly.net)}.`
    : problems[0] ? `${problems[0].title}: ${problems[0].detail}`
    : costly ? `“${costly.name}” — ${costly.count} trades, net ${usd(costly.net)}.`
    : worst ? `${worst.name} is losing: ${worst.total} trades, net ${usd(worst.net)}.` : "No clear weakness in this sample.";
  const strength = !closed.length ? empty
    : best ? `${best.name}: ${best.total} trades, ${best.winRate!.toFixed(0)}% win rate, ${usd(best.net)} net.`
    : planned.length >= MIN_GROUP && sum(planned) > 0 ? `Following your plan: ${planned.length} planned trades netted ${usd(sum(planned))}.`
    : bestSession ? `${bestSession.name} session: ${usd(bestSession.net)} net over ${bestSession.total} trades.` : "No proven edge yet in this sample.";
  const improve = !closed.length ? empty
    : s.avgWin != null && s.avgLoss != null && s.avgWin < -s.avgLoss ? `Average loss (${usd(s.avgLoss)}) is larger than average win (${usd(s.avgWin)}).`
    : worstSession ? `The ${worstSession.name} session: ${usd(worstSession.net)} over ${worstSession.total} trades.`
    : unplanned.length ? `Plan adherence: ${unplanned.length} off-plan trades netted ${usd(sum(unplanned))}.`
    : "Keep building the sample; record stop, target and emotion on every trade.";
  const stopDoing = !closed.length ? empty : problems[0]?.stop || (worst ? `Pause ${worst.name} until you have reviewed its losers.` : costly ? `Stop: ${costly.name}.` : "Nothing stands out to stop.");
  const keepDoing = !closed.length ? empty : best ? `Keep trading ${best.name} with the same rules.` : planned.length && sum(planned) > 0 ? "Keep trading only planned setups." : "Keep journaling every trade.";

  const nextSession: string[] = [];
  for (const p of problems) nextSession.push(p.fix);
  if (worst) nextSession.push(`Skip ${worst.name} (net ${usd(worst.net)}) until reviewed.`);
  if (worstSession) nextSession.push(`Stand aside or halve size in the ${worstSession.name} session.`);
  if (best) nextSession.push(`Prioritize ${best.name} setups.`);
  if (costly) nextSession.push(`Before each entry, check you are not repeating “${costly.name}”.`);
  nextSession.push("Write the entry reason before you click.", "Record stop and target on every trade.", "Do a post-session check-in.");

  return {
    sample: closed.length,
    confidence: !closed.length ? "none" : closed.length < 20 ? "low" : closed.length < 100 ? "medium" : "high",
    mistakes, strategies: byStrategy,
    sessions: sessions.sort((a, b) => SESSIONS.indexOf(a.name as never) - SESSIONS.indexOf(b.name as never)),
    findings, weakness, strength, improve, stopDoing, keepDoing,
    nextSession: [...new Set(nextSession)].slice(0, 3),
  };
}
