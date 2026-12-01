import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { certificates } from "@/db/schema";
import { decryptForOrg, encryptForOrg } from "@/lib/crypto";
import { loadPfx, type LoadedCertificate } from "@/lib/sefaz/certificate";
import { getCompany } from "./companies";

export async function saveCertificate(
  db: DB,
  p: { orgId: string; companyId: string; pfx: Buffer; password: string; userId: string },
) {
  const company = await getCompany(db, p.orgId, p.companyId);
  if (!company) throw new Error("Empresa não encontrada.");
  const loaded = loadPfx(p.pfx, p.password);
  if (loaded.notAfter < new Date()) throw new Error("Este certificado já venceu.");
  if (company.cnpj && loaded.cnpj && company.cnpj.slice(0, 8) !== loaded.cnpj.slice(0, 8)) {
    // A raiz do CNPJ (8 dígitos) precisa bater: o certificado da matriz serve para as filiais.
    throw new Error(`O certificado é do CNPJ ${loaded.cnpj}, que não é desta empresa.`);
  }
  const values = {
    companyId: company.id,
    orgId: p.orgId,
    pfxEncrypted: encryptForOrg(p.orgId, p.pfx),
    passwordEncrypted: encryptForOrg(p.orgId, p.password),
    subject: loaded.subject,
    cnpj: loaded.cnpj,
    notAfter: loaded.notAfter,
    uploadedBy: p.userId,
    uploadedAt: new Date(),
  };
  await db.insert(certificates).values(values).onConflictDoUpdate({ target: certificates.companyId, set: values });
  return { cnpj: loaded.cnpj, notAfter: loaded.notAfter, subject: loaded.subject };
}

/** Decifra o certificado de uma empresa. Só funciona dentro da organização dona. */
export async function loadCompanyCertificate(db: DB, orgId: string, companyId: string): Promise<LoadedCertificate | null> {
  const [row] = await db
    .select()
    .from(certificates)
    .where(and(eq(certificates.orgId, orgId), eq(certificates.companyId, companyId)));
  if (!row) return null;
  const pfx = decryptForOrg(orgId, row.pfxEncrypted);
  const password = decryptForOrg(orgId, row.passwordEncrypted).toString("utf8");
  return loadPfx(pfx, password);
}

export async function deleteCertificate(db: DB, orgId: string, companyId: string) {
  await db.delete(certificates).where(and(eq(certificates.orgId, orgId), eq(certificates.companyId, companyId)));
}
