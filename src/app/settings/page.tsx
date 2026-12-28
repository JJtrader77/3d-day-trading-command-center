"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/data/store";
import { backupSchema, makeBackup } from "@/lib/data/backup";
import { download } from "@/lib/download";
import { dayKey } from "@/lib/time";
import { Field, NumberInput, PageTitle, Panel } from "@/components/ui";

export default function SettingsPage() {
  const { data, saveSettings, put, mode } = useStore();
  const [start, setStart] = useState(data.settings.startingBalance);
  const [adj, setAdj] = useState<number | null>(data.settings.balanceAdjustment);
  const [msg, setMsg] = useState("");
  const [status, setStatus] = useState<{ supabase: boolean; databento: boolean; ai: boolean } | null>(null);
  useEffect(() => { fetch("/api/status").then((r) => r.json()).then(setStatus).catch(() => {}); }, []);
  const row = (name: string, on: boolean | undefined, env: string) => <li className="flex justify-between gap-3 border-b border-white/5 py-1.5"><span>{name} <span className="text-xs text-mute">({env})</span></span><span className={on ? "text-neon" : "text-mute"}>{on == null ? "…" : on ? "Configured" : "Not configured"}</span></li>;

  return (
    <div className="space-y-4">
      <PageTitle>Settings</PageTitle>
      <Panel title="Account">
        <form className="grid items-end gap-3 sm:grid-cols-3" onSubmit={async (e) => { e.preventDefault(); await saveSettings({ ...data.settings, startingBalance: start, balanceAdjustment: adj ?? 0 }); setMsg("Saved"); }}>
          <Field label="Starting account balance ($)"><NumberInput aria-label="Starting balance" value={start} onChange={setStart} /></Field>
          <Field label="Net deposits (+) / withdrawals (−)"><NumberInput value={adj} onChange={setAdj} /></Field>
          <button className="btn btn-go">Save</button>
        </form>
      </Panel>
      <Panel title="Connections (server environment variables)">
        <ul className="text-sm">{row("Supabase accounts, sync, webhooks", status?.supabase, "NEXT_PUBLIC_SUPABASE_*")}{row("CME futures data", status?.databento, "DATABENTO_API_KEY")}{row("Claude written reviews", status?.ai, "ANTHROPIC_API_KEY")}</ul>
        <p className="mt-2 text-xs text-mute">Keys are set on the server (.env.local or your host's settings), never typed into this page.</p>
      </Panel>
      <Panel title="Backup and restore">
        <p className="mb-2 text-sm text-mute">{mode === "local" ? "Your journal lives only in this browser. Clearing site data erases it, so export regularly." : "Export a copy of your journal."} Screenshots are not included.</p>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn" onClick={() => download(`trading-backup-${dayKey(new Date())}.json`, makeBackup(data), "application/json")}>Export JSON</button>
          <label className="btn btn-ghost">Import JSON<input type="file" accept="application/json" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = "";
            if (!f) return;
            setMsg("");
            try {
              const b = backupSchema.parse(JSON.parse(await f.text()));
              if (!confirm(`Import ${b.trades.length} trades, ${b.strategies.length} strategies and ${b.psych.length} check-ins? Records with the same ID are overwritten, and settings are replaced.`)) return;
              for (const x of b.strategies) await put("strategies", x);
              for (const x of b.trades) await put("trades", x);
              for (const x of b.psych) await put("psych", x);
              await saveSettings(b.settings);
              setMsg("Import complete");
            } catch { setMsg("Import failed: not a valid backup file."); }
          }} /></label>
          {msg && <span role="status" className="text-sm text-neon">{msg}</span>}
        </div>
      </Panel>
    </div>
  );
}
