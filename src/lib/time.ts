const pad = (n: number) => String(n).padStart(2, "0");
/** Calendar day in the viewer's local time zone. */
export const dayKey = (d: Date | string) => {
  const x = typeof d === "string" ? new Date(d) : d;
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
export const parseDay = (k: string) => new Date(`${k}T12:00:00`);
export const monthKey = (d: Date | string) => dayKey(d).slice(0, 7);
/** Monday of the week containing d. */
export const weekKey = (d: Date | string) => {
  const x = parseDay(dayKey(d));
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return dayKey(x);
};
export const toLocalInput = (iso: string | null) => (iso ? `${dayKey(iso)}T${pad(new Date(iso).getHours())}:${pad(new Date(iso).getMinutes())}` : "");

export const SESSIONS = ["Asia", "London", "NY open", "NY midday", "NY close"] as const;
export type Session = (typeof SESSIONS)[number];
const nyParts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** Trading session of an instant, by New York wall-clock time. */
export function sessionOf(iso: string): Session {
  const p = nyParts.formatToParts(new Date(iso));
  const m = Number(p.find((x) => x.type === "hour")!.value) * 60 + Number(p.find((x) => x.type === "minute")!.value);
  if (m >= 180 && m < 570) return "London";
  if (m >= 570 && m < 690) return "NY open";
  if (m >= 690 && m < 840) return "NY midday";
  if (m >= 840 && m < 1080) return "NY close";
  return "Asia";
}
