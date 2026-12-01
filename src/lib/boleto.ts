import { onlyDigits } from "./format";

/**
 * Leitura de linha digitável e código de barras de boletos.
 *
 * - Boleto bancário (cobrança): linha com 47 dígitos, código de barras com 44.
 * - Arrecadação/convênio (concessionárias, tributos): linha com 48 dígitos.
 *
 * O fator de vencimento chegou a 9999 em 21/02/2025 e recomeçou em 1000 no dia
 * 22/02/2025 (regra da Febraban). Escolhemos o ciclo que deixa a data mais perto
 * da data de referência.
 */

export type BoletoInfo = {
  type: "bancario" | "arrecadacao";
  digitableLine: string;
  barcode: string;
  amount: number | null;
  dueDate: string | null;
  bankCode?: string;
  valid: boolean;
};

const mod10 = (num: string) => {
  let sum = 0;
  let weight = 2;
  for (let i = num.length - 1; i >= 0; i--) {
    let v = Number(num[i]) * weight;
    if (v > 9) v = Math.floor(v / 10) + (v % 10);
    sum += v;
    weight = weight === 2 ? 1 : 2;
  }
  const r = sum % 10;
  return r === 0 ? 0 : 10 - r;
};

const mod11Banco = (num: string) => {
  let sum = 0;
  let weight = 2;
  for (let i = num.length - 1; i >= 0; i--) {
    sum += Number(num[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const r = 11 - (sum % 11);
  return r === 0 || r === 10 || r === 11 ? 1 : r;
};

const mod11Arrecadacao = (num: string) => {
  let sum = 0;
  let weight = 2;
  for (let i = num.length - 1; i >= 0; i--) {
    sum += Number(num[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const r = sum % 11;
  return r === 0 || r === 1 ? 0 : r === 10 ? 1 : 11 - r;
};

const BASE_OLD = Date.UTC(1997, 9, 7);
const BASE_NEW = Date.UTC(2025, 1, 22);
const DAY = 86_400_000;

export function dueDateFromFactor(factor: number, reference = new Date()): string | null {
  if (!factor || factor < 1000) return null;
  const candidates = [BASE_OLD + factor * DAY, BASE_NEW + (factor - 1000) * DAY];
  const ref = reference.getTime();
  const best = candidates.reduce((a, b) => (Math.abs(a - ref) <= Math.abs(b - ref) ? a : b));
  return new Date(best).toISOString().slice(0, 10);
}

function bancarioFromBarcode(barcode: string, reference: Date): BoletoInfo {
  const factor = Number(barcode.slice(5, 9));
  const amount = Number(barcode.slice(9, 19)) / 100;
  const dv = Number(barcode[4]);
  const valid = mod11Banco(barcode.slice(0, 4) + barcode.slice(5)) === dv;
  const campo1 = barcode.slice(0, 4) + barcode.slice(19, 24);
  const campo2 = barcode.slice(24, 34);
  const campo3 = barcode.slice(34, 44);
  const line =
    campo1 + mod10(campo1) + campo2 + mod10(campo2) + campo3 + mod10(campo3) + barcode[4] + barcode.slice(5, 19);
  return {
    type: "bancario",
    digitableLine: line,
    barcode,
    amount: amount > 0 ? amount : null,
    dueDate: dueDateFromFactor(factor, reference),
    bankCode: barcode.slice(0, 3),
    valid,
  };
}

function arrecadacaoInfo(barcode: string, line: string | null): BoletoInfo {
  const valueRef = barcode[2];
  const useMod10 = valueRef === "6" || valueRef === "7";
  const dv = Number(barcode[3]);
  const calc = useMod10 ? mod10(barcode.slice(0, 3) + barcode.slice(4)) : mod11Arrecadacao(barcode.slice(0, 3) + barcode.slice(4));
  const isValue = valueRef === "6" || valueRef === "8";
  const amount = isValue ? Number(barcode.slice(4, 15)) / 100 : null;
  let digitableLine = line;
  if (!digitableLine) {
    const blocks = [0, 11, 22, 33].map((i) => barcode.slice(i, i + 11));
    digitableLine = blocks.map((b) => b + (useMod10 ? mod10(b) : mod11Arrecadacao(b))).join("");
  }
  return { type: "arrecadacao", digitableLine, barcode, amount: amount && amount > 0 ? amount : null, dueDate: null, valid: calc === dv };
}

export function parseBoleto(input: string, reference = new Date()): BoletoInfo | null {
  const d = onlyDigits(input);
  if (d.length === 44) {
    return d[0] === "8" ? arrecadacaoInfo(d, null) : bancarioFromBarcode(d, reference);
  }
  if (d.length === 47) {
    const barcode = d.slice(0, 4) + d[32] + d.slice(33, 47) + d.slice(4, 9) + d.slice(10, 20) + d.slice(21, 31);
    const info = bancarioFromBarcode(barcode, reference);
    const fieldsOk = mod10(d.slice(0, 9)) === Number(d[9]) && mod10(d.slice(10, 20)) === Number(d[20]) && mod10(d.slice(21, 31)) === Number(d[31]);
    return { ...info, digitableLine: d, valid: info.valid && fieldsOk };
  }
  if (d.length === 48 && d[0] === "8") {
    const barcode = [0, 12, 24, 36].map((i) => d.slice(i, i + 11)).join("");
    return arrecadacaoInfo(barcode, d);
  }
  return null;
}

/** Procura linhas digitáveis em um texto (ex.: extraído de um PDF de boleto). */
export function findBoletosInText(text: string, reference = new Date()): BoletoInfo[] {
  const found = new Map<string, BoletoInfo>();
  const patterns = [
    /\d{5}[.\s]?\d{5}\s*\d{5}[.\s]?\d{6}\s*\d{5}[.\s]?\d{6}\s*\d\s*\d{14}/g, // bancário
    /8\d{10}[-\s]?\d\s*\d{11}[-\s]?\d\s*\d{11}[-\s]?\d\s*\d{11}[-\s]?\d/g, // arrecadação
  ];
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      const info = parseBoleto(m[0], reference);
      if (info?.valid) found.set(info.barcode, info);
    }
  }
  return [...found.values()];
}
