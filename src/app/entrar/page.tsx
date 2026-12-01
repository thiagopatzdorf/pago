import { redirect } from "next/navigation";
import { auth, signIn } from "@/auth";
import { Logo } from "@/components/logo";
import { IconCheck, IconGoogle } from "@/components/icons";

export const metadata = { title: "Entrar" };

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await auth();
  if (session?.user) redirect("/painel");
  const { error } = await searchParams;
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink-950 p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_30%_20%,rgba(16,185,129,0.25),transparent)]" />
        <a href="/" className="relative"><Logo dark className="text-xl" /></a>
        <div className="relative mt-auto">
          <h2 className="text-3xl font-bold leading-tight tracking-tight">Todas as contas de todos<br />os seus CNPJs, num lugar só.</h2>
          <ul className="mt-6 space-y-2 text-slate-300">
            {["NF-e de fornecedores direto da SEFAZ", "Boletos lidos do PDF", "Painel consolidado de até 20 empresas", "MCP para o seu agente de IA"].map((t) => (
              <li key={t} className="flex items-center gap-2"><IconCheck className="h-4 w-4 text-emerald-400" /> {t}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <a href="/" className="lg:hidden"><Logo className="text-xl" /></a>
          <h1 className="mt-8 text-2xl font-semibold tracking-tight lg:mt-0">Entrar no Pagô</h1>
          <p className="mt-1 text-sm text-slate-500">Use a sua conta Google. Novos acessos são aprovados por um administrador.</p>
          {error && (
            <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Não foi possível entrar ({error}). Tente de novo.</p>
          )}
          <form
            className="mt-6"
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/painel" });
            }}
          >
            <button className="flex w-full items-center justify-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-sm transition hover:bg-slate-50">
              <IconGoogle className="h-5 w-5" /> Continuar com Google
            </button>
          </form>
          <p className="mt-8 text-xs text-slate-400">
            Código aberto · <a className="underline" href="https://github.com/thiagopatzdorf/pago">GitHub</a>
          </p>
        </div>
      </div>
    </main>
  );
}
