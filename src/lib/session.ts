import "server-only";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { memberships, organizations, users } from "@/db/schema";

export type OrgContext = {
  userId: string;
  userName: string | null;
  email: string | null;
  isPlatformAdmin: boolean;
  orgId: string;
  orgName: string;
  role: "owner" | "admin" | "member";
};

export async function requireApprovedUser() {
  const session = await auth();
  if (!session?.user?.id) redirect("/entrar");
  if (session.user.status === "blocked") redirect("/aguardando?bloqueado=1");
  if (session.user.status !== "approved") redirect("/aguardando");
  return session.user;
}

export async function requirePlatformAdmin() {
  const user = await requireApprovedUser();
  if (!user.isPlatformAdmin) redirect("/painel");
  return user;
}

/**
 * Toda consulta de dados de negócio passa pelo orgId devolvido aqui, que só existe
 * se o usuário for membro da organização. É a fronteira de segregação do Pagô.
 */
export async function requireOrg(): Promise<OrgContext> {
  const user = await requireApprovedUser();
  const rows = await db
    .select({ orgId: memberships.orgId, role: memberships.role, orgName: organizations.name })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.orgId))
    .where(eq(memberships.userId, user.id));
  if (rows.length === 0) redirect("/organizacao/nova");
  const current = rows.find((r) => r.orgId === user.activeOrgId) ?? rows[0];
  if (current.orgId !== user.activeOrgId) {
    await db.update(users).set({ activeOrgId: current.orgId }).where(eq(users.id, user.id));
  }
  return {
    userId: user.id,
    userName: user.name ?? null,
    email: user.email ?? null,
    isPlatformAdmin: user.isPlatformAdmin,
    orgId: current.orgId,
    orgName: current.orgName,
    role: current.role,
  };
}

export async function requireOrgAdmin(): Promise<OrgContext> {
  const ctx = await requireOrg();
  if (ctx.role === "member") throw new Error("Apenas administradores da organização podem fazer isso.");
  return ctx;
}

export async function listMyOrgs(userId: string) {
  return db
    .select({ id: organizations.id, name: organizations.name, role: memberships.role })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.orgId))
    .where(eq(memberships.userId, userId));
}

export async function isMember(userId: string, orgId: string) {
  const [m] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.orgId, orgId)));
  return m ?? null;
}
