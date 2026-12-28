"use client";
import { useState } from "react";
import { useStore } from "@/lib/data/store";
import { NEGATIVE_METRICS, PSYCH_METRICS, type PsychEntry, type PsychMetric } from "@/lib/types";
import { dayKey } from "@/lib/time";
import { Field } from "@/components/ui";

export const METRIC_LABEL: Record<PsychMetric, string> = { confidence: "Confidence", patience: "Patience", discipline: "Discipline", fear: "Fear", greed: "Greed", frustration: "Frustration", focus: "Focus", emotionalControl: "Emotional control" };
/** Warns when the pre-session ratings suggest sitting out or cutting size. */
export function readiness(r: Record<PsychMetric, number>) {
  const bad = PSYCH_METRICS.filter((m) => (NEGATIVE_METRICS.includes(m) ? r[m] >= 7 : r[m] <= 4));
  return bad.length ? `${bad.map((m) => METRIC_LABEL[m].toLowerCase()).join(", ")} ${bad.length > 1 ? "are" : "is"} a concern today. Consider smaller size or not trading.` : null;
}

export function CheckIn({ phase, onDone }: { phase: "pre" | "post"; onDone?: () => void }) {
  const { data, put, mode } = useStore();
  const date = dayKey(new Date());
  const prior = data.psych.find((p) => p.date === date && p.phase === phase);
  const [ratings, setRatings] = useState(prior?.ratings ?? (Object.fromEntries(PSYCH_METRICS.map((m) => [m, 5])) as Record<PsychMetric, number>));
  const [followed, setFollowed] = useState<PsychEntry["followedPlan"]>(prior?.followedPlan ?? null);
  const [notes, setNotes] = useState(prior?.notes ?? "");
  const [saved, setSaved] = useState(false);
  const warn = phase === "pre" ? readiness(ratings) : null;
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      await put("psych", { id: prior?.id ?? crypto.randomUUID(), date, phase, ratings, followedPlan: phase === "post" ? followed : null, notes, isDemo: mode === "demo" });
      setSaved(true); onDone?.();
    }}>
      <p className="text-sm text-white">{phase === "pre" ? "Before you trade: how do you feel?" : "Session over: did you follow your plan?"}</p>
      {phase === "post" && (
        <div className="flex gap-2" role="radiogroup" aria-label="Followed plan">
          {(["yes", "partly", "no"] as const).map((v) => <button type="button" role="radio" aria-checked={followed === v} key={v} className={`btn capitalize ${followed === v ? "btn-go" : "btn-ghost"}`} onClick={() => setFollowed(v)}>{v}</button>)}
        </div>
      )}
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {PSYCH_METRICS.map((m) => <Field key={m} label={`${METRIC_LABEL[m]}: ${ratings[m]}/10`}><input type="range" min={1} max={10} value={ratings[m]} onChange={(e) => { setSaved(false); setRatings({ ...ratings, [m]: Number(e.target.value) }); }} /></Field>)}
      </div>
      <Field label="Notes"><textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      {warn && <p className="text-sm text-warn">⚠ {warn}</p>}
      <div className="flex items-center gap-3"><button className="btn btn-go" disabled={phase === "post" && !followed}>Save check-in</button>{saved && <span role="status" className="text-sm text-neon">Saved</span>}</div>
    </form>
  );
}
