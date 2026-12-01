import { and, eq, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { companies, payables, suppliers } from "@/db/schema";
import { addDaysIso, todayIso } from "@/lib/format";

export async function dashboard(db: DB, orgId: string, today = todayIso()) {
  const in7 = addDaysIso(today, 7);
  const in30 = addDaysIso(today, 30);
  const monthStart = today.slice(0, 8) + "01";
  const open = sql`${payables.status} = 'aberta'`;

  const [totals] = await db
    .select({
      vencidas: sql<string>`coalesce(sum(${payables.amount}) filter (where ${open} and ${payables.dueDate} < ${today}), 0)`,
      vencidasQtd: sql<number>`count(*) filter (where ${open} and ${payables.dueDate} < ${today})`,
      hoje: sql<string>`coalesce(sum(${payables.amount}) filter (where ${open} and ${payables.dueDate} = ${today}), 0)`,
      semana: sql<string>`coalesce(sum(${payables.amount}) filter (where ${open} and ${payables.dueDate} >= ${today} and ${payables.dueDate} <= ${in7}), 0)`,
      mes: sql<string>`coalesce(sum(${payables.amount}) filter (where ${open} and ${payables.dueDate} >= ${today} and ${payables.dueDate} <= ${in30}), 0)`,
      aberto: sql<string>`coalesce(sum(${payables.amount}) filter (where ${open}), 0)`,
      semVencimento: sql<number>`count(*) filter (where ${open} and ${payables.dueDate} is null)`,
      pagoMes: sql<string>`coalesce(sum(coalesce(${payables.paidAmount}, ${payables.amount})) filter (where ${payables.status} = 'paga' and ${payables.paidAt} >= ${monthStart}), 0)`,
    })
    .from(payables)
    .where(eq(payables.orgId, orgId));

  const byCompany = await db
    .select({
      companyId: companies.id,
      name: companies.name,
      vencidas: sql<string>`coalesce(sum(${payables.amount}) filter (where ${open} and ${payables.dueDate} < ${today}), 0)`,
      semana: sql<string>`coalesce(sum(${payables.amount}) filter (where ${open} and ${payables.dueDate} >= ${today} and ${payables.dueDate} <= ${in7}), 0)`,
      aberto: sql<string>`coalesce(sum(${payables.amount}) filter (where ${open}), 0)`,
    })
    .from(companies)
    .leftJoin(payables, eq(payables.companyId, companies.id))
    .where(eq(companies.orgId, orgId))
    .groupBy(companies.id, companies.name)
    .orderBy(sql`3 desc, 5 desc`);

  const bySupplier = await db
    .select({
      name: suppliers.name,
      aberto: sql<string>`sum(${payables.amount})`,
      qtd: sql<number>`count(*)`,
    })
    .from(payables)
    .innerJoin(suppliers, eq(suppliers.id, payables.supplierId))
    .where(and(eq(payables.orgId, orgId), open))
    .groupBy(suppliers.name)
    .orderBy(sql`2 desc`)
    .limit(8);

  // Próximas 8 semanas, por semana de vencimento (inclui vencidas na primeira barra).
  const weeks = await db
    .select({
      week: sql<number>`greatest(0, floor((${payables.dueDate} - ${today}::date) / 7))::int`,
      total: sql<string>`sum(${payables.amount})`,
    })
    .from(payables)
    .where(and(eq(payables.orgId, orgId), open, sql`${payables.dueDate} <= ${addDaysIso(today, 55)}`))
    .groupBy(sql`1`)
    .orderBy(sql`1`);

  return { today, totals, byCompany, bySupplier, weeks };
}
