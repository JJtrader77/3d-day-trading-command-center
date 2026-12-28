import { z } from "zod";
const num = z.union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/).transform(Number)]).refine(Number.isFinite);
export const alertSchema = z.object({
  token: z.string().min(32).max(200),
  symbol: z.string().min(1).max(32),
  action: z.string().transform((s) => s.toLowerCase()).pipe(z.enum(["buy", "sell", "info"])),
  price: num.nullish(),
  strategy: z.string().max(80).default(""),
  timeframe: z.union([z.string(), z.number()]).transform(String).default(""),
  message: z.string().max(500).default(""),
});
export function parseAlert(body: string) {
  if (body.length > 8192) return null;
  try { const r = alertSchema.safeParse(JSON.parse(body)); return r.success ? r.data : null; } catch { return null; }
}
