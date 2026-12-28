import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { demoData } from "@/lib/demo";
import { toRow, fromRow } from "@/lib/data/mapping";
import type { Trade } from "@/lib/types";

const A = "aaaaaaaa-0000-4000-8000-000000000001", B = "bbbbbbbb-0000-4000-8000-000000000002";
let db: PGlite;
// Minimal stand-ins for what Supabase provides.
const SHIM = `
  create role anon; create role authenticated;
  create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public bool, file_size_limit int, allowed_mime_types text[]);
  create table storage.objects (bucket_id text, name text);
  create function storage.foldername(n text) returns text[] language sql as $$ select string_to_array(n, '/') $$;
  grant usage on schema public, auth, storage to anon, authenticated;
`;
async function as<T>(role: "anon" | "authenticated", uid: string, fn: () => Promise<T>) {
  await db.exec(`set test.uid = '${uid}'; set role ${role};`);
  try { return await fn(); } finally { await db.exec("reset role; set test.uid = '';"); }
}
async function insert(table: string, row: Record<string, unknown>) {
  const keys = Object.keys(row);
  const vals = keys.map((k) => (row[k] && typeof row[k] === "object" ? JSON.stringify(row[k]) : row[k]));
  await db.query(`insert into ${table} (${keys.join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")})`, vals);
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SHIM);
  await db.exec(readFileSync("supabase/migrations/0001_init.sql", "utf8"));
  await db.query("insert into auth.users values ($1), ($2)", [A, B]);
});

describe("database", () => {
  const demo = demoData(new Date("2027-03-10T12:00:00Z"));
  it("stores the app's records exactly as the client maps them", async () => {
    await as("authenticated", A, async () => {
      for (const s of demo.strategies) await insert("strategies", toRow(s));
      for (const t of demo.trades) await insert("trades", toRow(t));
      for (const p of demo.psych) await insert("psych_entries", toRow(p));
      const { rows } = await db.query<Record<string, unknown>>("select * from trades where id = $1", [demo.trades[0].id]);
      const back = fromRow<Trade>({ ...rows[0], entry_time: (rows[0].entry_time as Date).toISOString(), exit_time: (rows[0].exit_time as Date).toISOString() });
      expect(back).toEqual(demo.trades[0]);
    });
  });
  it("isolates users with row level security", async () => {
    await as("authenticated", B, async () => {
      expect((await db.query("select * from trades")).rows).toHaveLength(0);
      expect((await db.query("delete from trades")).affectedRows).toBe(0);
      await expect(insert("trades", { ...toRow(demo.trades[0]), id: B, user_id: A, strategy_id: null })).rejects.toThrow(/row-level security/);
    });
    await expect(as("anon", "", () => db.query("select * from trades"))).rejects.toThrow(/permission denied/);
  });
  it("accepts webhook alerts only with the right token, with a rate limit", async () => {
    const token = "t".repeat(48);
    await as("authenticated", A, () => insert("webhook_tokens", { token_hash: createHash("sha256").update(token).digest("hex") }));
    const call = (t: string) => as("anon", "", async () => (await db.query<{ r: string }>("select ingest_alert($1,'MNQ','buy',21000,'s','5','') as r", [t])).rows[0].r);
    expect(await call("wrong")).toBe("unauthorized");
    for (let i = 0; i < 60; i++) expect(await call(token)).toBe("ok");
    expect(await call(token)).toBe("rate_limited");
    await as("authenticated", B, async () => expect((await db.query("select * from alerts")).rows).toHaveLength(0));
    await as("authenticated", A, async () => expect((await db.query("select * from alerts")).rows).toHaveLength(60));
  });
});
