"use client";

import { useActionState } from "react";
import { importBoletoPdfAction, importNfeAction, importSheetAction, type ImportState } from "@/app/actions/imports";

function Result({ state }: { state: ImportState }) {
  if (!state) return null;
  return (
    <ul className={`mt-3 space-y-1 rounded-md p-3 text-sm ${state.ok ? "bg-slate-50" : "bg-red-50 text-red-800"}`}>
      {state.messages.map((m, i) => <li key={i}>{m}</li>)}
    </ul>
  );
}

function Uploader({
  title, hint, accept, multiple, name, action,
}: {
  title: string; hint: React.ReactNode; accept: string; multiple?: boolean; name: string;
  action: (prev: ImportState, fd: FormData) => Promise<ImportState>;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <section className="card">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-slate-600">{hint}</p>
      <form action={formAction} className="mt-3 flex flex-wrap items-center gap-2">
        <input type="file" name={name} accept={accept} multiple={multiple} required className="text-sm" />
        <button className="btn" disabled={pending}>{pending ? "Importando…" : "Importar"}</button>
      </form>
      <Result state={state} />
    </section>
  );
}

export function ImportForms() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Uploader
        title="Planilha atual"
        hint={<>Arquivo .xlsx ou .csv com as colunas EMPRESA, FORNECEDOR, ITEM, NOTA FISCAL, EMISSÃO, VALOR, VENCIMENTO, SITUAÇÃO e PRAZO. Empresas e fornecedores novos são criados pelo nome. Linhas repetidas são ignoradas.</>}
        accept=".xlsx,.csv"
        name="file"
        action={importSheetAction}
      />
      <Uploader
        title="XML de NF-e de fornecedores"
        hint={<>Um ou vários XML. A empresa é achada pelo CNPJ destinatário da nota; cada duplicata vira uma conta com o vencimento da nota.</>}
        accept=".xml"
        multiple
        name="files"
        action={importNfeAction}
      />
      <Uploader
        title="PDF de boletos"
        hint={<>O Pagô lê a linha digitável do PDF e liga à conta aberta de mesmo valor e vencimento.</>}
        accept="application/pdf"
        multiple
        name="files"
        action={importBoletoPdfAction}
      />
      <section className="card">
        <h2 className="font-semibold">Direto da SEFAZ</h2>
        <p className="mt-1 text-sm text-slate-600">
          Com o certificado A1 da empresa cadastrado em <a className="underline" href="/empresas">Empresas</a>, o Pagô consulta
          as NF-e emitidas contra o seu CNPJ (NFeDistribuicaoDFe), manifesta a ciência da operação e importa o XML completo com os
          vencimentos. Roda sozinho de hora em hora, ou pelo botão “Buscar notas” de cada empresa.
        </p>
      </section>
    </div>
  );
}
