import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { count, eq } from "drizzle-orm";
import { db } from "@/db";
import { users, accounts, sessions, verificationTokens, orgInvites } from "@/db/schema";
import { acceptPendingInvites } from "@/lib/invites";
import { audit } from "@/lib/audit";

const adminEmails = () =>
  (process.env.PAGO_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

const preApprovedEmails = () =>
  (process.env.PAGO_PREAPPROVED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers: [Google],
  session: { strategy: "database", maxAge: 60 * 60 * 24 * 14 },
  pages: { signIn: "/entrar" },
  trustHost: true,
  callbacks: {
    async session({ session, user }) {
      // Carrega o status atual a cada requisição: bloquear um usuário vale na hora.
      const u = user as typeof users.$inferSelect;
      session.user.id = u.id;
      session.user.status = u.status;
      session.user.isPlatformAdmin = u.isPlatformAdmin;
      session.user.activeOrgId = u.activeOrgId;
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      if (!user.id) return;
      const email = (user.email ?? "").toLowerCase();
      const [{ total }] = await db.select({ total: count() }).from(users);
      const isFirst = total <= 1;
      const isAdmin = adminEmails().includes(email) || (isFirst && adminEmails().length === 0);
      // Quem foi convidado por uma organização (ou está na lista de pré-aprovados) entra direto.
      const [invite] = email ? await db.select({ id: orgInvites.id }).from(orgInvites).where(eq(orgInvites.email, email)).limit(1) : [];
      const preApproved = isAdmin || !!invite || preApprovedEmails().includes(email);
      if (preApproved) {
        await db
          .update(users)
          .set({ status: "approved", isPlatformAdmin: isAdmin, approvedAt: new Date() })
          .where(eq(users.id, user.id));
        await acceptPendingInvites(user.id, email);
      }
      await audit({ userId: user.id, action: "user.created", detail: email });
    },
  },
});
