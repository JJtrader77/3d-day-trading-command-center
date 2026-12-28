import type { PsychEntry, RiskRules, Trade } from "../types";
import { dayKey } from "../time";
import { violations } from "./risk";

export interface DisciplineScore { score: number | null; parts: { label: string; score: number; max: number; detail: string }[] }

/**
 * 0–100, built only from what was recorded that day. Components with no data are left out
 * and the rest are rescaled, so missing check-ins neither help nor hurt.
 */
export function disciplineScore(day: string, trades: Trade[], psych: PsychEntry[], rules: RiskRules): DisciplineScore {
  const todays = trades.filter((t) => dayKey(t.entryTime) === day);
  const entries = psych.filter((p) => p.date === day);
  const post = entries.filter((p) => p.phase === "post").at(-1);
  const parts: DisciplineScore["parts"] = [];

  const planAnswers = todays.map((t) => t.followedPlan).filter((v): v is boolean => v != null);
  const planScores: number[] = [];
  if (planAnswers.length) planScores.push(planAnswers.filter(Boolean).length / planAnswers.length);
  if (post?.followedPlan) planScores.push({ yes: 1, partly: 0.5, no: 0 }[post.followedPlan]);
  if (planScores.length) {
    const v = planScores.reduce((a, b) => a + b, 0) / planScores.length;
    parts.push({ label: "Followed plan", score: v * 40, max: 40, detail: `${Math.round(v * 100)}% adherence` });
  }
  if (todays.length) {
    const bad = new Set(violations(trades, rules).filter((v) => v.day === day).map((v) => v.tradeId));
    const clean = todays.filter((t) => !bad.has(t.id) && t.mistakes.length === 0).length / todays.length;
    parts.push({ label: "Rules and mistakes", score: clean * 30, max: 30, detail: `${Math.round(clean * 100)}% of trades clean` });
  }
  if (entries.length) {
    const vals = entries.flatMap((e) => [e.ratings.discipline, e.ratings.patience, e.ratings.focus, e.ratings.emotionalControl]);
    const v = (vals.reduce((a, b) => a + b, 0) / vals.length - 1) / 9;
    parts.push({ label: "Self-ratings", score: v * 20, max: 20, detail: "discipline, patience, focus, control" });
  }
  if (todays.length) {
    const full = todays.filter((t) => t.entryReason.trim() && (t.exitTime == null || t.exitReason.trim()) && t.emotionBefore && t.stopLoss != null).length / todays.length;
    parts.push({ label: "Journal completeness", score: full * 10, max: 10, detail: "reasons, emotion, stop recorded" });
  }
  const max = parts.reduce((a, p) => a + p.max, 0);
  return { score: max ? Math.round((parts.reduce((a, p) => a + p.score, 0) / max) * 100) : null, parts };
}
