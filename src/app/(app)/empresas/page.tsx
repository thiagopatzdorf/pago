import { eq } from "drizzle-orm";
import { db } from "@/db";
import { certificates, companies, sefazSync } from "@/db/schema";
import { requireOrg } from "@/lib/session";
import { formatCnpj, formatDate } from "@/lib/format";
import { deleteCertificateAction, saveCompanyAction, syncCompanyAction, uploadCertificateAction } from "@/app/actions/org";

const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

export default async function EmpresasPage() {
  const ctx = await requireOrg();
  const isAdmin = ctx.role !== "member";
  const rows = await db
    .select({
      c: companies,
      certCnpj: certificates.cnpj,
      certNotAfter: certificates.notAfter,
      lastRunAt: sefazSync.lastRunAt,
      lastStatus: sefazSync.lastStatus,
      lastMessage: sefazSync.lastMessage,
      nextAllowedAt: sefazSync.nextAllowedAt,
    })
    .from(companies)
    .leftJoin(certificates, eq(certificates.companyId, companies.id))
    .leftJoin(sefazSync, eq(sefazSync.companyId, companies.id))
    .where(eq(companies.orgId, ctx.orgId))
    .orderBy(companies.name);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Empresas</h1>
      <p className="text-sm text-slate-600">
        Cada empresa (CNPJ) da organização <strong>{ctx.orgName}</strong>. O certificado A1 fica cifrado com uma chave exclusiva desta
        organização e só é usado para falar com a SEFAZ. Nenhuma outra organização tem acesso a ele.
      </p>

      {isAdmin && (
        <form action={saveCompanyAction} className="card flex flex-wrap items-end gap-2">
          <div className="flex-1">
            <label className="label">Nome</label>
            <input name="name" required className="input w-full" placeholder="ALFA COMERCIO" />
          </div>
          <div>
            <label className="label">CNPJ</label>
            <input name="cnpj" className="input" placeholder="00.000.000/0000-00" />
          </div>
          <div>
            <label className="label">UF</label>
            <select name="uf" className="input" defaultValue="">
              <option value="">—</option>
              {UFS.map((u) => <option key={u}>{u}</option>)}
            </select>
          </div>
          <button className="btn">Adicionar empresa</button>
        </form>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {rows.map(({ c, certCnpj, certNotAfter, lastRunAt, lastStatus, lastMessage, nextAllowedAt }) => {
          const expiring = certNotAfter && certNotAfter.getTime() - Date.now() < 30 * 86400_000;
          return (
            <section key={c.id} className="card space-y-3">
              {isAdmin ? (
                <form action={saveCompanyAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={c.id} />
                  <input name="name" defaultValue={c.name} className="input flex-1 font-semibold" />
                  <input name="cnpj" defaultValue={formatCnpj(c.cnpj)} placeholder="CNPJ" className="input w-44" />
                  <select name="uf" defaultValue={c.uf ?? ""} className="input w-20">
                    <option value="">UF</option>
                    {UFS.map((u) => <option key={u}>{u}</option>)}
                  </select>
                  <button className="btn-ghost">Salvar</button>
                </form>
              ) : (
                <div>
                  <h2 className="font-semibold">{c.name}</h2>
                  <p className="text-sm text-slate-500">{formatCnpj(c.cnpj) || "CNPJ não informado"} · {c.uf ?? "UF?"}</p>
                </div>
              )}

              <div className="rounded-md bg-slate-50 p-3 text-sm">
                <div className="label">Certificado A1</div>
                {certCnpj ? (
                  <p>
                    CNPJ {formatCnpj(certCnpj)} · válido até{" "}
                    <span className={expiring ? "font-semibold text-red-700" : ""}>{formatDate(certNotAfter!.toISOString())}</span>
                  </p>
                ) : (
                  <p className="text-slate-500">Nenhum certificado enviado.</p>
                )}
                {isAdmin && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <form action={uploadCertificateAction} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="companyId" value={c.id} />
                      <input type="file" name="pfx" accept=".pfx,.p12" required className="text-xs" />
                      <input type="password" name="password" required placeholder="Senha" autoComplete="off" className="input w-28 py-1" />
                      <button className="btn py-1 text-xs">{certCnpj ? "Trocar" : "Enviar"}</button>
                    </form>
                    {certCnpj && (
                      <form action={deleteCertificateAction}>
                        <input type="hidden" name="companyId" value={c.id} />
                        <button className="btn-danger py-1 text-xs">Remover</button>
                      </form>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="text-slate-500">
                  SEFAZ:{" "}
                  {lastRunAt ? (
                    <>
                      {lastStatus} em {lastRunAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                      {lastMessage ? ` · ${lastMessage}` : ""}
                      {nextAllowedAt && nextAllowedAt > new Date()
                        ? ` · próxima às ${nextAllowedAt.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}`
                        : ""}
                    </>
                  ) : (
                    "nunca consultada"
                  )}
                </div>
                {certCnpj && (
                  <form action={syncCompanyAction}>
                    <input type="hidden" name="companyId" value={c.id} />
                    <button className="btn-ghost py-1 text-xs">Buscar notas</button>
                  </form>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {rows.length === 0 && <p className="text-sm text-slate-500">Nenhuma empresa ainda.</p>}
    </div>
  );
}
