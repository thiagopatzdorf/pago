import { and, asc, desc, eq, gte, ilike, isNull, lt, lte, or, sql, type SQL } from "drizzle-orm";
import type { DB } from "@/db";
import { companies, payables, suppliers } from "@/db/schema";
import { todayIso, addDaysIso } from "@/lib/format";
import type { SheetRow } from "@/lib/spreadsheet";
import { findOrCreateCompanyByName } from "./companies";
import { upsertSupplier } from "./suppliers";

export type PayableFilter = {
  companyId?: string;
  supplierId?: string;
  situacao?: "abertas" | "vencidas" | "semana" | "mes" | "pagas" | "todas";
  q?: string;
  from?: string;
  to?: string;
};

export async function listPayables(db: DB, orgId: string, f: PayableFilter = {}) {
  const today = todayIso();
  const where: (SQL | undefined)[] = [eq(payables.orgId, orgId)];
  if (f.companyId) where.push(eq(payables.companyId, f.companyId));
  if (f.supplierId) where.push(eq(payables.supplierId, f.supplierId));
  if (f.from) where.push(gte(payables.dueDate, f.from));
  if (f.to) where.push(lte(payables.dueDate, f.to));
  switch (f.situacao ?? "abertas") {
    case "abertas":
      where.push(eq(payables.status, "aberta"));
      break;
    case "vencidas":
      where.push(eq(payables.status, "aberta"), lt(payables.dueDate, today));
      break;
    case "semana":
      where.push(eq(payables.status, "aberta"), lte(payables.dueDate, addDaysIso(today, 7)));
      break;
    case "mes":
      where.push(eq(payables.status, "aberta"), lte(payables.dueDate, addDaysIso(today, 30)));
      break;
    case "pagas":
      where.push(eq(payables.status, "paga"));
      break;
  }
  if (f.q) {
    const like = `%${f.q}%`;
    where.push(or(ilike(suppliers.name, like), ilike(payables.document, like), ilike(payables.description, like), ilike(companies.name, like)));
  }
  return db
    .select({
      id: payables.id,
      companyId: payables.companyId,
      companyName: companies.name,
      supplierName: suppliers.name,
      description: payables.description,
      document: payables.document,
      installment: payables.installment,
      kind: payables.kind,
      issuedAt: payables.issuedAt,
      dueDate: payables.dueDate,
      amount: payables.amount,
      terms: payables.terms,
      status: payables.status,
      paidAt: payables.paidAt,
      digitableLine: payables.digitableLine,
      invoiceId: payables.invoiceId,
    })
    .from(payables)
    .innerJoin(companies, eq(companies.id, payables.companyId))
    .leftJoin(suppliers, eq(suppliers.id, payables.supplierId))
    .where(and(...where))
    .orderBy(f.situacao === "pagas" ? desc(payables.paidAt) : sql`${payables.dueDate} asc nulls first`, asc(companies.name))
    .limit(1000);
}

export async function markPaid(db: DB, orgId: string, id: string, paidAt = todayIso()) {
  const [row] = await db
    .update(payables)
    .set({ status: "paga", paidAt, paidAmount: sql`${payables.amount}`, updatedAt: new Date() })
    .where(and(eq(payables.orgId, orgId), eq(payables.id, id)))
    .returning({ id: payables.id });
  return !!row;
}

export async function reopen(db: DB, orgId: string, id: string) {
  await db
    .update(payables)
    .set({ status: "aberta", paidAt: null, paidAmount: null, updatedAt: new Date() })
    .where(and(eq(payables.orgId, orgId), eq(payables.id, id)));
}

export async function cancelPayable(db: DB, orgId: string, id: string) {
  await db.update(payables).set({ status: "cancelada", updatedAt: new Date() }).where(and(eq(payables.orgId, orgId), eq(payables.id, id)));
}

export async function updatePayable(
  db: DB,
  orgId: string,
  id: string,
  data: Partial<Pick<typeof payables.$inferInsert, "dueDate" | "amount" | "digitableLine" | "barcode" | "description" | "notes" | "kind">>,
) {
  await db.update(payables).set({ ...data, updatedAt: new Date() }).where(and(eq(payables.orgId, orgId), eq(payables.id, id)));
}

export async function createPayable(
  db: DB,
  orgId: string,
  data: Omit<typeof payables.$inferInsert, "orgId" | "id">,
) {
  // Garante que empresa pertence à organização.
  const [c] = await db.select({ id: companies.id }).from(companies).where(and(eq(companies.orgId, orgId), eq(companies.id, data.companyId)));
  if (!c) throw new Error("Empresa não encontrada");
  const [row] = await db.insert(payables).values({ ...data, orgId }).returning();
  return row;
}

/** Importa linhas da planilha. Evita duplicar: mesma empresa, fornecedor, nota, vencimento e valor. */
export async function importSheetRows(db: DB, orgId: string, rows: SheetRow[], userId: string | null) {
  let created = 0;
  let skipped = 0;
  for (const r of rows) {
    const company = await findOrCreateCompanyByName(db, orgId, r.company);
    const supplier = await upsertSupplier(db, orgId, { name: r.supplier });
    const dupWhere = [
      eq(payables.orgId, orgId),
      eq(payables.companyId, company.id),
      eq(payables.supplierId, supplier.id),
      eq(payables.amount, r.amount.toFixed(2)),
      r.document ? eq(payables.document, r.document) : isNull(payables.document),
      r.dueDate ? eq(payables.dueDate, r.dueDate) : isNull(payables.dueDate),
    ];
    const [dup] = await db.select({ id: payables.id }).from(payables).where(and(...dupWhere)).limit(1);
    if (dup) {
      skipped++;
      continue;
    }
    await db.insert(payables).values({
      orgId,
      companyId: company.id,
      supplierId: supplier.id,
      document: r.document,
      description: r.description,
      kind: r.kind,
      issuedAt: r.issuedAt,
      dueDate: r.dueDate,
      amount: r.amount.toFixed(2),
      terms: r.terms,
      status: r.paid ? "paga" : "aberta",
      paidAt: r.paid ? (r.dueDate ?? todayIso()) : null,
      createdBy: userId,
    });
    created++;
  }
  return { created, skipped };
}
