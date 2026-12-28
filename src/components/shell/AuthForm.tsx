"use client";
import { useState } from "react";
import { supabase } from "@/lib/data/supabase";
import { Field, Panel } from "@/components/ui";

export function AuthForm() {
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const run = async (kind: "in" | "up") => {
    setBusy(true); setMsg("");
    const { data, error } = kind === "in" ? await supabase!.auth.signInWithPassword({ email, password }) : await supabase!.auth.signUp({ email, password });
    setMsg(error ? error.message : kind === "up" && !data.session ? "Check your email to confirm the account." : "");
    setBusy(false);
  };
  return (
    <Panel title="Private sign in" className="mx-auto max-w-sm">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run("in"); }}>
        <Field label="Email"><input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input className="input" type="password" required minLength={8} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <div className="flex gap-2"><button className="btn btn-go" disabled={busy}>Sign in</button><button type="button" className="btn btn-ghost" disabled={busy || !email || password.length < 8} onClick={() => run("up")}>Create account</button></div>
        {msg && <p role="status" className="text-sm text-warn">{msg}</p>}
      </form>
    </Panel>
  );
}
