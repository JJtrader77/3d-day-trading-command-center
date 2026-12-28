import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { parseAlert } from "@/lib/server/webhook";
import { rateLimit, supabaseEnv } from "@/lib/server/auth";

/** Receives TradingView alerts. Logs them only; nothing here can place an order. */
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  if (!rateLimit(`wh:${ip}`, 120, 60_000)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  if (Number(req.headers.get("content-length") ?? 0) > 8192) return NextResponse.json({ error: "too_large" }, { status: 413 });
  const a = parseAlert(await req.text());
  if (!a) return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  const env = supabaseEnv();
  if (!env) return NextResponse.json({ error: "database_not_configured" }, { status: 503 });
  const { data, error } = await createClient(env.url, env.key).rpc("ingest_alert", {
    p_token: a.token, p_symbol: a.symbol, p_action: a.action, p_price: a.price ?? null,
    p_strategy: a.strategy, p_timeframe: a.timeframe, p_message: a.message,
  });
  if (error) return NextResponse.json({ error: "database_error" }, { status: 502 });
  const status = data === "ok" ? 200 : data === "unauthorized" ? 401 : 429;
  return NextResponse.json({ status: data }, { status });
}
