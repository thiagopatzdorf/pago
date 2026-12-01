import { and, eq, ilike } from "drizzle-orm";
import type { DB } from "@/db";
import { companies } from "@/db/schema";
import { onlyDigits } from "@/lib/format";

export async function findCompanyByCnpj(db: DB, orgId: string, cnpj: string) {
  const [c] = await db
    .select()
    .from(companies)
    .where(and(eq(companies.orgId, orgId), eq(companies.cnpj, onlyDigits(cnpj))));
  return c ?? null;
}

export async function findOrCreateCompanyByName(db: DB, orgId: string, name: string) {
  const clean = name.trim();
  const [c] = await db.select().from(companies).where(and(eq(companies.orgId, orgId), ilike(companies.name, clean)));
  if (c) return c;
  const [created] = await db.insert(companies).values({ orgId, name: clean, cnpj: null }).returning();
  return created;
}

export async function getCompany(db: DB, orgId: string, companyId: string) {
  const [c] = await db.select().from(companies).where(and(eq(companies.orgId, orgId), eq(companies.id, companyId)));
  return c ?? null;
}
