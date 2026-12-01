import { and, eq, isNull } from "drizzle-orm";
import type { DB } from "@/db";
import { companies, invoices, sefazSync } from "@/db/schema";
import { ambienteAtual, consultarDistDFe, type Ambiente } from "@/lib/sefaz/distdfe";
import { manifestarCiencia } from "@/lib/sefaz/manifestacao";
import { loadCompanyCertificate } from "./certificates";
import { importNfe } from "./invoices";
import { audit } from "@/lib/audit";

export type SyncOutcome = {
  companyId: string;
  status: "ok" | "aguardar" | "sem_certificado" | "sem_uf" | "erro";
  message: string;
  imported: number;
  manifested: number;
};

const HOUR = 3600_000;

/**
 * Busca as NF-e de entrada de uma empresa na SEFAZ e manifesta "Ciência da Operação"
 * nos resumos, para que o XML completo (com vencimentos) chegue na próxima consulta.
 */
export async function syncCompany(
  db: DB,
  orgId: string,
  companyId: string,
  opts: { amb?: Ambiente; force?: boolean; maxLoops?: number; now?: Date } = {},
): Promise<SyncOutcome> {
  const amb = opts.amb ?? ambienteAtual();
  const now = opts.now ?? new Date();
  const [company] = await db.select().from(companies).where(and(eq(companies.orgId, orgId), eq(companies.id, companyId)));
  if (!company) throw new Error("Empresa não encontrada");
  const base = { companyId, imported: 0, manifested: 0 };
  if (!company.uf) return { ...base, status: "sem_uf", message: "Informe a UF da empresa." };

  let [state] = await db.select().from(sefazSync).where(eq(sefazSync.companyId, companyId));
  if (!state) [state] = await db.insert(sefazSync).values({ companyId, orgId }).returning();
  if (!opts.force && state.nextAllowedAt && state.nextAllowedAt > now) {
    return { ...base, status: "aguardar", message: `A SEFAZ só aceita nova consulta depois de ${state.nextAllowedAt.toISOString()}.` };
  }

  const cert = await loadCompanyCertificate(db, orgId, companyId);
  if (!cert) return { ...base, status: "sem_certificado", message: "Envie o certificado A1 desta empresa." };
  const cnpj = company.cnpj ?? cert.cnpj;

  let ultNSU = state.lastNsu;
  let imported = 0;
  let manifested = 0;
  let status: SyncOutcome["status"] = "ok";
  let message = "";
  let nextAllowedAt: Date | null = null;
  let maxNSU = state.maxNsu;

  try {
    for (let i = 0; i < (opts.maxLoops ?? 20); i++) {
      const r = await consultarDistDFe({ cert, amb, uf: company.uf, cnpj, ultNSU });
      message = `${r.cStat} ${r.xMotivo}`;
      if (r.cStat === "656") {
        status = "aguardar";
        nextAllowedAt = new Date(now.getTime() + HOUR);
        break;
      }
      if (r.cStat === "137") {
        if (r.ultNSU) ultNSU = r.ultNSU;
        nextAllowedAt = new Date(now.getTime() + HOUR);
        break;
      }
      if (r.cStat !== "138") {
        status = "erro";
        break;
      }
      for (const d of r.docs) {
        if (d.schema.startsWith("resNFe") || d.schema.startsWith("procNFe")) {
          const res = await importNfe(db, orgId, d.xml, { source: "sefaz", companyId });
          if (res.status === "importada" || res.status === "atualizada") imported++;
        }
      }
      ultNSU = r.ultNSU;
      maxNSU = r.maxNSU;
      if (r.ultNSU === r.maxNSU) {
        nextAllowedAt = new Date(now.getTime() + HOUR);
        break;
      }
    }

    // Manifesta ciência nos resumos ainda não manifestados.
    const pend = await db
      .select({ id: invoices.id, key: invoices.accessKey })
      .from(invoices)
      .where(and(eq(invoices.orgId, orgId), eq(invoices.companyId, companyId), eq(invoices.kind, "resumo"), isNull(invoices.manifestedAt)));
    for (const inv of pend.slice(0, 20)) {
      if (!inv.key) continue;
      const m = await manifestarCiencia({ cert, amb, cnpj, chave: inv.key });
      if (m.ok) {
        manifested++;
        await db.update(invoices).set({ manifestedAt: new Date() }).where(eq(invoices.id, inv.id));
      }
    }
  } catch (err) {
    status = "erro";
    message = err instanceof Error ? err.message : String(err);
  }

  await db
    .update(sefazSync)
    .set({ lastNsu: ultNSU, maxNsu: maxNSU, lastRunAt: now, nextAllowedAt, lastStatus: status, lastMessage: message.slice(0, 500) })
    .where(eq(sefazSync.companyId, companyId));
  await audit({ orgId, action: "sefaz.sync", detail: `${company.name}: ${status} ${message} (+${imported})` });
  return { companyId, status, message, imported, manifested };
}
