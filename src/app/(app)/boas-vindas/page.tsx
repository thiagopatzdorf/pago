import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { db } from "@/db";
import { companies } from "@/db/schema";
import { requireOrg } from "@/lib/session";
import { bulkCompaniesAction } from "@/app/actions/org";
import { IconFile, IconPlug, IconUpload, IconBuilding } from "@/components/icons";
import { CompaniesForm } from "./companies-form";

export const metadata = { title: "Boas-vindas" };

export default async function BoasVindasPage({ searchParams }: { searchParams: Promise<{ n?: string; etapa?: string; erros?: string }> }) {
  const ctx = await requireOrg();
  const sp = await searchParams;
  const [{ total }] = await db.select({ total: count() }).from(companies).where(eq(companies.orgId, ctx.orgId));
  const step = sp.etapa === "2" || (total > 0 && !sp.n) ? 2 : 1;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <div className="eyebrow">Passo {step + 1} de 3</div>
        <h1 className="page-title mt-1">{step === 1 ? "Suas empresas" : "Traga o que você já tem"}</h1>
        <p className="page-sub">{step === 1 ? "Preencha os CNPJs que o Pagô vai acompanhar." : `${total} empresa(s) cadastrada(s). Agora escolha por onde começar.`}</p>
      </div>

      {sp.erros && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Alguns itens não foram salvos: {sp.erros}</p>}

      {step === 1 ? (
        <div className="card">
          <CompaniesForm initial={Number(sp.n ?? 1)} action={bulkCompaniesAction} />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { href: "/importar", icon: IconUpload, title: "Importar a planilha", text: "A planilha de contas a pagar de hoje, em .xlsx ou .csv." },
            { href: "/importar", icon: IconFile, title: "Importar XML de NF-e", text: "As notas dos fornecedores viram contas com os vencimentos." },
            { href: "/empresas", icon: IconBuilding, title: "Ligar a SEFAZ", text: "Envie o certificado A1 e as notas chegam sozinhas." },
            { href: "/integracoes", icon: IconPlug, title: "Conectar o seu agente (MCP)", text: "Deixe o Claude ou o Cursor cadastrarem tudo por você." },
          ].map(({ href, icon: Icon, title, text }) => (
            <Link key={title} href={href} className="card flex gap-4 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-5 w-5" /></span>
              <span><span className="block font-semibold">{title}</span><span className="text-sm text-slate-500">{text}</span></span>
            </Link>
          ))}
          <div className="sm:col-span-2 flex justify-end">
            <Link href="/painel" className="btn-dark">Ir para o painel</Link>
          </div>
        </div>
      )}
    </div>
  );
}
