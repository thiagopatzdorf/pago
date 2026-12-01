import ExcelJS from "exceljs";
import { parseDateBr, parseMoney } from "./format";

/**
 * Lê a planilha de contas a pagar (xlsx ou csv) no formato usado hoje:
 * EMPRESA | FORNECEDOR | ITEM | NOTA FISCAL | EMISSÃO | VALOR | VENCIMENTO | SITUAÇÃO | PRAZO
 * A linha de cabeçalho é encontrada automaticamente (pode haver um título acima).
 */

export type SheetRow = {
  line: number;
  company: string;
  supplier: string;
  description: string | null;
  document: string | null;
  kind: "boleto" | "imposto" | "pix" | "transferencia" | "outro";
  issuedAt: string | null;
  amount: number;
  dueDate: string | null;
  paid: boolean;
  terms: string | null;
};

export type SheetParse = { rows: SheetRow[]; errors: { line: number; message: string }[] };

const norm = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toUpperCase();

const COLS: Record<string, string[]> = {
  company: ["EMPRESA", "CNPJ EMPRESA"],
  supplier: ["FORNECEDOR"],
  description: ["ITEM", "DESCRICAO", "PRODUTO"],
  document: ["NOTA FISCAL", "NOTA", "NF", "DOCUMENTO"],
  issuedAt: ["EMISSAO", "DATA EMISSAO"],
  amount: ["VALOR"],
  dueDate: ["VENCIMENTO", "VENC"],
  status: ["SITUACAO", "STATUS"],
  terms: ["PRAZO"],
};

function cellValue(v: unknown): unknown {
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (v instanceof Date) return v;
    if ("result" in o) return o.result;
    if ("text" in o) return o.text;
    if ("richText" in o) return (o.richText as { text: string }[]).map((r) => r.text).join("");
  }
  return v;
}

export function rowsFromMatrix(matrix: unknown[][]): SheetParse {
  const errors: SheetParse["errors"] = [];
  const headerIdx = matrix.findIndex((r) => {
    const cells = r.map(norm);
    return cells.includes("EMPRESA") && cells.includes("FORNECEDOR");
  });
  if (headerIdx < 0) return { rows: [], errors: [{ line: 0, message: "Cabeçalho com EMPRESA e FORNECEDOR não encontrado." }] };

  const header = matrix[headerIdx].map(norm);
  const col: Record<string, number> = {};
  for (const [key, names] of Object.entries(COLS)) col[key] = header.findIndex((h) => names.includes(h));

  const rows: SheetRow[] = [];
  for (let i = headerIdx + 1; i < matrix.length; i++) {
    const r = matrix[i];
    const get = (k: string) => (col[k] >= 0 ? r[col[k]] : null);
    const company = String(get("company") ?? "").trim();
    const supplier = String(get("supplier") ?? "").trim();
    if (!company && !supplier) continue;
    const amount = parseMoney(get("amount"));
    if (!company || !supplier || amount == null) {
      errors.push({ line: i + 1, message: "Linha sem empresa, fornecedor ou valor." });
      continue;
    }
    const docRaw = String(get("document") ?? "").trim();
    const docUpper = norm(docRaw);
    const kind = docUpper.includes("IMPOSTO") ? "imposto" : docUpper.includes("PIX") ? "pix" : "boleto";
    const document = docRaw.split(/\s*-\s*/)[0].trim() || null;
    const status = norm(get("status"));
    rows.push({
      line: i + 1,
      company,
      supplier,
      description: String(get("description") ?? "").trim() || null,
      document,
      kind,
      issuedAt: parseDateBr(get("issuedAt")),
      amount,
      dueDate: parseDateBr(get("dueDate")),
      paid: status.startsWith("PAG") || status === "QUITADO" || status === "LIQUIDADO",
      terms: String(get("terms") ?? "").trim() || null,
    });
  }
  return { rows, errors };
}

function parseCsv(text: string): unknown[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const out: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); out.push(row); row = []; cur = "";
    } else cur += ch;
  }
  if (cur || row.length) { row.push(cur); out.push(row); }
  return out;
}

export async function parseSpreadsheet(file: Buffer, filename: string): Promise<SheetParse> {
  if (/\.csv$/i.test(filename)) return rowsFromMatrix(parseCsv(file.toString("utf8").replace(/^﻿/, "")));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(file as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return { rows: [], errors: [{ line: 0, message: "Planilha vazia." }] };
  const matrix: unknown[][] = [];
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    const vals = (row.values as unknown[]).slice(1).map(cellValue);
    matrix[n - 1] = vals;
  });
  for (let i = 0; i < matrix.length; i++) matrix[i] ??= [];
  return rowsFromMatrix(matrix);
}
