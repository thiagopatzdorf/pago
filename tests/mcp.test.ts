import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import * as schema from "@/db/schema";
import { createApiToken, resolveApiToken } from "@/lib/api-tokens";
import { handleRpc } from "@/lib/mcp";

const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

d("servidor MCP", () => {
  const client = url ? postgres(url, { max: 2, onnotice: () => {} }) : (null as never);
  const db = url ? drizzle({ client, schema }) : (null as never);
  let tokenA: string, tokenB: string;

  beforeAll(async () => {
    await db.execute(sql`truncate "organization", "user" cascade`);
    await db.insert(schema.users).values([
      { id: "ua", email: "a@x.com", status: "approved" },
      { id: "ub", email: "b@x.com", status: "approved" },
    ]);
    const [a] = await db.insert(schema.organizations).values({ name: "A" }).returning();
    const [b] = await db.insert(schema.organizations).values({ name: "B" }).returning();
    await db.insert(schema.memberships).values([
      { orgId: a.id, userId: "ua", role: "owner" },
      { orgId: b.id, userId: "ub", role: "member" },
    ]);
    await db.insert(schema.companies).values({ orgId: a.id, name: "ALFA COMERCIO", cnpj: "11222333000181", uf: "SP" });
    tokenA = await createApiToken(db, { orgId: a.id, userId: "ua", name: "t" });
    tokenB = await createApiToken(db, { orgId: b.id, userId: "ub", name: "t" });
  });
  afterAll(async () => client?.end());

  it("recusa chave inválida", async () => {
    expect(await resolveApiToken(db, "pago_nada")).toBeNull();
    expect(await resolveApiToken(db, null)).toBeNull();
  });

  it("initialize e tools/list", async () => {
    const ctx = (await resolveApiToken(db, tokenA))!;
    const init = (await handleRpc(db, ctx, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })) as { result: { protocolVersion: string } };
    expect(init.result.protocolVersion).toBe("2025-06-18");
    const list = (await handleRpc(db, ctx, { jsonrpc: "2.0", id: 2, method: "tools/list" })) as { result: { tools: { name: string }[] } };
    expect(list.result.tools.map((t) => t.name)).toContain("criar_conta");
    expect(await handleRpc(db, ctx, { jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
  });

  it("cria e lista conta só na organização da chave", async () => {
    const ctxA = (await resolveApiToken(db, tokenA))!;
    const ctxB = (await resolveApiToken(db, tokenB))!;
    const call = (ctx: typeof ctxA, name: string, args: object) =>
      handleRpc(db, ctx, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name, arguments: args } }) as Promise<{ result: { isError: boolean; structuredContent: Record<string, unknown> } }>;
    const created = await call(ctxA, "criar_conta", { empresa: "alfa", fornecedor: "Fornecedora", valor: "1.234,56", vencimento: "10/12/2026" });
    expect(created.result.isError).toBe(false);
    const listA = await call(ctxA, "listar_contas", { situacao: "todas" });
    expect(listA.result.structuredContent.quantidade).toBe(1);
    const listB = await call(ctxB, "listar_contas", { situacao: "todas" });
    expect(listB.result.structuredContent.quantidade).toBe(0);
    // Membro sem papel de admin não cria empresa.
    const denied = await call(ctxB, "criar_empresa", { nome: "X" });
    expect(denied.result.isError).toBe(true);
    // B não acha a empresa de A.
    const cross = await call(ctxB, "criar_conta", { empresa: "ALFA COMERCIO", fornecedor: "F", valor: "1", vencimento: "2026-12-10" });
    expect(cross.result.isError).toBe(true);
  });
});
