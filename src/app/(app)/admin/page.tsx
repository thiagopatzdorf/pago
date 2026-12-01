import { desc } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requirePlatformAdmin } from "@/lib/session";
import { setPlatformAdminAction, setUserStatusAction } from "@/app/actions/admin";

const STATUS: Record<string, string> = { pending: "Pendente", approved: "Aprovado", blocked: "Bloqueado" };

export default async function AdminPage() {
  const me = await requirePlatformAdmin();
  const all = await db.select().from(users).orderBy(desc(users.createdAt));
  const pending = all.filter((u) => u.status === "pending");

  const Row = ({ u }: { u: (typeof all)[number] }) => (
    <tr>
      <td>{u.name ?? "—"}</td>
      <td className="text-slate-500">{u.email}</td>
      <td>{STATUS[u.status]}{u.isPlatformAdmin ? " · admin" : ""}</td>
      <td className="text-slate-500">{u.createdAt.toLocaleDateString("pt-BR")}</td>
      <td className="text-right">
        {u.id !== me.id && (
          <div className="flex justify-end gap-1">
            {u.status !== "approved" && (
              <form action={setUserStatusAction}>
                <input type="hidden" name="userId" value={u.id} />
                <input type="hidden" name="status" value="approved" />
                <button className="btn py-0.5 text-xs">Aprovar</button>
              </form>
            )}
            {u.status !== "blocked" && (
              <form action={setUserStatusAction}>
                <input type="hidden" name="userId" value={u.id} />
                <input type="hidden" name="status" value="blocked" />
                <button className="btn-danger py-0.5 text-xs">Bloquear</button>
              </form>
            )}
            {u.status === "approved" && (
              <form action={setPlatformAdminAction}>
                <input type="hidden" name="userId" value={u.id} />
                <input type="hidden" name="value" value={u.isPlatformAdmin ? "0" : "1"} />
                <button className="btn-ghost py-0.5 text-xs">{u.isPlatformAdmin ? "Tirar admin" : "Tornar admin"}</button>
              </form>
            )}
          </div>
        )}
      </td>
    </tr>
  );

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Administração da plataforma</h1>
      <p className="text-sm text-slate-600">
        Aqui você aprova quem pode usar o Pagô. O admin da plataforma vê a lista de usuários, mas não vê as contas, notas ou
        certificados de organizações das quais não participa.
      </p>
      <section className="card">
        <h2 className="mb-2 font-semibold">Aguardando aprovação ({pending.length})</h2>
        <table className="grid-table"><tbody>{pending.map((u) => <Row key={u.id} u={u} />)}</tbody></table>
        {pending.length === 0 && <p className="text-sm text-slate-400">Ninguém esperando.</p>}
      </section>
      <section className="card">
        <h2 className="mb-2 font-semibold">Todos os usuários</h2>
        <table className="grid-table"><tbody>{all.map((u) => <Row key={u.id} u={u} />)}</tbody></table>
      </section>
    </div>
  );
}
