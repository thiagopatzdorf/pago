"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { requireOrg } from "@/lib/session";
import { cancelPayable, createPayable, markPaid, reopen, updatePayable } from "@/lib/services/payables";
import { parseBoleto } from "@/lib/boleto";
import { parseDateBr, parseMoney, todayIso } from "@/lib/format";
import { audit } from "@/lib/audit";

const id = z.string().uuid();

export async function markPaidAction(formData: FormData) {
  const ctx = await requireOrg();
  const pid = id.parse(formData.get("id"));
  const paidAt = parseDateBr(formData.get("paidAt")) ?? todayIso();
  await markPaid(db, ctx.orgId, pid, paidAt);
  await audit({ orgId: ctx.orgId, userId: ctx.userId, action: "payable.paid", detail: pid });
  revalidatePath("/", "layout");
}

export async function reopenAction(formData: FormData) {
  const ctx = await requireOrg();
  await reopen(db, ctx.orgId, id.parse(formData.get("id")));
  revalidatePath("/", "layout");
}

export async function cancelAction(formData: FormData) {
  const ctx = await requireOrg();
  const pid = id.parse(formData.get("id"));
  await cancelPayable(db, ctx.orgId, pid);
  await audit({ orgId: ctx.orgId, userId: ctx.userId, action: "payable.cancelled", detail: pid });
  revalidatePath("/", "layout");
}

export async function updatePayableAction(formData: FormData) {
  const ctx = await requireOrg();
  const pid = id.parse(formData.get("id"));
  const line = String(formData.get("digitableLine") ?? "").trim();
  const data: Parameters<typeof updatePayable>[3] = {};
  if (line) {
    const b = parseBoleto(line);
    if (!b) throw new Error("Linha digitável inválida.");
    data.digitableLine = b.digitableLine;
    data.barcode = b.barcode;
    if (b.dueDate && !formData.get("dueDate")) data.dueDate = b.dueDate;
  }
  const due = parseDateBr(formData.get("dueDate"));
  if (due) data.dueDate = due;
  const amount = parseMoney(formData.get("amount"));
  if (amount != null) data.amount = amount.toFixed(2);
  const description = formData.get("description");
  if (typeof description === "string" && description.trim()) data.description = description.trim();
  await updatePayable(db, ctx.orgId, pid, data);
  revalidatePath("/", "layout");
}

const newPayable = z.object({
  companyId: z.string().uuid(),
  supplierName: z.string().min(1),
  description: z.string().optional(),
  document: z.string().optional(),
  kind: z.enum(["boleto", "imposto", "pix", "transferencia", "outro"]),
  amount: z.string().min(1),
  dueDate: z.string().min(1),
  issuedAt: z.string().optional(),
  terms: z.string().optional(),
  digitableLine: z.string().optional(),
});

export async function createPayableAction(formData: FormData) {
  const ctx = await requireOrg();
  const f = newPayable.parse(Object.fromEntries(formData));
  const amount = parseMoney(f.amount);
  const dueDate = parseDateBr(f.dueDate);
  if (amount == null || !dueDate) throw new Error("Valor e vencimento são obrigatórios.");
  const { upsertSupplier } = await import("@/lib/services/suppliers");
  const supplier = await upsertSupplier(db, ctx.orgId, { name: f.supplierName });
  const boleto = f.digitableLine ? parseBoleto(f.digitableLine) : null;
  await createPayable(db, ctx.orgId, {
    companyId: f.companyId,
    supplierId: supplier.id,
    description: f.description || null,
    document: f.document || null,
    kind: f.kind,
    amount: amount.toFixed(2),
    dueDate,
    issuedAt: parseDateBr(f.issuedAt) ?? null,
    terms: f.terms || null,
    digitableLine: boleto?.digitableLine ?? null,
    barcode: boleto?.barcode ?? null,
    createdBy: ctx.userId,
  });
  revalidatePath("/", "layout");
}
