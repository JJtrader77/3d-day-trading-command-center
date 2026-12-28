const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const camel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const TIMES = new Set(["entryTime", "exitTime", "receivedAt"]);
export const toRow = (o: object) => Object.fromEntries(Object.entries(o).map(([k, v]) => [snake(k), v]));
export function fromRow<T>(row: Record<string, unknown>): T {
  return Object.fromEntries(Object.entries(row).filter(([k]) => k !== "user_id").map(([k, v]) => {
    const key = camel(k);
    return [key, TIMES.has(key) && typeof v === "string" ? new Date(v).toISOString() : v];
  })) as T;
}
