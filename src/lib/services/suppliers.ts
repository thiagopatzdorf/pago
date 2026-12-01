import { and, eq, ilike } from "drizzle-orm";
import type { DB } from "@/db";
import { suppliers } from "@/db/schema";
import { onlyDigits } from "@/lib/format";

export async function upsertSupplier(db: DB, orgId: string, s: { cnpj?: string | null; name: string }) {
  const cnpj = onlyDigits(s.cnpj) || null;
  const name = s.name.trim() || cnpj || "Fornecedor sem nome";
  if (cnpj) {
    const [found] = await db.select().from(suppliers).where(and(eq(suppliers.orgId, orgId), eq(suppliers.cnpj, cnpj)));
    if (found) return found;
    // Fornecedor criado antes só pelo nome (planilha): completa o CNPJ.
    const [byName] = await db
      .select()
      .from(suppliers)
      .where(and(eq(suppliers.orgId, orgId), ilike(suppliers.name, name)));
    if (byName && !byName.cnpj) {
      const [u] = await db.update(suppliers).set({ cnpj }).where(eq(suppliers.id, byName.id)).returning();
      return u;
    }
    const [created] = await db.insert(suppliers).values({ orgId, cnpj, name }).returning();
    return created;
  }
  const [byName] = await db.select().from(suppliers).where(and(eq(suppliers.orgId, orgId), ilike(suppliers.name, name)));
  if (byName) return byName;
  const [created] = await db.insert(suppliers).values({ orgId, cnpj: null, name }).returning();
  return created;
}
