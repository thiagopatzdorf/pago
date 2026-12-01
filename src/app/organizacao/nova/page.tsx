import { requireApprovedUser } from "@/lib/session";
import { createOrgAction } from "@/app/actions/org";
import { Logo } from "@/components/logo";

export default async function NovaOrgPage() {
  await requireApprovedUser();
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-md">
        <Logo className="text-3xl" />
        <h1 className="mt-4 text-lg font-semibold">Crie sua organização</h1>
        <p className="mt-1 text-sm text-slate-600">
          A organização agrupa suas empresas (CNPJs), contas e certificados. Nada dela é visível para outras organizações.
          Se alguém já convidou você, peça para o administrador reenviar o convite para o seu e-mail.
        </p>
        <form action={createOrgAction} className="mt-4 flex gap-2">
          <input name="name" required minLength={2} placeholder="Ex.: Minha Holding" className="input flex-1" />
          <button className="btn">Criar</button>
        </form>
      </div>
    </main>
  );
}
