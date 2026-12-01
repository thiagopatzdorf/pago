"use client";

import { useActionState, useState } from "react";
import { createTokenAction, type TokenState } from "@/app/actions/tokens";

export function TokenForm({ mcpUrl }: { mcpUrl: string }) {
  const [state, action, pending] = useActionState<TokenState, FormData>(createTokenAction, null);
  const [copied, setCopied] = useState("");
  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(""), 1500);
  };
  const config = state?.token
    ? JSON.stringify({ mcpServers: { pago: { type: "http", url: mcpUrl, headers: { Authorization: `Bearer ${state.token}` } } } }, null, 2)
    : "";
  const claudeCode = state?.token ? `claude mcp add --transport http pago ${mcpUrl} --header "Authorization: Bearer ${state.token}"` : "";
  return (
    <div className="space-y-4">
      <form action={action} className="flex flex-wrap gap-2">
        <input name="name" placeholder="Nome da chave, ex.: Claude do Thiago" className="input min-w-64 flex-1" required />
        <button className="btn" disabled={pending}>{pending ? "Gerando…" : "Gerar chave"}</button>
      </form>
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state?.token && (
        <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-medium text-amber-900">Copie agora: esta chave não aparece de novo.</p>
          <div className="flex gap-2">
            <code className="flex-1 overflow-x-auto rounded-lg bg-white px-3 py-2 font-mono text-xs">{state.token}</code>
            <button type="button" onClick={() => copy(state.token!, "token")} className="btn-ghost btn-sm">{copied === "token" ? "Copiada" : "Copiar"}</button>
          </div>
          <div>
            <div className="label">Claude Desktop, Cursor e outros (JSON)</div>
            <div className="relative">
              <pre className="overflow-x-auto rounded-lg bg-ink-950 p-3 text-xs text-emerald-200">{config}</pre>
              <button type="button" onClick={() => copy(config, "json")} className="absolute right-2 top-2 rounded bg-white/10 px-2 py-1 text-[11px] text-white">{copied === "json" ? "Copiado" : "Copiar"}</button>
            </div>
          </div>
          <div>
            <div className="label">Claude Code (terminal)</div>
            <div className="relative">
              <pre className="overflow-x-auto rounded-lg bg-ink-950 p-3 pr-16 text-xs text-emerald-200">{claudeCode}</pre>
              <button type="button" onClick={() => copy(claudeCode, "cli")} className="absolute right-2 top-2 rounded bg-white/10 px-2 py-1 text-[11px] text-white">{copied === "cli" ? "Copiado" : "Copiar"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
