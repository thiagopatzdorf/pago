import { count, eq } from "drizzle-orm";
import { signOut } from "@/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { listMyOrgs, requireOrg } from "@/lib/session";
import { switchOrgAction } from "@/app/actions/org";
import { Logo } from "@/components/logo";
import { SideNav } from "@/components/side-nav";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireOrg();
  const [orgs, pending] = await Promise.all([
    listMyOrgs(ctx.userId),
    ctx.isPlatformAdmin
      ? db.select({ n: count() }).from(users).where(eq(users.status, "pending")).then((r) => r[0].n)
      : Promise.resolve(0),
  ]);
  const initials = (ctx.userName ?? ctx.email ?? "?").split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 z-20 flex flex-col gap-4 bg-ink-950 px-3 py-3 lg:h-screen lg:gap-6 lg:px-4 lg:py-6">
        <div className="flex items-center justify-between px-1 lg:block">
          <a href="/painel"><Logo dark className="text-lg" /></a>
          <form className="lg:hidden" action={async () => { "use server"; await signOut({ redirectTo: "/" }); }}>
            <button className="text-xs text-slate-400">Sair</button>
          </form>
        </div>

        {orgs.length > 1 ? (
          <form action={switchOrgAction} className="hidden lg:block">
            <label className="mb-1 block px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Organização</label>
            <div className="flex gap-1">
              <select name="orgId" defaultValue={ctx.orgId} className="w-full rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-sm text-white">
                {orgs.map((o) => <option key={o.id} value={o.id} className="text-slate-900">{o.name}</option>)}
              </select>
              <button className="rounded-lg border border-white/10 px-2 text-xs text-slate-300 hover:bg-white/10">Ir</button>
            </div>
          </form>
        ) : (
          <div className="hidden rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 lg:block">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Organização</div>
            <div className="truncate text-sm font-medium text-white">{ctx.orgName}</div>
          </div>
        )}

        <SideNav isAdmin={ctx.isPlatformAdmin} pending={pending} />

        <div className="mt-auto hidden items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-2.5 lg:flex">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">{initials}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-white">{ctx.userName ?? "Você"}</div>
            <div className="truncate text-xs text-slate-500">{ctx.email}</div>
          </div>
          <form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }}>
            <button className="text-xs text-slate-400 hover:text-white" title="Sair">Sair</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-[1280px]">{children}</div>
      </main>
    </div>
  );
}
