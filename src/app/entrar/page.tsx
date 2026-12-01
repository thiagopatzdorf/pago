import { redirect } from "next/navigation";
import { auth, signIn } from "@/auth";
import { Logo } from "@/components/logo";

export default async function EntrarPage() {
  const session = await auth();
  if (session?.user) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm text-center">
        <Logo className="text-4xl" />
        <p className="mt-2 text-sm text-slate-600">Contas a pagar de todas as suas empresas num lugar só.</p>
        <form
          className="mt-6"
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/" });
          }}
        >
          <button className="btn w-full justify-center py-2">Entrar com Google</button>
        </form>
        <p className="mt-4 text-xs text-slate-500">
          Novos acessos ficam pendentes até um administrador aprovar.
        </p>
        <p className="mt-6 text-xs text-slate-400">
          Código aberto · grátis para uso não comercial ·{" "}
          <a className="underline" href="https://github.com/thiagopatzdorf/pago">
            código no GitHub
          </a>
        </p>
      </div>
    </main>
  );
}
