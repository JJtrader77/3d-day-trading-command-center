"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_SETTINGS, type Dataset, type Settings } from "../types";
import { assertImage, type Collection, type Repository } from "./repository";
import { fromRow, toRow } from "./mapping";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
/** The anon key is designed to be public; row level security is what protects the data. */
export const supabase: SupabaseClient | null = url && anon ? createClient(url, anon) : null;

const TABLE: Record<Collection, string> = { trades: "trades", strategies: "strategies", psych: "psych_entries", alerts: "alerts" };
const ok = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };

export class SupabaseRepository implements Repository {
  constructor(private db: SupabaseClient, private userId: string) {}
  private async all<T>(table: string, order: string) {
    const out: T[] = [];
    // PostgREST caps each response, so page until a short page.
    for (let from = 0; ; from += 1000) {
      const rows = ok(await this.db.from(table).select("*").order(order).range(from, from + 999)) as Record<string, unknown>[];
      out.push(...rows.map((r) => fromRow<T>(r)));
      if (rows.length < 1000) return out;
    }
  }
  async load(): Promise<Dataset> {
    const [trades, strategies, psych, alerts, s] = await Promise.all([
      this.all<Dataset["trades"][number]>("trades", "entry_time"),
      this.all<Dataset["strategies"][number]>("strategies", "name"),
      this.all<Dataset["psych"][number]>("psych_entries", "date"),
      this.all<Dataset["alerts"][number]>("alerts", "received_at"),
      this.db.from("settings").select("data").maybeSingle(),
    ]);
    const data = (ok(s) as { data: Partial<Settings> } | null)?.data;
    return { trades, strategies, psych, alerts, settings: { ...DEFAULT_SETTINGS, ...data, goals: { ...DEFAULT_SETTINGS.goals, ...data?.goals }, risk: { ...DEFAULT_SETTINGS.risk, ...data?.risk } } };
  }
  async put<C extends Collection>(c: C, record: Dataset[C][number]) { ok(await this.db.from(TABLE[c]).upsert(toRow(record))); }
  async remove(c: Collection, id: string) { ok(await this.db.from(TABLE[c]).delete().eq("id", id)); }
  async saveSettings(s: Settings) { ok(await this.db.from("settings").upsert({ user_id: this.userId, data: s })); }
  async saveImage(file: Blob) {
    assertImage(file);
    const path = `${this.userId}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
    ok(await this.db.storage.from("screenshots").upload(path, file, { contentType: file.type }));
    return path;
  }
  async imageUrl(ref: string) {
    const { data } = await this.db.storage.from("screenshots").createSignedUrl(ref, 3600);
    return data?.signedUrl ?? null;
  }
  async removeImage(ref: string) { await this.db.storage.from("screenshots").remove([ref]); }
  async setWebhookToken(token: string) {
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    ok(await this.db.from("webhook_tokens").upsert({ user_id: this.userId, token_hash: hash, created_at: new Date().toISOString() }));
  }
}
