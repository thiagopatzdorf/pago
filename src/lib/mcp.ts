import { and, eq, ilike } from "drizzle-orm";
import type { DB } from "@/db";
import { companies, suppliers } from "@/db/schema";
import { dashboard } from "@/lib/services/dashboard";
import { createPayable, importSheetRows, listPayables, markPaid, updatePayable, type PayableFilter } from "@/lib/services/payables";
import { importNfe } from "@/lib/services/invoices";
import { upsertSupplier } from "@/lib/services/suppliers";
import { parseSpreadsheet } from "@/lib/spreadsheet";
import { parseBoleto } from "@/lib/boleto";
import { isValidCnpj, onlyDigits, parseDateBr, parseMoney } from "@/lib/format";
import { audit } from "@/lib/audit";
import type { TokenContext } from "@/lib/api-tokens";

/**
 * Servidor MCP do Pagô (transporte Streamable HTTP, sem estado, respostas em JSON).
 * Toda ferramenta roda no contexto da organização da chave de API.
 */

export const SERVER_INFO = { name: "pago", title: "Pagô · contas a pagar", version: "0.2.0" };
export const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  admin?: boolean;
  readOnly?: boolean;
  run: (db: DB, ctx: TokenContext, args: Record<string, unknown>) => Promise<unknown>;
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v));

async function companyByRef(db: DB, orgId: string, ref: string) {
  const digits = onlyDigits(ref);
  if (/^[0-9a-f-]{36}$/i.test(ref)) {
    const [c] = await db.select().from(companies).where(and(eq(companies.orgId, orgId), eq(companies.id, ref)));
    if (c) return c;
  }
  if (digits.length === 14) {
    const [c] = await db.select().from(companies).where(and(eq(companies.orgId, orgId), eq(companies.cnpj, digits)));
    if (c) return c;
  }
  const [c] = await db.select().from(companies).where(and(eq(companies.orgId, orgId), ilike(companies.name, ref)));
  if (c) return c;
  const like = await db.select().from(companies).where(and(eq(companies.orgId, orgId), ilike(companies.name, `%${ref}%`)));
  if (like.length === 1) return like[0];
  throw new Error(`Empresa "${ref}" não encontrada (ou mais de uma parecida). Use listar_empresas.`);
}

