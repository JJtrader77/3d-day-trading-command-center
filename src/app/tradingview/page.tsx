"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/data/store";
import { SupabaseRepository } from "@/lib/data/supabase";
import { Empty, PageTitle, Panel } from "@/components/ui";

export default function TradingViewPage() {
  const { data, mode, repo, put, remove } = useStore();
  const [token, setToken] = useState("");
  const [pine, setPine] = useState("");
  const [origin, setOrigin] = useState("");
  const [msg, setMsg] = useState("");
  const [perm, setPerm] = useState("default");
  useEffect(() => {
    setOrigin(location.origin);
    if (typeof Notification !== "undefined") setPerm(Notification.permission);
    fetch("/pine/command_center_alerts.pine").then((r) => r.text()).then(setPine);
  }, []);
  const template = `{"token":"${token || "YOUR_TOKEN"}","symbol":"{{ticker}}","action":"buy","price":{{close}},"strategy":"my strategy","timeframe":"{{interval}}"}`;
  const copy = (s: string) => navigator.clipboard.writeText(s).then(() => setMsg("Copied"), () => setMsg("Copy failed; select the text manually."));
  const alerts = [...data.alerts].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));

  return (
    <div className="space-y-4">
      <PageTitle sub="Alerts are logged and shown to you. Nothing here can place a trade." action={<Link className="btn" href="/markets">Open charts</Link>}>TradingView Integration</PageTitle>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Secure webhook">
          <p className="text-xs text-mute">Webhook URL</p>
          <pre className="num overflow-x-auto rounded bg-black/50 p-2 text-sm text-white">{origin}/api/webhooks/tradingview</pre>
          {mode === "cloud" ? (
            <div className="mt-2">
              <button className="btn btn-go" onClick={async () => {
                if (!confirm("Create a new token? Any alert using the old token will stop working.")) return;
                const t = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
                try { await (repo as SupabaseRepository).setWebhookToken(t); setToken(t); } catch (e) { setMsg(e instanceof Error ? e.message : "Failed"); }
              }}>Generate new token</button>
              {token && <p className="mt-2 break-all text-sm text-warn">Copy it now; only its hash is stored: <span className="num text-white">{token}</span></p>}
            </div>
          ) : <p className="mt-2 rounded-lg border border-warn/40 bg-warn/10 p-2 text-sm text-warn">Receiving real webhooks needs a deployed app with Supabase sign-in. In {mode} mode you can only log test alerts.</p>}
          <p className="mt-3 text-xs text-mute">Alert message (TradingView → Alert → Message; set the webhook URL under Notifications). Webhooks require a paid TradingView plan with 2-step verification.</p>
          <pre className="num mt-1 overflow-x-auto rounded bg-black/50 p-2 text-xs">{template}</pre>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button className="btn" onClick={() => copy(template)}>Copy message</button>
            <button className="btn btn-ghost" onClick={() => put("alerts", { id: crypto.randomUUID(), receivedAt: new Date().toISOString(), symbol: "MNQ", action: "buy", price: null, strategy: "Test", timeframe: "5", message: "Test alert created in the app", source: "test" })}>Log test alert</button>
            <button className="btn btn-ghost" disabled={perm !== "default" || typeof Notification === "undefined"} onClick={async () => setPerm(await Notification.requestPermission())}>{perm === "granted" ? "Browser notifications on" : perm === "denied" ? "Notifications blocked" : "Enable notifications"}</button>
            {msg && <span role="status" className="text-sm text-neon">{msg}</span>}
          </div>
        </Panel>
        <Panel title="Pine Script strategy (sample)" action={<button className="btn" onClick={() => copy(pine)}>Copy script</button>}>
          <pre className="num max-h-80 overflow-auto rounded bg-black/50 p-2 text-xs">{pine}</pre>
        </Panel>
      </div>
      <Panel title="Signal and alert history">
        {!alerts.length ? <Empty>No alerts yet.</Empty> : (
          <div className="max-h-[480px] overflow-auto"><table className="grid-table"><thead><tr><th>Received</th><th>Signal</th><th>Symbol</th><th>Price</th><th>Strategy</th><th>TF</th><th>Message</th><th>Source</th><th /></tr></thead><tbody>
            {alerts.map((a) => <tr key={a.id}><td className="num">{new Date(a.receivedAt).toLocaleString()}</td><td className={a.action === "buy" ? "font-bold text-neon" : a.action === "sell" ? "font-bold text-loss" : ""}>{a.action.toUpperCase()}</td><td>{a.symbol}</td><td className="num">{a.price ?? "—"}</td><td>{a.strategy}</td><td>{a.timeframe}</td><td className="max-w-64 truncate">{a.message}</td><td className={a.source === "test" ? "text-warn" : "text-mute"}>{a.source}</td><td><button className="text-loss" aria-label="Delete alert" onClick={() => remove("alerts", a.id)}>✕</button></td></tr>)}
          </tbody></table></div>
        )}
      </Panel>
    </div>
  );
}
