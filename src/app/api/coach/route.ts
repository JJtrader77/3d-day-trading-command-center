import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { authorize, rateLimit } from "@/lib/server/auth";
import { coachInput, coachOutput, SYSTEM } from "@/lib/server/ai-schema";

export const maxDuration = 300;

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: "AI review is off. Set ANTHROPIC_API_KEY on the server to enable it." }, { status: 503 });
  const auth = await authorize(req);
  if (!auth.ok) return NextResponse.json({ error: auth.reason }, { status: 401 });
  if (!rateLimit(`ai:${auth.id}`, 10, 3600_000)) return NextResponse.json({ error: "Limit of 10 AI reviews per hour reached." }, { status: 429 });
  const raw = await req.text();
  if (raw.length > 200_000) return NextResponse.json({ error: "Journal excerpt is too large." }, { status: 413 });
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const input = coachInput.safeParse(json);
  if (!input.success) return NextResponse.json({ error: "Invalid journal data." }, { status: 400 });

  try {
    const client = new Anthropic();
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-6",
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "high", format: zodOutputFormat(coachOutput) },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content: `<journal>\n${JSON.stringify(input.data)}\n</journal>` }],
    });
    if (response.stop_reason !== "end_turn" || !response.parsed_output) return NextResponse.json({ error: `The model did not return a review (${response.stop_reason}). Try again.` }, { status: 502 });
    return NextResponse.json({ review: response.parsed_output, model: response.model });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: "The Anthropic API key was rejected." }, { status: 502 });
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "The AI service is rate limited. Try again shortly." }, { status: 429 });
    if (e instanceof Anthropic.APIError) return NextResponse.json({ error: `AI service error (${e.status ?? "network"}).` }, { status: 502 });
    return NextResponse.json({ error: "Could not read the AI response. Try again." }, { status: 502 });
  }
}
