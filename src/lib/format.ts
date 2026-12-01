export const onlyDigits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

export function isValidCnpj(value: string): boolean {
  const c = onlyDigits(value);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const calc = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((acc, w, i) => acc + Number(c[i]) * w, 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(c[12]) && calc(13) === Number(c[13]);
}

export function formatCnpj(value: string | null | undefined): string {
  const c = onlyDigits(value);
  if (c.length !== 14) return value ?? "";
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const formatMoney = (v: number | string | null | undefined) => brl.format(Number(v ?? 0));

/** "2026-12-07" -> "07/12/2026" */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

/** Data de hoje em America/Sao_Paulo, no formato ISO (AAAA-MM-DD). */
export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Aceita "07/12/2026", "2026-12-07" ou Date. */
export function parseDateBr(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date && !isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

/** Aceita "1.234,56", "1234.56", "R$ 938,30" ou número. */
export function parseMoney(v: unknown): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
  let s = String(v).replace(/[^\d,.-]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

export type DueState = "paga" | "cancelada" | "vencida" | "vence_hoje" | "a_vencer" | "sem_vencimento";

export function dueState(p: { status: string; dueDate: string | null }, today = todayIso()): DueState {
  if (p.status === "paga") return "paga";
  if (p.status === "cancelada") return "cancelada";
  if (!p.dueDate) return "sem_vencimento";
  if (p.dueDate < today) return "vencida";
  if (p.dueDate === today) return "vence_hoje";
  return "a_vencer";
}

export const dueStateLabel: Record<DueState, string> = {
  paga: "Paga",
  cancelada: "Cancelada",
  vencida: "Vencida",
  vence_hoje: "Vence hoje",
  a_vencer: "A vencer",
  sem_vencimento: "Sem vencimento",
};
