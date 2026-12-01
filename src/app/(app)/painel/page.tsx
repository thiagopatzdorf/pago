import Link from "next/link";
import { db } from "@/db";
import { requireOrg } from "@/lib/session";
import { dashboard } from "@/lib/services/dashboard";
import { addDaysIso, formatDate, formatMoney } from "@/lib/format";
import { IconAlert, IconArrow, IconCalendar, IconCheck, IconClock, IconWallet } from "@/components/icons";

export const metadata = { title: "Painel" };

const TONES = {
  red: { ring: "bg-red-50 text-red-600", value: "text-red-700" },
  amber: { ring: "bg-amber-50 text-amber-600", value: "text-amber-700" },
  sky: { ring: "bg-sky-50 text-sky-600", value: "text-slate-900" },
  slate: { ring: "bg-slate-100 text-slate-600", value: "text-slate-900" },
  emerald: { ring: "bg-brand-50 text-brand-600", value: "text-brand-700" },
} as const;

function Kpi({ label, value, sub, tone, href, icon: Icon }: {
  label: string; value: string; sub?: string; tone: keyof typeof TONES; href: string; icon: (p: { className?: string }) => React.ReactNode;
}) {
  const t = TONES[tone];
  return (
    <Link href={href} className="card group flex flex-col gap-3 p-4 sm:p-5 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-slate-500">{label}</span>
        <span className={`grid h-8 w-8 place-items-center rounded-lg ${t.ring}`}><Icon className="h-4 w-4" /></span>
      </div>
      <div className={`text-[19px] sm:text-[24px] font-semibold leading-none tracking-tight tabular-nums ${t.value}`}>{value}</div>
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>{sub ?? " "}</span>
        <IconArrow className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" />
      </div>
    </Link>
  );
}

