import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { certificates, companies } from "@/db/schema";
import { syncCompany } from "@/lib/services/sefaz-sync";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Chamado pelo Vercel Cron de hora em hora: consulta a SEFAZ para cada empresa com certificado. */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("unauthorized", { status: 401 });
  const targets = await db
    .select({ orgId: companies.orgId, companyId: companies.id })
    .from(companies)
    .innerJoin(certificates, eq(certificates.companyId, companies.id));
  const results = [];
  for (const t of targets) {
    try {
      const r = await syncCompany(db, t.orgId, t.companyId);
      results.push({ companyId: t.companyId, status: r.status, imported: r.imported });
    } catch {
      results.push({ companyId: t.companyId, status: "erro" });
    }
  }
  return Response.json({ ok: true, results });
}
