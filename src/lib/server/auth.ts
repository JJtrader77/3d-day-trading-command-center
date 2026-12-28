import { createClient } from "@supabase/supabase-js";

export const supabaseEnv = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? { url, key } : null;
};
/**
 * Guards routes that spend money (AI, paid market data). With Supabase configured the caller
 * must be a signed-in (and, if ALLOWED_EMAILS is set, listed) user. Without it, only local
 * development is allowed unless the owner opts in.
 */
export async function authorize(req: Request): Promise<{ ok: true; id: string } | { ok: false; reason: string }> {
  const env = supabaseEnv();
  if (!env) {
    return process.env.NODE_ENV !== "production" || process.env.ALLOW_UNAUTHENTICATED_API === "true"
      ? { ok: true, id: "local" }
      : { ok: false, reason: "Configure Supabase sign-in (or set ALLOW_UNAUTHENTICATED_API=true on a private machine) to use this." };
  }
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return { ok: false, reason: "Sign in to use this." };
  const { data } = await createClient(env.url, env.key).auth.getUser(token);
  if (!data.user) return { ok: false, reason: "Your session expired. Sign in again." };
  const allow = (process.env.ALLOWED_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (allow.length && !allow.includes((data.user.email ?? "").toLowerCase())) return { ok: false, reason: "This account is not on the allow list." };
  return { ok: true, id: data.user.id };
}

const hits = new Map<string, number[]>();
/** Per-instance limiter; a serverless deployment gets one per instance. */
export function rateLimit(key: string, max: number, windowMs: number, now = Date.now()) {
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) return false;
  list.push(now); hits.set(key, list);
  return true;
}
