import { XMLParser } from "fast-xml-parser";
import { onlyDigits } from "./format";

/**
 * Leitura do XML da NF-e (modelo 55), tanto o XML completo (nfeProc / NFe)
 * quanto o resumo (resNFe) que a SEFAZ devolve pelo NFeDistribuicaoDFe antes
 * da manifestação do destinatário.
 */

export type NfeDuplicata = { number: string; dueDate: string | null; amount: number };

export type ParsedNfe = {
  kind: "completa" | "resumo";
  accessKey: string;
  number: string | null;
  series: string | null;
  issuedAt: string | null;
  total: number;
  emitter: { cnpj: string; name: string };
  recipientCnpj: string | null;
  duplicatas: NfeDuplicata[];
  /** Descrição curta dos itens, para a coluna ITEM. */
  itemsSummary: string | null;
  paymentKinds: string[];
};

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  removeNSPrefix: true,
  parseTagValue: false,
  isArray: (name) => ["det", "dup", "detPag"].includes(name),
});

const num = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
};

const isoDate = (v: unknown) => (typeof v === "string" && v.length >= 10 ? v.slice(0, 10) : null);

const PAYMENT_KINDS: Record<string, string> = {
  "01": "dinheiro",
  "03": "cartao_credito",
  "04": "cartao_debito",
  "15": "boleto",
  "16": "deposito",
  "17": "pix",
  "18": "transferencia",
  "90": "sem_pagamento",
  "99": "outros",
};

export function parseNfeXml(xml: string): ParsedNfe {
  const doc = parser.parse(xml);

  if (doc.resNFe) {
    const r = doc.resNFe;
    const key = onlyDigits(r.chNFe);
    return {
      kind: "resumo",
      accessKey: key,
      number: key.length === 44 ? String(Number(key.slice(25, 34))) : null,
      series: key.length === 44 ? String(Number(key.slice(22, 25))) : null,
      issuedAt: isoDate(r.dhEmi),
      total: num(r.vNF),
      emitter: { cnpj: onlyDigits(r.CNPJ ?? r.CPF), name: String(r.xNome ?? "").trim() },
      recipientCnpj: null,
      duplicatas: [],
      itemsSummary: null,
      paymentKinds: [],
    };
  }

  const nfe = doc.nfeProc?.NFe ?? doc.NFe;
  const inf = nfe?.infNFe;
  if (!inf) throw new Error("XML não parece ser uma NF-e (infNFe não encontrado)");

  const key = onlyDigits(inf["@Id"]);
  const ide = inf.ide ?? {};
  const emit = inf.emit ?? {};
  const dest = inf.dest ?? {};
  const total = inf.total?.ICMSTot ?? {};
  const dups: NfeDuplicata[] = (inf.cobr?.dup ?? []).map((d: Record<string, unknown>, i: number) => ({
    number: String(d.nDup ?? String(i + 1).padStart(3, "0")),
    dueDate: isoDate(d.dVenc),
    amount: num(d.vDup),
  }));
  const items: string[] = (inf.det ?? []).map((d: { prod?: { xProd?: string } }) => String(d.prod?.xProd ?? "").trim()).filter(Boolean);
  const pays: string[] = (inf.pag?.detPag ?? []).map((p: { tPag?: string }) => PAYMENT_KINDS[String(p.tPag)] ?? "outros");

  return {
    kind: "completa",
    accessKey: key,
    number: ide.nNF ? String(ide.nNF) : null,
    series: ide.serie != null ? String(ide.serie) : null,
    issuedAt: isoDate(ide.dhEmi ?? ide.dEmi),
    total: num(total.vNF),
    emitter: { cnpj: onlyDigits(emit.CNPJ ?? emit.CPF), name: String(emit.xFant ?? emit.xNome ?? "").trim() },
    recipientCnpj: onlyDigits(dest.CNPJ) || null,
    duplicatas: dups,
    itemsSummary: items.length ? (items.length > 1 ? `${items[0]} (+${items.length - 1})` : items[0]).slice(0, 120) : null,
    paymentKinds: [...new Set(pays)],
  };
}
