"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { DEFAULT_SETTINGS, type Dataset, type Settings } from "../types";
import { demoData } from "../demo";
import { LocalRepository } from "./local";
import { supabase, SupabaseRepository } from "./supabase";
import type { Collection, Repository } from "./repository";

export type Mode = "local" | "demo" | "cloud" | "signed-out";
const EMPTY: Dataset = { trades: [], strategies: [], psych: [], alerts: [], settings: DEFAULT_SETTINGS };

interface Store {
  data: Dataset; mode: Mode; ready: boolean; error: string | null; user: User | null; repo: Repository | null;
  put<C extends Collection>(c: C, r: Dataset[C][number]): Promise<void>;
  remove(c: Collection, id: string): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  setDemo(on: boolean): void;
  reload(): Promise<void>;
}
const Ctx = createContext<Store | null>(null);
export const useStore = () => { const s = useContext(Ctx); if (!s) throw new Error("StoreProvider missing"); return s; };

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [demo, setDemoState] = useState<boolean | null>(null);
  const [data, setData] = useState<Dataset>(EMPTY);
  const [loadedRepo, setLoadedRepo] = useState<Repository | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDemoState(localStorage.getItem("tcc-demo") === "1");
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); setAuthReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  const mode: Mode = demo ? "demo" : supabase ? (user ? "cloud" : "signed-out") : "local";
  const uid = user?.id;
  const repo = useMemo<Repository | null>(() => {
    if (demo === null || !authReady) return null;
    if (demo) return new LocalRepository("tcc-demo", () => demoData());
    if (supabase) return uid ? new SupabaseRepository(supabase, uid) : null;
    return new LocalRepository("tcc-local");
  }, [demo, authReady, uid]);

  const reload = useCallback(async () => {
    if (!repo) return;
    try { const d = await repo.load(); setData(d); setLoadedRepo(repo); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, [repo]);
  useEffect(() => { setData(EMPTY); reload(); }, [reload]);

  const value = useMemo<Store>(() => {
    const guard = async (fn: (r: Repository) => Promise<void>) => {
      if (!repo) throw new Error("Sign in or open demo mode first.");
      try { await fn(repo); setError(null); } catch (e) { setError(e instanceof Error ? e.message : String(e)); throw e; }
    };
    return {
      // Never show one mode's records under another while switching.
      data: loadedRepo === repo ? data : EMPTY,
      mode, user, repo, error,
      ready: demo !== null && authReady && (repo === null || loadedRepo === repo || error !== null),
      put: (c, r) => guard(async (repo) => {
        await repo.put(c, r);
        setData((d) => ({ ...d, [c]: [...d[c].filter((x) => x.id !== r.id), r] }));
      }),
      remove: (c, id) => guard(async (repo) => {
        await repo.remove(c, id);
        setData((d) => ({ ...d, [c]: d[c].filter((x) => x.id !== id) }));
      }),
      saveSettings: (s) => guard(async (repo) => { await repo.saveSettings(s); setData((d) => ({ ...d, settings: s })); }),
      setDemo: (on) => { localStorage.setItem("tcc-demo", on ? "1" : "0"); setDemoState(on); },
      reload,
    };
  }, [repo, data, loadedRepo, mode, user, error, demo, authReady, reload]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
