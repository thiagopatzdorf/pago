import { dueState, dueStateLabel, type DueState } from "@/lib/format";

const STYLE: Record<DueState, string> = {
  paga: "bg-emerald-100 text-emerald-800",
  cancelada: "bg-slate-100 text-slate-500 line-through",
  vencida: "bg-red-100 text-red-800",
  vence_hoje: "bg-amber-100 text-amber-800",
  a_vencer: "bg-sky-100 text-sky-800",
  sem_vencimento: "bg-violet-100 text-violet-800",
};

export function StatusBadge({ status, dueDate, today }: { status: string; dueDate: string | null; today?: string }) {
  const s = dueState({ status, dueDate }, today);
  return <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${STYLE[s]}`}>{dueStateLabel[s]}</span>;
}
