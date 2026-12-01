import Link from "next/link";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { companies } from "@/db/schema";
import { requireOrg } from "@/lib/session";
import { listPayables, type PayableFilter } from "@/lib/services/payables";
import { formatDate, formatMoney, todayIso } from "@/lib/format";
import { StatusBadge } from "@/components/status-badge";
import { cancelAction, markPaidAction, reopenAction, updatePayableAction } from "@/app/actions/payables";

const SITUACOES = [
  ["abertas", "Em aberto"],
  ["vencidas", "Vencidas"],
  ["semana", "Até 7 dias"],
  ["mes", "Até 30 dias"],
  ["pagas", "Pagas"],
  ["todas", "Todas"],
] as const;

type SP = Promise<Record<string, string | undefined>>;

export default async function ContasPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireOrg();
  const sp = await searchParams;
  const filter: PayableFilter = {
    companyId: sp.companyId || undefined,
    situacao: (SITUACOES.find(([k]) => k === sp.situacao)?.[0] ?? (sp.from ? "todas" : "abertas")) as PayableFilter["situacao"],
    q: sp.q || undefined,
    from: sp.from || undefined,
    to: sp.to || undefined,
  };
  const [rows, comps] = await Promise.all([
    listPayables(db, ctx.orgId, filter),
    db.select({ id: companies.id, name: companies.name }).from(companies).where(eq(companies.orgId, ctx.orgId)).orderBy(companies.name),
  ]);
  const total = rows.reduce((a, r) => a + Number(r.amount), 0);
  const today = todayIso();
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-xl font-semibold">Contas a pagar</h1>
        <div className="flex gap-2">
          <a href={`/api/export/contas?${qs}`} className="btn-ghost">Exportar CSV</a>
          <Link href="/contas/nova" className="btn">+ Nova conta</Link>
        </div>
      </div>

      <form className="card flex flex-wrap items-end gap-3" method="get">
        <div>
          <label className="label">Situação</label>
          <select name="situacao" defaultValue={filter.situacao} className="input">
            {SITUACOES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Empresa</label>
          <select name="companyId" defaultValue={filter.companyId ?? ""} className="input">
            <option value="">Todas</option>
            {comps.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Vencimento de</label>
          <input type="date" name="from" defaultValue={filter.from} className="input" />
        </div>
        <div>
          <label className="label">até</label>
          <input type="date" name="to" defaultValue={filter.to} className="input" />
        </div>
        <div className="flex-1">
          <label className="label">Busca</label>
          <input name="q" defaultValue={filter.q} placeholder="Fornecedor, nota, item…" className="input w-full" />
        </div>
        <button className="btn">Filtrar</button>
      </form>

      <div className="card overflow-x-auto p-0">
        <table className="grid-table">
          <thead>
            <tr>
              <th>Empresa</th><th>Fornecedor</th><th>Item</th><th>Nota</th><th>Emissão</th>
              <th className="text-right">Valor</th><th>Vencimento</th><th>Prazo</th><th>Situação</th><th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="whitespace-nowrap">{r.companyName}</td>
                <td>{r.supplierName ?? "—"}</td>
                <td className="max-w-48 truncate" title={r.description ?? ""}>{r.description ?? "—"}</td>
                <td className="whitespace-nowrap">
                  {r.document ?? "—"}
                  {r.installment && r.installment !== "RESUMO" ? <span className="text-slate-400">/{r.installment}</span> : null}
                  <span className="ml-1 text-xs uppercase text-slate-400">{r.kind}</span>
                </td>
                <td className="whitespace-nowrap">{formatDate(r.issuedAt)}</td>
                <td className="text-right font-medium tabular-nums">{formatMoney(r.amount)}</td>
                <td className="whitespace-nowrap">{formatDate(r.dueDate)}</td>
                <td>{r.terms ?? ""}</td>
                <td><StatusBadge status={r.status} dueDate={r.dueDate} today={today} /></td>
                <td className="whitespace-nowrap">
                  <div className="flex items-start gap-1">
                    {r.status === "aberta" ? (
                      <form action={markPaidAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <button className="btn py-0.5 text-xs">Pagar</button>
                      </form>
                    ) : (
                      <form action={reopenAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <button className="btn-ghost py-0.5 text-xs">Reabrir</button>
                      </form>
                    )}
                    <details className="relative">
                      <summary className="btn-ghost cursor-pointer list-none py-0.5 text-xs">Editar</summary>
                      <div className="absolute right-0 z-10 mt-1 w-80 rounded-md border bg-white p-3 shadow-lg">
                        <form action={updatePayableAction} className="space-y-2">
                          <input type="hidden" name="id" value={r.id} />
                          <div>
                            <label className="label">Linha digitável do boleto</label>
                            <input name="digitableLine" defaultValue={r.digitableLine ?? ""} className="input w-full font-mono text-xs" />
                          </div>
                          <div className="flex gap-2">
                            <div className="flex-1">
                              <label className="label">Vencimento</label>
                              <input type="date" name="dueDate" defaultValue={r.dueDate ?? ""} className="input w-full" />
                            </div>
                            <div className="flex-1">
                              <label className="label">Valor</label>
                              <input name="amount" defaultValue={r.amount} className="input w-full" />
                            </div>
                          </div>
                          <button className="btn w-full justify-center">Salvar</button>
                        </form>
                        {r.status === "aberta" && (
                          <form action={cancelAction} className="mt-2">
                            <input type="hidden" name="id" value={r.id} />
                            <button className="btn-danger w-full justify-center text-xs">Cancelar conta</button>
                          </form>
                        )}
                      </div>
                    </details>
                  </div>
                  {r.digitableLine && <div className="mt-1 max-w-56 truncate font-mono text-[10px] text-slate-500" title={r.digitableLine}>{r.digitableLine}</div>}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={10} className="py-8 text-center text-slate-400">Nenhuma conta com esses filtros.</td></tr>
            )}
          </tbody>
          <tfoot>
            <tr><td colSpan={5} className="px-2 py-2 text-right text-sm text-slate-500">{rows.length} conta(s)</td><td className="px-2 py-2 text-right font-semibold tabular-nums">{formatMoney(total)}</td><td colSpan={4} /></tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