export default async function PainelPage() {
  const ctx = await requireOrg();
  const d = await dashboard(db, ctx.orgId);
  const t = d.totals;
  const weeks = Array.from({ length: 8 }, (_, i) => Number(d.weeks.find((x) => x.week === i)?.total ?? 0));
  const maxWeek = Math.max(1, ...weeks);
  const maxCompany = Math.max(1, ...d.byCompany.map((c) => Number(c.aberto)));
  const empty = d.byCompany.length === 0;
  const hour = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", timeZone: "America/Sao_Paulo" }).format(new Date()));
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="eyebrow">{ctx.orgName}</div>
          <h1 className="page-title mt-1">{greeting}{ctx.userName ? `, ${ctx.userName.split(" ")[0]}` : ""}</h1>
          <p className="page-sub">Todas as empresas, consolidado. Hoje é {formatDate(d.today)}.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/importar" className="btn-ghost">Importar</Link>
          <Link href="/contas/nova" className="btn">+ Nova conta</Link>
        </div>
      </div>

      {empty && (
        <div className="card relative overflow-hidden border-brand-200 bg-gradient-to-br from-brand-50 to-white">
          <h2 className="text-lg font-semibold">Vamos deixar tudo pronto em 2 minutos</h2>
          <ol className="mt-3 grid gap-3 sm:grid-cols-3">
            {[
              ["Cadastre as empresas", "Diga quantos CNPJs você tem e preencha nome e CNPJ.", "/boas-vindas"],
              ["Traga o que já existe", "Planilha, XML das notas ou PDF dos boletos.", "/importar"],
              ["Ligue a SEFAZ", "Com o certificado A1, as notas chegam sozinhas.", "/empresas"],
            ].map(([title, desc, href], i) => (
              <li key={href}>
                <Link href={href} className="flex h-full gap-3 rounded-xl border border-brand-100 bg-white/70 p-3 transition hover:border-brand-300">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">{i + 1}</span>
                  <span><span className="block text-sm font-semibold">{title}</span><span className="text-xs text-slate-500">{desc}</span></span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        <Kpi label="Vencidas" value={formatMoney(t.vencidas)} sub={`${t.vencidasQtd} conta(s)`} tone="red" icon={IconAlert} href="/contas?situacao=vencidas" />
        <Kpi label="Vence hoje" value={formatMoney(t.hoje)} tone="amber" icon={IconClock} href={`/contas?from=${d.today}&to=${d.today}`} />
        <Kpi label="Próximos 7 dias" value={formatMoney(t.semana)} tone="sky" icon={IconCalendar} href="/contas?situacao=semana" />
        <Kpi label="Próximos 30 dias" value={formatMoney(t.mes)} tone="slate" icon={IconCalendar} href="/contas?situacao=mes" />
        <Kpi label="Em aberto" value={formatMoney(t.aberto)} sub={t.semVencimento ? `${t.semVencimento} sem vencimento` : undefined} tone="slate" icon={IconWallet} href="/contas" />
        <Kpi label="Pago no mês" value={formatMoney(t.pagoMes)} tone="emerald" icon={IconCheck} href="/contas?situacao=pagas" />
      </div>

      <section className="card">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="font-semibold">Fluxo de pagamentos · 8 semanas</h2>
          <span className="text-xs text-slate-400">a 1ª barra inclui o que já venceu</span>
        </div>
        <div className="flex h-56 items-stretch gap-2 sm:gap-3" role="img" aria-label="Total a pagar por semana">
          {weeks.map((v, i) => (
            <Link key={i} href={`/contas?situacao=todas&from=${i === 0 ? "" : addDaysIso(d.today, i * 7)}&to=${addDaysIso(d.today, i * 7 + 6)}`} className="group flex flex-1 flex-col items-center gap-1.5">
              <span className="text-[11px] font-medium tabular-nums text-slate-600">{v ? formatMoney(v).replace("R$", "").trim().replace(/,\d\d$/, "") : ""}</span>
              <div className="flex w-full flex-1 items-end">
                <div
                  className={`w-full rounded-md transition group-hover:opacity-80 ${i === 0 ? "bg-gradient-to-t from-amber-500 to-amber-300" : "bg-gradient-to-t from-brand-700 to-brand-400"}`}
                  style={{ height: `${(v / maxWeek) * 100}%`, minHeight: v ? 6 : 2, opacity: v ? 1 : 0.25 }}
                />
              </div>
              <span className="text-[11px] text-slate-500">{formatDate(addDaysIso(d.today, i * 7)).slice(0, 5)}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-5">
        <section className="card p-0 lg:col-span-3">
          <h2 className="px-5 pt-5 font-semibold">Por empresa</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="grid-table">
              <thead>
                <tr><th>Empresa</th><th className="text-right">Vencidas</th><th className="text-right">7 dias</th><th className="text-right">Em aberto</th></tr>
              </thead>
              <tbody>
                {d.byCompany.map((c) => (
                  <tr key={c.companyId}>
                    <td>
                      <Link className="font-medium hover:text-brand-700" href={`/contas?companyId=${c.companyId}`}>{c.name}</Link>
                      <div className="mt-1 h-1 w-full max-w-40 rounded-full bg-slate-100">
                        <div className="h-1 rounded-full bg-brand-500" style={{ width: `${(Number(c.aberto) / maxCompany) * 100}%` }} />
                      </div>
                    </td>
                    <td className={`text-right tabular-nums ${Number(c.vencidas) > 0 ? "font-medium text-red-700" : "text-slate-300"}`}>{formatMoney(c.vencidas)}</td>
                    <td className="text-right tabular-nums text-slate-600">{formatMoney(c.semana)}</td>
                    <td className="text-right font-semibold tabular-nums">{formatMoney(c.aberto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card lg:col-span-2">
          <h2 className="mb-4 font-semibold">Maiores fornecedores em aberto</h2>
          <ul className="space-y-3">
            {d.bySupplier.map((s, i) => (
              <li key={s.name} className="flex items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{s.name}</div>
                  <div className="text-xs text-slate-400">{s.qtd} conta(s)</div>
                </div>
                <span className="text-sm font-semibold tabular-nums">{formatMoney(s.aberto)}</span>
              </li>
            ))}
            {d.bySupplier.length === 0 && <li className="text-sm text-slate-400">Nada em aberto.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
