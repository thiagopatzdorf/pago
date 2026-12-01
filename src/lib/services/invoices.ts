import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { invoices, payables } from "@/db/schema";
import { parseNfeXml, type ParsedNfe } from "@/lib/nfe";
import { findCompanyByCnpj, getCompany } from "./companies";
import { upsertSupplier } from "./suppliers";

export const RESUMO_INSTALLMENT = "RESUMO";

export type ImportResult =
  | { status: "importada"; invoiceId: string; payables: number; parsed: ParsedNfe }
  | { status: "atualizada"; invoiceId: string; payables: number; parsed: ParsedNfe }
  | { status: "duplicada"; invoiceId: string; parsed: ParsedNfe }
  | { status: "empresa_nao_encontrada"; parsed: ParsedNfe };

/**
 * Importa uma NF-e (XML completo ou resumo) para a organização e gera as contas a pagar:
 * uma por duplicata (cobr/dup). Sem duplicatas, gera uma conta com o valor total e sem vencimento,
 * para alguém completar. O resumo vira uma conta provisória que é substituída quando o XML completo chega.
 */
export async function importNfe(
  db: DB,
  orgId: string,
  xml: string,
  opts: { source: "upload" | "sefaz"; companyId?: string; userId?: string | null },
): Promise<ImportResult> {
  const parsed = parseNfeXml(xml);

  const company = opts.companyId
    ? await getCompany(db, orgId, opts.companyId)
    : parsed.recipientCnpj
      ? await findCompanyByCnpj(db, orgId, parsed.recipientCnpj)
      : null;
  if (!company) return { status: "empresa_nao_encontrada", parsed };

  const supplier = await upsertSupplier(db, orgId, parsed.emitter);
  const [existing] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.orgId, orgId), eq(invoices.accessKey, parsed.accessKey)));

  if (existing && (existing.kind === "completa" || parsed.kind === "resumo")) {
    return { status: "duplicada", invoiceId: existing.id, parsed };
  }

  return db.transaction(async (tx) => {
    let invoiceId: string;
    const values = {
      orgId,
      companyId: company.id,
      supplierId: supplier.id,
      accessKey: parsed.accessKey,
      number: parsed.number,
      series: parsed.series,
      issuedAt: parsed.issuedAt,
      total: parsed.total.toFixed(2),
      kind: parsed.kind,
      source: opts.source,
      xml,
    } as const;

    if (existing) {
      // Resumo -> completa: atualiza a nota e troca a conta provisória pelas duplicatas.
      await tx.update(invoices).set(values).where(eq(invoices.id, existing.id));
      await tx
        .delete(payables)
        .where(and(eq(payables.invoiceId, existing.id), eq(payables.installment, RESUMO_INSTALLMENT), eq(payables.status, "aberta")));
      invoiceId = existing.id;
    } else {
      const [inv] = await tx.insert(invoices).values(values).returning({ id: invoices.id });
      invoiceId = inv.id;
    }

    const kind = parsed.paymentKinds.includes("pix") && !parsed.paymentKinds.includes("boleto") ? "pix" : "boleto";
    const base = {
      orgId,
      companyId: company.id,
      supplierId: supplier.id,
      invoiceId,
      document: parsed.number,
      description: parsed.itemsSummary,
      kind,
      issuedAt: parsed.issuedAt,
      createdBy: opts.userId ?? null,
    } as const;

    let rows: (typeof payables.$inferInsert)[];
    if (parsed.kind === "resumo") {
      rows = [{ ...base, installment: RESUMO_INSTALLMENT, amount: parsed.total.toFixed(2), dueDate: null, notes: "Resumo da SEFAZ: aguardando XML completo com os vencimentos." }];
    } else if (parsed.duplicatas.length) {
      rows = parsed.duplicatas.map((d) => ({ ...base, installment: d.number, amount: d.amount.toFixed(2), dueDate: d.dueDate }));
    } else {
      rows = [{ ...base, installment: "001", amount: parsed.total.toFixed(2), dueDate: null, notes: "NF-e sem duplicatas: informe o vencimento." }];
    }
    const inserted = await tx.insert(payables).values(rows).onConflictDoNothing().returning({ id: payables.id });
    return { status: existing ? "atualizada" : "importada", invoiceId, payables: inserted.length, parsed } as ImportResult;
  });
}
