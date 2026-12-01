"use client";

import { useState } from "react";

const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

const maskCnpj = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
};

export function CompaniesForm({ initial, action }: { initial: number; action: (fd: FormData) => Promise<void> }) {
  const [n, setN] = useState(Math.max(1, Math.min(20, initial || 1)));
  const [cnpjs, setCnpjs] = useState<string[]>(Array(20).fill(""));
  return (
    <form action={action} className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm font-medium text-slate-700" htmlFor="qtd">Quantos CNPJs?</label>
        <input id="qtd" type="range" min={1} max={20} value={n} onChange={(e) => setN(Number(e.target.value))} className="w-48 accent-emerald-600" />
        <span className="rounded-md bg-brand-50 px-2 py-0.5 text-sm font-semibold tabular-nums text-brand-700">{n}</span>
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200">
        <div className="hidden grid-cols-[32px_1fr_200px_90px] gap-2 bg-slate-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 sm:grid">
          <span>#</span><span>Nome da empresa</span><span>CNPJ</span><span>UF</span>
        </div>
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className="grid grid-cols-1 gap-2 border-t border-slate-100 px-3 py-2 sm:grid-cols-[32px_1fr_200px_90px] sm:items-center">
            <span className="hidden text-xs text-slate-400 sm:block">{i + 1}</span>
            <input name="name" placeholder={`Empresa ${i + 1}`} className="input" required={i === 0} />
            <input
              name="cnpj"
              placeholder="00.000.000/0000-00"
              inputMode="numeric"
              className="input font-mono"
              value={cnpjs[i]}
              onChange={(e) => setCnpjs((c) => c.map((x, j) => (j === i ? maskCnpj(e.target.value) : x)))}
            />
            <select name="uf" className="input" defaultValue="">
              <option value="">UF</option>
              {UFS.map((u) => <option key={u}>{u}</option>)}
            </select>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-500">O CNPJ e a UF podem ficar para depois. Eles só são necessários para buscar notas na SEFAZ.</p>
      <div className="flex justify-end gap-2">
        <a href="/boas-vindas?etapa=2" className="btn-ghost">Pular</a>
        <button className="btn">Salvar empresas</button>
      </div>
    </form>
  );
}
