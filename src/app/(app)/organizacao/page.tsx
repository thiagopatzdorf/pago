import { eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { memberships, orgInvites, users } from "@/db/schema";
import { requireOrg } from "@/lib/session";
import { cancelInviteAction, inviteAction, removeMemberAction } from "@/app/actions/org";

const ROLE: Record<string, string> = { owner: "Dono", admin: "Administrador", member: "Membro" };

export default async function OrganizacaoPage() {
  const ctx = await requireOrg();
  const isAdmin = ctx.role !== "member";
  const [members, invites] = await Promise.all([
    db
      .select({ userId: users.id, name: users.name, email: users.email, role: memberships.role })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.orgId, ctx.orgId)),
    db.select().from(orgInvites).where(eq(orgInvites.orgId, ctx.orgId)),
  ]);

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-end justify-between">
        <h1 className="text-xl font-semibold">{ctx.orgName}</h1>
        <Link href="/organizacao/nova" className="btn-ghost">Criar outra organização</Link>
      </div>

      <section className="card">
        <h2 className="mb-2 font-semibold">Pessoas</h2>
        <table className="grid-table">
          <tbody>
            {members.map((m) => (
              <tr key={m.userId}>
                <td>{m.name ?? "—"}</td>
                <td className="text-slate-500">{m.email}</td>
                <td>{ROLE[m.role]}</td>
                <td className="text-right">
                  {isAdmin && m.role !== "owner" && m.userId !== ctx.userId && (
                    <form action={removeMemberAction}>
                      <input type="hidden" name="userId" value={m.userId} />
                      <button className="btn-danger py-0.5 text-xs">Remover</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
            {invites.map((i) => (
              <tr key={i.id} className="text-slate-500">
                <td>Convite pendente</td>
                <td>{i.email}</td>
                <td>{ROLE[i.role]}</td>
                <td className="text-right">
                  {isAdmin && (
                    <form action={cancelInviteAction}>
                      <input type="hidden" name="id" value={i.id} />
                      <button className="btn-ghost py-0.5 text-xs">Cancelar</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {isAdmin && (
          <form action={inviteAction} className="mt-4 flex flex-wrap gap-2">
            <input type="email" name="email" required placeholder="email@empresa.com.br" className="input flex-1" />
            <select name="role" className="input" defaultValue="member">
              <option value="member">Membro</option>
              <option value="admin">Administrador</option>
            </select>
            <button className="btn">Convidar</button>
          </form>
        )}
        <p className="mt-2 text-xs text-slate-500">
          A pessoa entra com a conta Google desse e-mail. Se ainda não tiver acesso aprovado, o convite vale assim que um
          administrador da plataforma aprovar.
        </p>
      </section>
    </div>
  );
}
