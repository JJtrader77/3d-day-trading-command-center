"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "@/lib/data/store";
import { supabase } from "@/lib/data/supabase";
import { SECTIONS } from "./sections";
import { AuthForm } from "./AuthForm";

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { mode, ready, error, setDemo, user, data, reload } = useStore();
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => setOpen(false), [path]);

  // Poll for new webhook alerts while signed in.
  useEffect(() => {
    if (mode !== "cloud") { seen.current = null; return; }
    const t = setInterval(() => { if (!document.hidden) reload(); }, 20_000);
    return () => clearInterval(t);
  }, [mode, reload]);
  useEffect(() => {
    if (mode !== "cloud" || !ready) return;
    const fresh = seen.current ? data.alerts.filter((a) => !seen.current!.has(a.id)) : [];
    seen.current = new Set(data.alerts.map((a) => a.id));
    if (fresh.length) {
      const a = fresh[0], msg = `${a.action.toUpperCase()} ${a.symbol}${a.price ? ` @ ${a.price}` : ""} · ${a.strategy || "TradingView"}`;
      setToast(msg);
      if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("TradingView alert", { body: msg });
    }
  }, [data.alerts, mode, ready]);

  const nav = (
    <nav aria-label="Sections" className="space-y-1">
      {SECTIONS.map((s) => {
        const on = path === s.href;
        return <Link key={s.href} href={s.href} aria-current={on ? "page" : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${on ? "bg-volt/15 text-white shadow-[inset_2px_0_0_var(--color-neon)]" : "text-mute hover:bg-white/5 hover:text-white"}`}><span aria-hidden className="w-4 text-center text-neon">{s.icon}</span>{s.label}</Link>;
      })}
    </nav>
  );

  return (
    <div className="mx-auto flex max-w-[1700px] gap-4 p-3 sm:p-4">
      <aside className="glass sticky top-4 hidden h-[calc(100vh-2rem)] w-56 shrink-0 flex-col overflow-y-auto p-3 lg:flex">
        <Brand />
        {nav}
      </aside>
      <div className="min-w-0 flex-1">
        <div className="mb-3 flex items-center justify-between gap-2 lg:justify-end">
          <button className="btn btn-ghost lg:hidden" aria-expanded={open} onClick={() => setOpen((o) => !o)}>☰ Menu</button>
          <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
            <span className={`rounded-full border px-3 py-1 font-semibold ${mode === "demo" ? "border-warn/60 text-warn" : mode === "cloud" ? "border-neon/50 text-neon" : "border-volt/50 text-volt"}`}>
              {mode === "demo" ? "DEMO MODE · sample data" : mode === "cloud" ? "Cloud account" : mode === "local" ? "Local · this browser only" : "Signed out"}
            </span>
            <button className="btn btn-ghost" onClick={() => setDemo(mode !== "demo")}>{mode === "demo" ? "Exit demo" : "Open demo"}</button>
            {user && mode === "cloud" && <button className="btn btn-ghost" onClick={() => supabase!.auth.signOut()}>Sign out</button>}
          </div>
        </div>
        <AnimatePresence>{open && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="glass mb-3 overflow-hidden lg:hidden"><div className="p-3">{nav}</div></motion.div>}</AnimatePresence>
        {error && <div role="alert" className="mb-3 rounded-lg border border-loss/50 bg-loss/10 p-3 text-sm text-loss">{error}</div>}
        <main>{!ready ? <div className="glass animate-pulse p-10 text-center text-mute">Loading command center…</div> : mode === "signed-out" ? <AuthForm /> : children}</main>
        <footer className="py-6 text-center text-xs text-mute">Journal and analytics only. No brokerage connection; this app cannot place orders. Not financial advice.</footer>
      </div>
      {toast && <button onClick={() => setToast(null)} className="glass fixed bottom-4 right-4 z-40 border-neon/50! p-4 text-left text-sm text-white">🔔 {toast}<span className="ml-3 text-mute">dismiss</span></button>}
    </div>
  );
}
const Brand = () => <div className="mb-4 px-2"><div className="text-sm font-black tracking-[0.2em] text-white">COMMAND<span className="text-neon"> CENTER</span></div><div className="text-[10px] uppercase tracking-[0.3em] text-mute">Day trading HQ</div></div>;