export const TOOLS: Tool[] = [
  {
    name: "resumo_painel",
    title: "Resumo do painel",
    description: "Totais consolidados de todas as empresas: vencidas, vence hoje, próximos 7 e 30 dias, em aberto e pago no mês, por empresa e por fornecedor.",
    inputSchema: { type: "object", properties: {} },
    readOnly: true,
    run: async (db, ctx) => dashboard(db, ctx.orgId),
  },
  {
    name: "listar_empresas",
    title: "Listar empresas",
    description: "Lista as empresas (CNPJs) da organização.",
    inputSchema: { type: "object", properties: {} },
    readOnly: true,
    run: async (db, ctx) =>
      db.select({ id: companies.id, nome: companies.name, cnpj: companies.cnpj, uf: companies.uf }).from(companies).where(eq(companies.orgId, ctx.orgId)).orderBy(companies.name),
  },
  {
    name: "criar_empresa",
    title: "Criar empresa",
    description: "Cadastra uma empresa (CNPJ) na organização.",
    inputSchema: {
      type: "object",
      properties: { nome: { type: "string" }, cnpj: { type: "string", description: "Opcional, com ou sem pontuação" }, uf: { type: "string", description: "Sigla, ex.: SP" } },
      required: ["nome"],
    },
    admin: true,
    run: async (db, ctx, a) => {
      const cnpj = onlyDigits(str(a.cnpj));
      if (cnpj && !isValidCnpj(cnpj)) throw new Error("CNPJ inválido");
      const [c] = await db.insert(companies).values({ orgId: ctx.orgId, name: str(a.nome), cnpj: cnpj || null, uf: str(a.uf).toUpperCase() || null }).returning();
      return { id: c.id, nome: c.name };
    },
  },
  {
    name: "listar_contas",
    title: "Listar contas a pagar",
    description: "Lista contas com filtros. situacao: abertas (padrão), vencidas, semana, mes, pagas ou todas. Datas em AAAA-MM-DD.",
    inputSchema: {
      type: "object",
      properties: {
        situacao: { type: "string", enum: ["abertas", "vencidas", "semana", "mes", "pagas", "todas"] },
        empresa: { type: "string", description: "Nome, CNPJ ou id da empresa" },
        busca: { type: "string", description: "Texto em fornecedor, nota, item ou empresa" },
        vencimento_de: { type: "string" },
        vencimento_ate: { type: "string" },
        limite: { type: "number", description: "Máximo de linhas (padrão 100)" },
      },
    },
    readOnly: true,
    run: async (db, ctx, a) => {
      const f: PayableFilter = {
        situacao: (str(a.situacao) || "abertas") as PayableFilter["situacao"],
        q: str(a.busca) || undefined,
        from: parseDateBr(a.vencimento_de) ?? undefined,
        to: parseDateBr(a.vencimento_ate) ?? undefined,
      };
      if (str(a.empresa)) f.companyId = (await companyByRef(db, ctx.orgId, str(a.empresa))).id;
      const rows = await listPayables(db, ctx.orgId, f);
      const lim = Math.min(Number(a.limite) || 100, 500);
      return {
        total: rows.reduce((s, r) => s + Number(r.amount), 0).toFixed(2),
        quantidade: rows.length,
        contas: rows.slice(0, lim).map((r) => ({
          id: r.id, empresa: r.companyName, fornecedor: r.supplierName, item: r.description, nota: r.document,
          parcela: r.installment, tipo: r.kind, emissao: r.issuedAt, vencimento: r.dueDate, valor: r.amount,
          prazo: r.terms, status: r.status, pago_em: r.paidAt, linha_digitavel: r.digitableLine,
        })),
      };
    },
  },
  {
    name: "criar_conta",
    title: "Criar conta a pagar",
    description: "Cadastra uma conta a pagar. Se vier linha_digitavel de boleto, o vencimento e o valor podem ser lidos dela.",
    inputSchema: {
      type: "object",
      properties: {
        empresa: { type: "string", description: "Nome, CNPJ ou id da empresa" },
        fornecedor: { type: "string" },
        valor: { type: "string", description: "Ex.: 1234.56 ou 1.234,56" },
        vencimento: { type: "string", description: "AAAA-MM-DD ou DD/MM/AAAA" },
        item: { type: "string" },
        nota: { type: "string" },
        tipo: { type: "string", enum: ["boleto", "imposto", "pix", "transferencia", "outro"] },
        emissao: { type: "string" },
        prazo: { type: "string", description: "Ex.: 30DD" },
        linha_digitavel: { type: "string" },
      },
      required: ["empresa", "fornecedor"],
    },
    run: async (db, ctx, a) => {
      const company = await companyByRef(db, ctx.orgId, str(a.empresa));
      const boleto = str(a.linha_digitavel) ? parseBoleto(str(a.linha_digitavel)) : null;
      if (str(a.linha_digitavel) && !boleto?.valid) throw new Error("Linha digitável inválida");
      const amount = parseMoney(a.valor) ?? boleto?.amount ?? null;
      const dueDate = parseDateBr(a.vencimento) ?? boleto?.dueDate ?? null;
      if (amount == null || !dueDate) throw new Error("Informe valor e vencimento (ou uma linha digitável com eles).");
      const supplier = await upsertSupplier(db, ctx.orgId, { name: str(a.fornecedor) });
      const row = await createPayable(db, ctx.orgId, {
        companyId: company.id, supplierId: supplier.id, amount: amount.toFixed(2), dueDate,
        description: str(a.item) || null, document: str(a.nota) || null,
        kind: (str(a.tipo) || "boleto") as "boleto", issuedAt: parseDateBr(a.emissao), terms: str(a.prazo) || null,
        digitableLine: boleto?.digitableLine ?? null, barcode: boleto?.barcode ?? null, createdBy: ctx.userId,
      });
      return { id: row.id, empresa: company.name, valor: row.amount, vencimento: row.dueDate };
    },
  },
  {
    name: "marcar_paga",
    title: "Marcar conta como paga",
    description: "Dá baixa numa conta pelo id (de listar_contas).",
    inputSchema: { type: "object", properties: { id: { type: "string" }, pago_em: { type: "string", description: "Data do pagamento, padrão hoje" } }, required: ["id"] },
    run: async (db, ctx, a) => {
      const ok = await markPaid(db, ctx.orgId, str(a.id), parseDateBr(a.pago_em) ?? undefined);
      if (!ok) throw new Error("Conta não encontrada nesta organização.");
      return { ok: true };
    },
  },
  {
    name: "atualizar_conta",
    title: "Atualizar conta",
    description: "Muda vencimento, valor, item ou a linha digitável do boleto de uma conta.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" }, vencimento: { type: "string" }, valor: { type: "string" }, item: { type: "string" }, linha_digitavel: { type: "string" } },
      required: ["id"],
    },
    run: async (db, ctx, a) => {
      const data: Parameters<typeof updatePayable>[3] = {};
      if (str(a.linha_digitavel)) {
        const b = parseBoleto(str(a.linha_digitavel));
        if (!b?.valid) throw new Error("Linha digitável inválida");
        data.digitableLine = b.digitableLine;
        data.barcode = b.barcode;
      }
      const due = parseDateBr(a.vencimento);
      if (due) data.dueDate = due;
      const amount = parseMoney(a.valor);
      if (amount != null) data.amount = amount.toFixed(2);
      if (str(a.item)) data.description = str(a.item);
      await updatePayable(db, ctx.orgId, str(a.id), data);
      return { ok: true };
    },
  },
  {
    name: "ler_boleto",
    title: "Ler linha digitável",
    description: "Confere uma linha digitável ou código de barras e devolve banco, valor e vencimento.",
    inputSchema: { type: "object", properties: { linha: { type: "string" } }, required: ["linha"] },
    readOnly: true,
    run: async (_db, _ctx, a) => parseBoleto(str(a.linha)) ?? { valid: false },
  },
  {
    name: "importar_nfe_xml",
    title: "Importar XML de NF-e",
    description: "Importa o XML de uma NF-e de fornecedor. Cada duplicata vira uma conta. A empresa é achada pelo CNPJ destinatário.",
    inputSchema: { type: "object", properties: { xml: { type: "string" } }, required: ["xml"] },
    run: async (db, ctx, a) => {
      const r = await importNfe(db, ctx.orgId, str(a.xml), { source: "upload", userId: ctx.userId });
      return { status: r.status, nota: r.parsed.number, fornecedor: r.parsed.emitter.name, total: r.parsed.total, ...("payables" in r ? { contas: r.payables } : {}) };
    },
  },
  {
    name: "importar_planilha_csv",
    title: "Importar planilha (CSV)",
    description: "Importa contas de um CSV com as colunas EMPRESA;FORNECEDOR;ITEM;NOTA FISCAL;EMISSÃO;VALOR;VENCIMENTO;SITUAÇÃO;PRAZO. Empresas e fornecedores novos são criados pelo nome; linhas repetidas são ignoradas.",
    inputSchema: { type: "object", properties: { csv: { type: "string" } }, required: ["csv"] },
    admin: true,
    run: async (db, ctx, a) => {
      const parsed = await parseSpreadsheet(Buffer.from(str(a.csv)), "mcp.csv");
      const res = await importSheetRows(db, ctx.orgId, parsed.rows, ctx.userId);
      return { ...res, erros: parsed.errors };
    },
  },
  {
    name: "listar_fornecedores",
    title: "Listar fornecedores",
    description: "Lista os fornecedores da organização (opcionalmente filtrando pelo nome).",
    inputSchema: { type: "object", properties: { busca: { type: "string" } } },
    readOnly: true,
    run: async (db, ctx, a) =>
      db
        .select({ id: suppliers.id, nome: suppliers.name, cnpj: suppliers.cnpj })
        .from(suppliers)
        .where(str(a.busca) ? and(eq(suppliers.orgId, ctx.orgId), ilike(suppliers.name, `%${str(a.busca)}%`)) : eq(suppliers.orgId, ctx.orgId))
        .orderBy(suppliers.name)
        .limit(200),
  },
];

