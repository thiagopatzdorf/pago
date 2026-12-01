import { db } from "@/db";
import { auditLog } from "@/db/schema";

export async function audit(e: { orgId?: string | null; userId?: string | null; action: string; detail?: string | null }) {
  try {
    await db.insert(auditLog).values({ orgId: e.orgId ?? null, userId: e.userId ?? null, action: e.action, detail: e.detail ?? null });
  } catch (err) {
    console.error("audit falhou", err);
  }
}
