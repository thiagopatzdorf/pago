"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { companies, memberships, orgInvites, users, organizations } from "@/db/schema";
import { isMember, requireApprovedUser, requireOrg, requireOrgAdmin } from "@/lib/session";
import { isValidCnpj, onlyDigits } from "@/lib/format";
import { saveCertificate, deleteCertificate } from "@/lib/services/certificates";
import { syncCompany } from "@/lib/services/sefaz-sync";
import { audit } from "@/lib/audit";

export async function createOrgAction(formData: FormData) {
  const user = await requireApprovedUser();
  const name = z.string().min(2).max(80).parse(String(formData.get("name") ?? "").trim());
  const [org] = await db.insert(organizations).values({ name, createdBy: user.id }).returning();
  await db.insert(memberships).values({ orgId: org.id, userId: user.id, role: "owner" });
  await db.update(users).set({ activeOrgId: org.id }).where(eq(users.id, user.id));
  await audit({ orgId: org.id, userId: user.id, action: "org.created", detail: name });
  const n = Math.max(0, Math.min(20, Number(formData.get("cnpjs") ?? 1) || 0));
  redirect(`/boas-vindas?n=${n}`);
}

export async function switchOrgAction(formData: FormData) {
  const user = await requireApprovedUser();
  const orgId = z.string().uuid().parse(formData.get("orgId"));
  if (!(await isMember(user.id, orgId))) throw new Error("Você não participa desta organização.");
  await db.update(users).set({ activeOrgId: orgId }).where(eq(users.id, user.id));
  revalidatePath("/", "layout");
  redirect("/painel");
}

export async function inviteAction(formData: FormData) {
  const ctx = await requireOrgAdmin();
  const email = z.string().email().parse(String(formData.get("email") ?? "").trim().toLowerCase());
  const role = z.enum(["admin", "member"]).parse(formData.get("role") ?? "member");
  const [existing] = await db.select().from(users).where(eq(users.email, email));
  if (existing && existing.status === "approved") {
    await db.insert(memberships).values({ orgId: ctx.orgId, userId: existing.id, role }).onConflictDoNothing();
  } else {
    // Ainda não entrou ou está pendente: vira participação quando o admin da plataforma aprovar.
    await db.insert(orgInvites).values({ orgId: ctx.orgId, email, role, invitedBy: ctx.userId }).onConflictDoNothing();
  }
  await audit({ orgId: ctx.orgId, userId: ctx.userId, action: "org.invite", detail: `${email} (${role})` });
  revalidatePath("/organizacao");
}

export async function removeMemberAction(formData: FormData) {
  const ctx = await requireOrgAdmin();
  const userId = z.string().parse(formData.get("userId"));
  if (userId === ctx.userId) throw new Error("Você não pode se remover.");
  await db.delete(memberships).where(and(eq(memberships.orgId, ctx.orgId), eq(memberships.userId, userId), ne(memberships.role, "owner")));
  await audit({ orgId: ctx.orgId, userId: ctx.userId, action: "org.member_removed", detail: userId });
  revalidatePath("/organizacao");
}

export async function cancelInviteAction(formData: FormData) {
  const ctx = await requireOrgAdmin();
  await db.delete(orgInvites).where(and(eq(orgInvites.orgId, ctx.orgId), eq(orgInvites.id, z.string().uuid().parse(formData.get("id")))));
  revalidatePath("/organizacao");
}

const UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"] as const;

