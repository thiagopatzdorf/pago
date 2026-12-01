import { headers } from "next/headers";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { apiTokens, users } from "@/db/schema";
import { requireOrg } from "@/lib/session";
import { TOOLS } from "@/lib/mcp";
import { revokeTokenAction } from "@/app/actions/tokens";
import { TokenForm } from "./token-form";

export const metadata = { title: "MCP e API" };

export default async function IntegracoesPage() {
  const ctx = await requireOrg();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const mcpUrl = `${proto}://${host}/api/mcp`;
  const tokens = await db
    .select({ id: apiTokens.id, name: apiTokens.name, prefix: apiTokens.prefix, createdAt: apiTokens.createdAt, lastUsedAt: apiTokens.lastUsedAt, owner: users.name, userId: apiTokens.userId })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.userId))
    .where(and(eq(apiTokens.orgId, ctx.orgId), isNull(apiTokens.revokedAt)))
    .orderBy(desc(apiTokens.createdAt));
  const fmt = (d: Date | null) => (d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) : "nunca");

  return (
    <div className="space-y-6">
      <div>
        <div className="eyebrow">Integrações</div>
        <h1 className="page-title mt-1">MCP e API</h1>
        <p className="page-sub">Conecte o Claude, o Cursor ou qualquer agente com MCP. Ele trabalha só dentro de <strong>{ctx.orgName}</strong>, com as suas permissões.</p>
      </div>

      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Endereço do servidor MCP</h2>
          <code className="rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-xs">{mcpUrl}</code>
        </div>
        <TokenForm mcpUrl={mcpUrl} />
      </section>

      <section className="card p-0">
        <h2 className="px-5 pt-5 font-semibold">Chaves ativas</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="grid-table">
            <thead><tr><th>Nome</th><th>Chave</th><th>Dono</th><th>Criada</th><th>Último uso</th><th /></tr></thead>
            <tbody>
              {tokens.map((t) => (
                <tr key={t.id}>
                  <td className="font-medium">{t.name}</td>
                  <td className="font-mono text-xs text-slate-500">{t.prefix}…</td>
                  <td>{t.owner ?? "—"}</td>
                  <td className="text-slate-500">{fmt(t.createdAt)}</td>
                  <td className="text-slate-500">{fmt(t.lastUsedAt)}</td>
                  <td className="text-right">
                    {(ctx.role !== "member" || t.userId === ctx.userId) && (
                      <form action={revokeTokenAction}><input type="hidden" name="id" value={t.id} /><button className="btn-danger btn-sm">Revogar</button></form>
                    )}
                  </td>
                </tr>
              ))}
              {tokens.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-400">Nenhuma chave ainda.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 className="font-semibold">O que o agente consegue fazer</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {TOOLS.map((t) => (
            <li key={t.name} className="rounded-lg border border-slate-100 p-3">
              <code className="text-xs font-semibold text-brand-700">{t.name}</code>
              <p className="mt-1 text-xs text-slate-600">{t.description}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
