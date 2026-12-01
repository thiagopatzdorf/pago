import { db } from "@/db";
import { requireOrg } from "@/lib/session";
import { listPayables, type PayableFilter } from "@/lib/services/payables";
import { dueState, dueStateLabel, formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

const esc = (v: unknown) => {
  const s = String(v ?? "");
  // Evita injeção de fórmula ao abrir no Excel.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[;"\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET(req: Request) {
  const ctx = await requireOrg();
  const sp = new URL(req.url).searchParams;
  const rows = await listPayables(db, ctx.orgId, {
    companyId: sp.get("companyId") || undefined,
    situacao: (sp.get("situacao") as PayableFilter["situacao"]) || "todas",
    q: sp.get("q") || undefined,
    from: sp.get("from") || undefined,
    to: sp.get("to") || undefined,
  });
  const header = ["EMPRESA", "FORNECEDOR", "ITEM", "NOTA FISCAL", "EMISSÃO", "VALOR", "VENCIMENTO", "SITUAÇÃO", "PRAZO", "LINHA DIGITÁVEL"];
  const lines = rows.map((r) =>
    [
      r.companyName,
      r.supplierName,
      r.description,
      [r.document, r.kind.toUpperCase()].filter(Boolean).join(" - "),
      formatDate(r.issuedAt),
      Number(r.amount).toFixed(2).replace(".", ","),
      formatDate(r.dueDate),
      dueStateLabel[dueState(r)].toUpperCase(),
      r.terms,
      r.digitableLine,
    ].map(esc).join(";"),
  );
  return new Response("﻿" + [header.join(";"), ...lines].join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="contas-a-pagar.csv"`,
    },
  });
}
