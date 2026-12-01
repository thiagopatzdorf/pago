import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { companies } from "@/db/schema";
import { requireOrg } from "@/lib/session";
import { createPayableAction } from "@/app/actions/payables";

export default async function NovaContaPage() {
  const ctx = await requireOrg();
  const comps = await db.select({ id: companies.id, name: companies.name }).from(companies).where(eq(companies.orgId, ctx.orgId)).orderBy(companies.name);
  if (comps.length === 0) redirect("/empresas");
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-xl font-semibold">Nova conta a pagar</h1>
      <form
        action={async (fd) => {
          "use server";
          await createPayableAction(fd);
          redirect("/contas");
        }}
        className="card grid grid-cols-2 gap-3"
      >
        <div className="col-span-2 sm:col-span-1">
          <label className="label">Empresa</label>
          <select name="companyId" required className="input w-full">
            {comps.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="label">Fornecedor</label>
          <input name="supplierName" required className="input w-full" />
        </div>
        <div className="col-span-2">
          <label className="label">Item</label>
          <input name="description" className="input w-full" placeholder="Ex.: MERCADORIAS" />
        </div>
        <div>
          <label className="label">Nota fiscal</label>
          <input name="document" className="input w-full" />
        </div>
        <div>
          <label className="label">Tipo</label>
          <select name="kind" className="input w-full" defaultValue="boleto">
            <option value="boleto">Boleto</option>
            <option value="imposto">Imposto</option>
            <option value="pix">PIX</option>
            <option value="transferencia">Transferência</option>
            <option value="outro">Outro</option>
          </select>
        </div>
        <div>
          <label className="label">Emissão</label>
          <input type="date" name="issuedAt" className="input w-full" />
        </div>
        <div>
          <label className="label">Vencimento</label>
          <input type="date" name="dueDate" required className="input w-full" />
        </div>
        <div>
          <label className="label">Valor (R$)</label>
          <input name="amount" required inputMode="decimal" placeholder="1.234,56" className="input w-full" />
        </div>
        <div>
          <label className="label">Prazo</label>
          <input name="terms" placeholder="30DD" className="input w-full" />
        </div>
        <div className="col-span-2">
          <label className="label">Linha digitável (opcional)</label>
          <input name="digitableLine" className="input w-full font-mono text-xs" />
        </div>
        <div className="col-span-2 flex justify-end">
          <button className="btn">Salvar</button>
        </div>
      </form>
    </div>
  );
}
