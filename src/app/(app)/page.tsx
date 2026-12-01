import Link from "next/link";
import { db } from "@/db";
import { requireOrg } from "@/lib/session";
import { dashboard } from "@/lib/services/dashboard";
import { addDaysIso, formatDate, formatMoney } from "@/lib/format";

function Kpi({ label, value, sub, tone = "slate", href }: { label: string; value: string; sub?: string; tone?: string; href?: string }) {
  const toneCls: Record<string, string> = {
    red: "text-red-700",
    amber: "text-amber-700",
    sky: "text-sky-700",
    emerald: "text-emerald-700",
    slate: "text-slate-900",
  };
  const body = (
    <div className="card h-full">
      <div className="label">{label}</div>
      <div className={`text-2xl font-semibold tabular-nums ${toneCls[tone]}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export default async function PainelPage() {
  const ctx = await requireOrg();
  const d = await dashboard(db, ctx.orgId);
  const t = d.totals;
  const maxWeek = Math.max(1, ...d.weeks.map((w) => Number(w.total)));
  const empty = d.byCompany.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Painel consolidado</h1>
          <p className="text-sm text-slate-500">{ctx.orgName} · todas as empresas · hoje é {formatDate(d.today)}</p>
        </div>
        <Link href="/contas/nova" className="btn">+ Nova conta</Link>
      </div>

      {empty && (
        <div className="card border-brand-500 bg-brand-50">
          <h2 className="font-semibold">Comece por aqui</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700">
            <li><Link className="underline" href="/empresas">Cadastre suas empresas</Link> (CNPJ e UF) e, se quiser buscar notas na SEFAZ, envie o certificado A1 de cada uma.</li>
            <li><Link className="underline" href="/importar">Importe sua planilha atual</Link> ou os XML das notas de fornecedores.</li>
            <li>Acompanhe aqui o que vence e marque como pago.</li>
          </ol>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Vencidas" value={formatMoney(t.vencidas)} sub={`${t.vencidasQtd} conta(s)`} tone="red" href="/contas?situacao=vencidas" />
        <Kpi label="Vence hoje" value={formatMoney(t.hoje)} tone="amber" href={`/contas?from=${d.today}&to=${d.today}`} />
        <Kpi label="Próximos 7 dias" value={formatMoney(t.semana)} tone="sky" href="/contas?situacao=semana" />
        <Kpi label="Próximos 30 dias" value={formatMoney(t.mes)} href="/contas?situacao=mes" />
        <Kpi label="Total em aberto" value={formatMoney(t.aberto)} sub={t.semVencimento ? `${t.semVencimento} sem vencimento` : undefined} href="/contas" />
        <Kpi label="Pago no mês" value={formatMoney(t.pagoMes)} tone="emerald" href="/contas?situacao=pagas" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <h2 className="mb-3 font-semibold">Por empresa</h2>
          <table className="grid-table">
            <thead>
              <tr><th>Empresa</th><th className="text-right">Vencidas</th><th className="text-right">7 dias</th><th className="text-right">Em aberto</th></tr>
            </thead>
            <tbody>
              {d.byCompany.map((c) => (
                <tr key={c.companyId}>
                  <td><Link className="hover:underline" href={`/contas?companyId=${c.companyId}`}>{c.name}</Link></td>
                  <td className={`text-right tabular-nums ${Number(c.vencidas) > 0 ? "text-red-700" : "text-slate-400"}`}>{formatMoney(c.vencidas)}</td>
                  <td className="text-right tabular-nums">{formatMoney(c.semana)}</td>
                  <td className="text-right font-medium tabular-nums">{formatMoney(c.aberto)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="card">
          <h2 className="mb-3 font-semibold">Maiores fornecedores em aberto</h2>
          <ul className="space-y-2 text-sm">
            {d.bySupplier.map((s) => (
              <li key={s.name} className="flex justify-between gap-2">
                <span className="truncate">{s.name} <span className="text-slate-400">({s.qtd})</span></span>
                <span className="tabular-nums">{formatMoney(s.aberto)}</span>
              </li>
            ))}
            {d.bySupplier.length === 0 && <li className="text-slate-400">Nada em aberto.</li>}
          </ul>
        </section>
      </div>

      <section className="card">
        <h2 className="mb-3 font-semibold">Vencimentos das próximas 8 semanas</h2>
        <div className="flex h-48 items-stretch gap-2" role="img" aria-label="Total a pagar por semana">
          {Array.from({ length: 8 }, (_, i) => {
            const w = d.weeks.find((x) => x.week === i);
            const v = Number(w?.total ?? 0);
            return (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] tabular-nums text-slate-500">{v ? formatMoney(v).replace("R$", "").trim() : ""}</span>
                <div className="flex w-full flex-1 items-end">
                  <div className={`w-full rounded-t ${i === 0 ? "bg-amber-500" : "bg-brand-500"}`} style={{ height: `${(v / maxWeek) * 100}%`, minHeight: v ? 4 : 1 }} />
                </div>
                <span className="text-[10px] text-slate-500">{i === 0 ? "até " + formatDate(addDaysIso(d.today, 6)).slice(0, 5) + " e vencidas" : formatDate(addDaysIso(d.today, i * 7)).slice(0, 5)}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
