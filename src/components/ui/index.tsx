"use client";
import { motion } from "framer-motion";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useStore } from "@/lib/data/store";

export function Panel({ title, action, children, className = "" }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className={`glass p-4 sm:p-5 min-w-0 ${className}`}>
      {(title || action) && <header className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-mute">{title}</h2>{action}</header>}
      {children}
    </motion.section>
  );
}
export function PageTitle({ children, sub, action }: { children: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold text-white">{children}</h1>{sub && <p className="mt-1 text-sm text-mute">{sub}</p>}</div>{action}</div>;
}
export function Stat({ label, value, className = "text-white", hint }: { label: string; value: ReactNode; className?: string; hint?: ReactNode }) {
  return <div className="glass p-3 sm:p-4 min-w-0"><div className="text-[11px] uppercase tracking-wider text-mute">{label}</div><div className={`num mt-1 truncate text-lg sm:text-xl font-semibold ${className}`}>{value}</div>{hint && <div className="mt-0.5 text-xs text-mute">{hint}</div>}</div>;
}
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return <label className="block text-xs text-mute"><span className="mb-1 block">{label}</span>{children}{hint && <span className="mt-1 block">{hint}</span>}</label>;
}
/** Numeric input that yields number | null and tolerates partial typing. */
export function NumberInput({ value, onChange, placeholder, ...rest }: { value: number | null; onChange: (v: number | null) => void; placeholder?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [text, setText] = useState(value == null ? "" : String(value));
  useEffect(() => { setText((t) => (parse(t) === value ? t : value == null ? "" : String(value))); }, [value]);
  return <input {...rest} className="input num" inputMode="decimal" placeholder={placeholder} value={text} onChange={(e) => { setText(e.target.value); onChange(parse(e.target.value)); }} />;
}
const parse = (s: string) => { const t = s.replace(/[,$\s]/g, ""); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : null; };

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = ""; prev?.focus(); };
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-2 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="glass w-full max-w-3xl bg-[#070b0f]! p-4 sm:p-6 outline-none">
        <div className="mb-4 flex items-center justify-between gap-3"><h2 id={id} className="text-lg font-bold text-white">{title}</h2><button className="btn btn-ghost" onClick={onClose}>Close</button></div>
        {children}
      </motion.div>
    </div>, document.body);
}
export function Bar({ percent, color = "bg-neon", label }: { percent: number; color?: string; label?: string }) {
  return <div role="progressbar" aria-label={label} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-white/8"><motion.div className={`h-full rounded-full ${color}`} initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, percent))}%` }} transition={{ duration: 0.7 }} /></div>;
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="py-6 text-center text-sm text-mute">{children}</p>;
export const Warn = ({ items }: { items: string[] }) => items.length ? <ul role="alert" className="space-y-1 rounded-lg border border-warn/40 bg-warn/10 p-3 text-sm text-warn">{items.map((w) => <li key={w}>⚠ {w}</li>)}</ul> : null;

export function Screenshots({ refs, onChange }: { refs: string[]; onChange?: (refs: string[]) => void }) {
  const { repo } = useStore();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all(refs.map(async (r) => [r, await repo?.imageUrl(r)] as const)).then((p) => live && setUrls(Object.fromEntries(p.filter(([, u]) => u) as [string, string][])));
    return () => { live = false; };
  }, [refs, repo]);
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {refs.map((r) => (
          <div key={r} className="relative">
            {urls[r] ? <a href={urls[r]} target="_blank" rel="noreferrer"><img src={urls[r]} alt="Trade or strategy screenshot" className="h-24 w-36 rounded-lg border border-white/15 object-cover" /></a> : <div className="h-24 w-36 rounded-lg border border-white/10 bg-white/5" />}
            {onChange && <button type="button" aria-label="Remove screenshot" className="absolute right-1 top-1 rounded bg-black/80 px-1.5 text-loss" onClick={() => onChange(refs.filter((x) => x !== r))}>✕</button>}
          </div>
        ))}
      </div>
      {onChange && <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple disabled={busy} className="mt-2 block text-xs text-mute file:btn file:mr-2"
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])]; e.target.value = ""; setErr(""); setBusy(true);
          const added: string[] = [];
          try { for (const f of files) added.push(await repo!.saveImage(f)); }
          catch (x) { setErr(x instanceof Error ? x.message : "Upload failed"); }
          if (added.length) onChange([...refs, ...added]);
          setBusy(false);
        }} />}
      {err && <p className="mt-1 text-xs text-loss">{err}</p>}
    </div>
  );
}
