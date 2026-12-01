import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, orgInvites, users } from "@/db/schema";

/** Transforma convites pendentes do e-mail em participações. Só chame para usuários aprovados. */
export async function acceptPendingInvites(userId: string, email: string) {
  const invites = await db.select().from(orgInvites).where(eq(orgInvites.email, email.toLowerCase()));
  for (const inv of invites) {
    await db.insert(memberships).values({ orgId: inv.orgId, userId, role: inv.role }).onConflictDoNothing();
    await db.delete(orgInvites).where(and(eq(orgInvites.id, inv.id)));
  }
  if (invites.length) {
    const [u] = await db.select({ activeOrgId: users.activeOrgId }).from(users).where(eq(users.id, userId));
    if (!u?.activeOrgId) await db.update(users).set({ activeOrgId: invites[0].orgId }).where(eq(users.id, userId));
  }
}
