import { NextResponse } from "next/server";
import { supabaseEnv } from "@/lib/server/auth";
export const dynamic = "force-dynamic";
/** Booleans only: never echo configuration values. */
export function GET() {
  return NextResponse.json({ supabase: !!supabaseEnv(), databento: !!process.env.DATABENTO_API_KEY, ai: !!process.env.ANTHROPIC_API_KEY });
}