export async function callTool(db: DB, ctx: TokenContext, name: string, args: Record<string, unknown>) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw Object.assign(new Error(`Ferramenta desconhecida: ${name}`), { code: -32602 });
  if (tool.admin && ctx.role === "member") throw new Error("Esta ferramenta exige papel de administrador na organização.");
  const result = await tool.run(db, ctx, args ?? {});
  if (!tool.readOnly) await audit({ orgId: ctx.orgId, userId: ctx.userId, action: `mcp.${name}`, detail: null });
  return result;
}

export function toolList() {
  return TOOLS.map((t) => ({
    name: t.name,
    title: t.title,
    description: t.description,
    inputSchema: t.inputSchema,
    annotations: { readOnlyHint: !!t.readOnly, destructiveHint: false, openWorldHint: false },
  }));
}

type RpcMessage = { jsonrpc: "2.0"; id?: string | number | null; method?: string; params?: Record<string, unknown> };

export async function handleRpc(db: DB, ctx: TokenContext, msg: RpcMessage): Promise<object | null> {
  const reply = (result: unknown) => ({ jsonrpc: "2.0", id: msg.id ?? null, result });
  const fail = (code: number, message: string) => ({ jsonrpc: "2.0", id: msg.id ?? null, error: { code, message } });
  if (msg.id === undefined) return null; // notificação
  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion ?? "");
      return reply({
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions:
          "Pagô: contas a pagar de várias empresas (CNPJs). Comece por resumo_painel ou listar_empresas. Valores em reais, datas em AAAA-MM-DD.",
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: toolList() });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      try {
        const out = await callTool(db, ctx, name, (msg.params?.arguments as Record<string, unknown>) ?? {});
        return reply({ content: [{ type: "text", text: JSON.stringify(out, null, 2) }], structuredContent: Array.isArray(out) ? { itens: out } : out, isError: false });
      } catch (e) {
        if ((e as { code?: number }).code === -32602) return fail(-32602, (e as Error).message);
        return reply({ content: [{ type: "text", text: e instanceof Error ? e.message : "Erro" }], isError: true });
      }
    }
    default:
      return fail(-32601, `Método não suportado: ${msg.method}`);
  }
}
