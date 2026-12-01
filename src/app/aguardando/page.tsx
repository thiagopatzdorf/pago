import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { Logo } from "@/components/logo";

export default async function AguardandoPage({ searchParams }: { searchParams: Promise<{ bloqueado?: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/entrar");
  if (session.user.status === "approved") redirect("/painel");
  const blocked = (await searchParams).bloqueado || session.user.status === "blocked";
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-md text-center">
        <Logo className="text-3xl" />
        <h1 className="mt-4 text-lg font-semibold">{blocked ? "Acesso bloqueado" : "Cadastro recebido"}</h1>
        <p className="mt-2 text-sm text-slate-600">
          {blocked
            ? "Seu acesso foi bloqueado por um administrador."
            : `Olá, ${session.user.name ?? session.user.email}. Seu acesso está aguardando aprovação de um administrador. Volte daqui a pouco.`}
        </p>
        <form
          className="mt-6"
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/entrar" });
          }}
        >
          <button className="btn-ghost">Sair</button>
        </form>
      </div>
    </main>
  );
}
