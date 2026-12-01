import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { DB } from "@/db";
import { apiTokens, memberships, users } from "@/db/schema";

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function createApiToken(db: DB, p: { orgId: string; userId: string; name: string }) {
  const token = `pago_${randomBytes(24).toString("base64url")}`;
  await db.insert(apiTokens).values({ orgId: p.orgId, userId: p.userId, name: p.name, prefix: token.slice(0, 10), tokenHash: hash(token) });
  return token;
}

export type TokenContext = { orgId: string; userId: string; tokenId: string; role: "owner" | "admin" | "member" };

/** Valida a chave: precisa estar ativa, o usuário aprovado e ainda membro da organização. */
export async function resolveApiToken(db: DB, token: string | null): Promise<TokenContext | null> {
  if (!token || !token.startsWith("pago_")) return null;
  const [row] = await db
    .select({ id: apiTokens.id, orgId: apiTokens.orgId, userId: apiTokens.userId, status: users.status, role: memberships.role })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.userId))
    .innerJoin(memberships, and(eq(memberships.userId, apiTokens.userId), eq(memberships.orgId, apiTokens.orgId)))
    .where(and(eq(apiTokens.tokenHash, hash(token)), isNull(apiTokens.revokedAt)));
  if (!row || row.status !== "approved") return null;
  await db.update(apiTokens).set({ lastUsedAt: new Date() }).where(eq(apiTokens.id, row.id));
  return { orgId: row.orgId, userId: row.userId, tokenId: row.id, role: row.role };
}
