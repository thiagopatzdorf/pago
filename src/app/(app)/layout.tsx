import Link from "next/link";
import { signOut } from "@/auth";
import { listMyOrgs, requireOrg } from "@/lib/session";
import { switchOrgAction } from "@/app/actions/org";
import { Logo } from "@/components/logo";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/", label: "Painel" },
  { href: "/contas", label: "Contas a pagar" },
  { href: "/importar", label: "Importar" },
  { href: "/empresas", label: "Empresas" },
  { href: "/organizacao", label: "Organização" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireOrg();
  const orgs = await listMyOrgs(ctx.userId);
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3">
          <Link href="/"><Logo className="text-2xl" /></Link>
          <nav className="flex flex-wrap gap-1 text-sm">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded px-2 py-1 text-slate-700 hover:bg-slate-100">
                {n.label}
              </Link>
            ))}
            {ctx.isPlatformAdmin && (
              <Link href="/admin" className="rounded px-2 py-1 text-amber-700 hover:bg-amber-50">Admin</Link>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm">
            {orgs.length > 1 ? (
              <form action={switchOrgAction} className="flex gap-1">
                <select name="orgId" defaultValue={ctx.orgId} className="input py-1">
                  {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
                <button className="btn-ghost py-1">Trocar</button>
              </form>
            ) : (
              <span className="font-medium text-slate-700">{ctx.orgName}</span>
            )}
            <span className="hidden text-slate-400 sm:inline">·</span>
            <span className="hidden text-slate-500 sm:inline">{ctx.email}</span>
            <form action={async () => { "use server"; await signOut({ redirectTo: "/entrar" }); }}>
              <button className="text-slate-500 underline">Sair</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
