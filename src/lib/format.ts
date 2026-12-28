export const money = (n: number | null | undefined, digits = 2) =>
  n == null || !Number.isFinite(n) ? "—" : `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
export const signed = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : `${n > 0 ? "+" : ""}${money(n)}`);
export const pct = (n: number | null | undefined, d = 1) => (n == null || !Number.isFinite(n) ? "—" : `${n.toFixed(d)}%`);
export const num = (n: number | null | undefined, d = 2) => (n == null ? "—" : n === Infinity ? "∞" : n.toFixed(d));
export const tone = (n: number | null | undefined) => (!n ? "text-silver" : n > 0 ? "text-neon" : "text-loss");
