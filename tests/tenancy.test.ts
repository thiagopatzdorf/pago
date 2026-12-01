import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import * as schema from "@/db/schema";
import { importNfe } from "@/lib/services/invoices";
import { importSheetRows, listPayables, markPaid } from "@/lib/services/payables";
import { dashboard } from "@/lib/services/dashboard";
import { loadCompanyCertificate } from "@/lib/services/certificates";
import { encryptForOrg } from "@/lib/crypto";
import { CNPJ_DEST, nfeXml, resNfeXml } from "./fixtures/nfe";

const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

d("segregação entre organizações (Postgres)", () => {
  const client = url ? postgres(url, { max: 2, onnotice: () => {} }) : (null as never);
  const db = url ? drizzle({ client, schema }) : (null as never);
  let orgA: string, orgB: string, compA: string, compB: string;

  beforeAll(async () => {
    process.env.PAGO_MASTER_KEY = randomBytes(32).toString("base64");
    await db.execute(sql`truncate "organization", "user" cascade`);
    [{ id: orgA }] = await db.insert(schema.organizations).values({ name: "A" }).returning();
    [{ id: orgB }] = await db.insert(schema.organizations).values({ name: "B" }).returning();
    // Mesmo CNPJ cadastrado nas duas organizações: os dados não podem se misturar.
    [{ id: compA }] = await db.insert(schema.companies).values({ orgId: orgA, name: "ALFA COMERCIO", cnpj: CNPJ_DEST, uf: "SP" }).returning();
    [{ id: compB }] = await db.insert(schema.companies).values({ orgId: orgB, name: "ALFA COMERCIO", cnpj: CNPJ_DEST, uf: "SP" }).returning();
  });

  afterAll(async () => {
    await client?.end();
  });

  it("importa NF-e só na organização que importou", async () => {
    const r = await importNfe(db, orgA, nfeXml(), { source: "upload" });
    expect(r.status).toBe("importada");
    expect(await listPayables(db, orgA, { situacao: "todas" })).toHaveLength(2);
    expect(await listPayables(db, orgB, { situacao: "todas" })).toHaveLength(0);
    const again = await importNfe(db, orgA, nfeXml(), { source: "upload" });
    expect(again.status).toBe("duplicada");
  });

  it("resumo da SEFAZ vira conta provisória e é trocado pelo XML completo", async () => {
    const r1 = await importNfe(db, orgB, resNfeXml, { source: "sefaz", companyId: compB });
    expect(r1.status).toBe("importada");
    let rows = await listPayables(db, orgB, { situacao: "todas" });
    expect(rows).toHaveLength(1);
    expect(rows[0].dueDate).toBeNull();
    const r2 = await importNfe(db, orgB, nfeXml(), { source: "sefaz", companyId: compB });
    expect(r2.status).toBe("atualizada");
    rows = await listPayables(db, orgB, { situacao: "todas" });
    expect(rows.map((r) => r.installment).sort()).toEqual(["001", "002"]);
  });

  it("não paga conta de outra organização", async () => {
    const [rowA] = await listPayables(db, orgA, { situacao: "todas" });
    expect(await markPaid(db, orgB, rowA.id)).toBe(false);
    expect(await markPaid(db, orgA, rowA.id)).toBe(true);
  });

  it("importa planilha sem duplicar e o painel soma por organização", async () => {
    const rows = [
      { line: 3, company: "EPSILON COMERCIO", supplier: "FORNECEDORA EXEMPLO", description: "PRODUTOS", document: "12346", kind: "imposto" as const, issuedAt: "2026-11-05", amount: 2000.5, dueDate: "2026-12-07", paid: false, terms: "30DD" },
    ];
    expect(await importSheetRows(db, orgA, rows, null)).toEqual({ created: 1, skipped: 0 });
    expect(await importSheetRows(db, orgA, rows, null)).toEqual({ created: 0, skipped: 1 });
    const dashA = await dashboard(db, orgA, "2026-12-01");
    const dashB = await dashboard(db, orgB, "2026-12-01");
    // Parcela 001 foi paga no teste anterior e a 002 vence em janeiro: na semana só sobra a da planilha.
    expect(Number(dashA.totals.semana)).toBeCloseTo(2000.5, 2);
    expect(dashA.byCompany.map((c) => c.name).sort()).toEqual(["ALFA COMERCIO", "EPSILON COMERCIO"]);
    expect(dashB.byCompany.map((c) => c.name)).toEqual(["ALFA COMERCIO"]);
  });

  it("certificado de uma organização não abre em outra", async () => {
    await db.insert(schema.certificates).values({
      companyId: compA,
      orgId: orgA,
      pfxEncrypted: encryptForOrg(orgA, Buffer.from("pfx")),
      passwordEncrypted: encryptForOrg(orgA, "x"),
      subject: "CN=teste",
      cnpj: CNPJ_DEST,
      notAfter: new Date(Date.now() + 86400_000),
    });
    // Tentativa de ler o certificado da empresa A a partir da organização B: nada é devolvido.
    expect(await loadCompanyCertificate(db, orgB, compA)).toBeNull();
  });
});
