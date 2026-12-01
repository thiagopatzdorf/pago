"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { payables } from "@/db/schema";
import { requireOrg } from "@/lib/session";
import { importNfe } from "@/lib/services/invoices";
import { importSheetRows } from "@/lib/services/payables";
import { parseSpreadsheet } from "@/lib/spreadsheet";
import { findBoletosInText } from "@/lib/boleto";
import { formatMoney } from "@/lib/format";
import { audit } from "@/lib/audit";

export type ImportState = { ok: boolean; messages: string[] } | null;

const MAX = 10 * 1024 * 1024;

export async function importNfeAction(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const ctx = await requireOrg();
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { ok: false, messages: ["Selecione um ou mais XML de NF-e."] };
  const messages: string[] = [];
  for (const file of files) {
    if (file.size > MAX) { messages.push(`${file.name}: arquivo grande demais.`); continue; }
    try {
      const xml = await file.text();
      const r = await importNfe(db, ctx.orgId, xml, { source: "upload", userId: ctx.userId });
      const p = r.parsed;
      const label = `NF ${p.number ?? "?"} de ${p.emitter.name} (${formatMoney(p.total)})`;
      if (r.status === "importada") messages.push(`✔ ${label}: ${r.payables} conta(s) criada(s).`);
      else if (r.status === "atualizada") messages.push(`✔ ${label}: XML completo substituiu o resumo.`);
      else if (r.status === "duplicada") messages.push(`• ${label}: já estava importada.`);
      else messages.push(`✖ ${label}: o CNPJ destinatário ${p.recipientCnpj ?? "?"} não é de nenhuma empresa desta organização. Cadastre a empresa primeiro.`);
    } catch (e) {
      messages.push(`✖ ${file.name}: ${e instanceof Error ? e.message : "erro ao ler"}`);
    }
  }
  await audit({ orgId: ctx.orgId, userId: ctx.userId, action: "import.nfe", detail: `${files.length} arquivo(s)` });
  revalidatePath("/", "layout");
  return { ok: true, messages };
}

export async function importSheetAction(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const ctx = await requireOrg();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, messages: ["Selecione a planilha (.xlsx ou .csv)."] };
  if (file.size > MAX) return { ok: false, messages: ["Planilha grande demais (máx. 10 MB)."] };
  try {
    const parsed = await parseSpreadsheet(Buffer.from(await file.arrayBuffer()), file.name);
    const res = await importSheetRows(db, ctx.orgId, parsed.rows, ctx.userId);
    await audit({ orgId: ctx.orgId, userId: ctx.userId, action: "import.planilha", detail: `${res.created} criadas` });
    revalidatePath("/", "layout");
    return {
      ok: true,
      messages: [
        `✔ ${res.created} conta(s) importada(s).`,
        ...(res.skipped ? [`• ${res.skipped} já existiam e foram ignoradas.`] : []),
        ...parsed.errors.map((e) => `✖ Linha ${e.line}: ${e.message}`),
      ],
    };
  } catch (e) {
    return { ok: false, messages: [`✖ ${e instanceof Error ? e.message : "Erro ao ler a planilha"}`] };
  }
}

/** Lê PDFs de boleto, encontra a linha digitável e liga à conta aberta de mesmo valor e vencimento. */
export async function importBoletoPdfAction(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const ctx = await requireOrg();
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { ok: false, messages: ["Selecione um ou mais PDFs de boleto."] };
  const { extractText, getDocumentProxy } = await import("unpdf");
  const messages: string[] = [];
  for (const file of files) {
    try {
      const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
      const { text } = await extractText(pdf, { mergePages: true });
      const boletos = findBoletosInText(text);
      if (!boletos.length) { messages.push(`✖ ${file.name}: nenhuma linha digitável encontrada.`); continue; }
      for (const b of boletos) {
        const where = [eq(payables.orgId, ctx.orgId), eq(payables.status, "aberta")];
        if (b.amount != null) where.push(eq(payables.amount, b.amount.toFixed(2)));
        if (b.dueDate) where.push(eq(payables.dueDate, b.dueDate));
        const matches = await db.select({ id: payables.id, line: payables.digitableLine }).from(payables).where(and(...where)).limit(3);
        const free = matches.filter((m) => !m.line);
        if (free.length === 1) {
          await db.update(payables).set({ digitableLine: b.digitableLine, barcode: b.barcode, updatedAt: new Date() }).where(eq(payables.id, free[0].id));
          messages.push(`✔ ${file.name}: boleto de ${formatMoney(b.amount)} ligado à conta.`);
        } else {
          messages.push(`• ${file.name}: boleto ${b.digitableLine} (${formatMoney(b.amount)}, venc. ${b.dueDate ?? "?"}) — ${free.length ? "mais de uma conta possível" : "nenhuma conta aberta com esse valor e vencimento"}. Cole a linha na conta certa.`);
        }
      }
    } catch (e) {
      messages.push(`✖ ${file.name}: ${e instanceof Error ? e.message : "erro ao ler o PDF"}`);
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, messages };
}