export async function saveCompanyAction(formData: FormData) {
  const ctx = await requireOrgAdmin();
  const name = z.string().min(1).max(120).parse(String(formData.get("name") ?? "").trim());
  const cnpjRaw = onlyDigits(String(formData.get("cnpj") ?? ""));
  if (cnpjRaw && !isValidCnpj(cnpjRaw)) throw new Error("CNPJ inválido.");
  const ufRaw = String(formData.get("uf") ?? "").toUpperCase();
  const uf = ufRaw ? z.enum(UFS).parse(ufRaw) : null;
  const companyId = formData.get("id") ? z.string().uuid().parse(formData.get("id")) : null;
  if (companyId) {
    await db.update(companies).set({ name, cnpj: cnpjRaw || null, uf }).where(and(eq(companies.orgId, ctx.orgId), eq(companies.id, companyId)));
  } else {
    await db.insert(companies).values({ orgId: ctx.orgId, name, cnpj: cnpjRaw || null, uf });
  }
  revalidatePath("/empresas");
}

export async function uploadCertificateAction(formData: FormData) {
  const ctx = await requireOrgAdmin();
  const companyId = z.string().uuid().parse(formData.get("companyId"));
  const file = formData.get("pfx");
  const password = String(formData.get("password") ?? "");
  if (!(file instanceof File) || file.size === 0 || file.size > 50_000) throw new Error("Envie o arquivo .pfx do certificado A1.");
  const info = await saveCertificate(db, {
    orgId: ctx.orgId,
    companyId,
    pfx: Buffer.from(await file.arrayBuffer()),
    password,
    userId: ctx.userId,
  });
  // Completa o CNPJ da empresa a partir do certificado, se faltava.
  const [c] = await db.select().from(companies).where(and(eq(companies.orgId, ctx.orgId), eq(companies.id, companyId)));
  if (c && !c.cnpj) await db.update(companies).set({ cnpj: info.cnpj }).where(eq(companies.id, c.id));
  await audit({ orgId: ctx.orgId, userId: ctx.userId, action: "certificate.uploaded", detail: `${info.cnpj} até ${info.notAfter.toISOString().slice(0, 10)}` });
  revalidatePath("/empresas");
}

export async function deleteCertificateAction(formData: FormData) {
  const ctx = await requireOrgAdmin();
  const companyId = z.string().uuid().parse(formData.get("companyId"));
  await deleteCertificate(db, ctx.orgId, companyId);
  await audit({ orgId: ctx.orgId, userId: ctx.userId, action: "certificate.deleted", detail: companyId });
  revalidatePath("/empresas");
}

export async function syncCompanyAction(formData: FormData) {
  const ctx = await requireOrg();
  const companyId = z.string().uuid().parse(formData.get("companyId"));
  await syncCompany(db, ctx.orgId, companyId);
  revalidatePath("/", "layout");
}

const companyRow = z.object({
  name: z.string().trim().max(120),
  cnpj: z.string().optional(),
  uf: z.string().optional(),
});

/** Onboarding: cadastra várias empresas de uma vez (até 20). */
export async function bulkCompaniesAction(formData: FormData) {
  const ctx = await requireOrgAdmin();
  const names = formData.getAll("name").map(String);
  const cnpjs = formData.getAll("cnpj").map(String);
  const ufs = formData.getAll("uf").map(String);
  const errors: string[] = [];
  let created = 0;
  for (let i = 0; i < Math.min(names.length, 20); i++) {
    const row = companyRow.parse({ name: names[i], cnpj: cnpjs[i], uf: ufs[i] });
    if (!row.name) continue;
    const cnpj = onlyDigits(row.cnpj);
    if (cnpj && !isValidCnpj(cnpj)) { errors.push(`${row.name}: CNPJ inválido`); continue; }
    const uf = (UFS as readonly string[]).includes((row.uf ?? "").toUpperCase()) ? (row.uf ?? "").toUpperCase() : null;
    await db.insert(companies).values({ orgId: ctx.orgId, name: row.name, cnpj: cnpj || null, uf }).onConflictDoNothing();
    created++;
  }
  await audit({ orgId: ctx.orgId, userId: ctx.userId, action: "onboarding.companies", detail: `${created} empresa(s)` });
  revalidatePath("/", "layout");
  redirect(errors.length ? `/boas-vindas?etapa=2&erros=${encodeURIComponent(errors.join("; "))}` : "/boas-vindas?etapa=2");
}
