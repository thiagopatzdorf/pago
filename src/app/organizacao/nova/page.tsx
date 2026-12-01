import { requireApprovedUser } from "@/lib/session";
import { createOrgAction } from "@/app/actions/org";
import { Logo } from "@/components/logo";

export const metadata = { title: "Criar organização" };

export default async function NovaOrgPage() {
  const user = await requireApprovedUser();
  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(60%_40%_at_50%_0%,rgba(16,185,129,0.12),transparent)] p-6">
      <div className="w-full max-w-lg">
        <Logo className="text-xl" />
        <div className="card mt-6 p-8">
          <div className="eyebrow">Passo 1 de 3</div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Olá{user.name ? `, ${user.name.split(" ")[0]}` : ""}! Vamos começar.</h1>
          <p className="mt-1 text-sm text-slate-500">
            A organização guarda suas empresas, contas e certificados. Nada dela aparece para outras organizações.
          </p>
          <form action={createOrgAction} className="mt-6 space-y-5">
            <div>
              <label className="label" htmlFor="name">Nome da organização</label>
              <input id="name" name="name" required minLength={2} placeholder="Ex.: Grupo Exemplo" className="input w-full" />
            </div>
            <div>
              <label className="label" htmlFor="cnpjs">Quantos CNPJs você tem?</label>
              <select id="cnpjs" name="cnpjs" defaultValue="1" className="input w-full">
                {Array.from({ length: 21 }, (_, i) => (
                  <option key={i} value={i}>{i === 0 ? "Nenhum por enquanto" : i === 20 ? "20 ou mais" : `${i} ${i === 1 ? "CNPJ" : "CNPJs"}`}</option>
                ))}
              </select>
            </div>
            <button className="btn w-full py-2.5">Continuar</button>
          </form>
        </div>
        <p className="mt-4 text-center text-xs text-slate-400">Alguém já convidou você? Peça para reenviar o convite para o seu e-mail.</p>
      </div>
    </main>
  );
}
