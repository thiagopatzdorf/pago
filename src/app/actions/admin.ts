"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requirePlatformAdmin } from "@/lib/session";
import { acceptPendingInvites } from "@/lib/invites";
import { audit } from "@/lib/audit";

export async function setUserStatusAction(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const userId = z.string().parse(formData.get("userId"));
  const status = z.enum(["approved", "blocked", "pending"]).parse(formData.get("status"));
  if (userId === admin.id) throw new Error("Você não pode mudar o próprio status.");
  const [u] = await db
    .update(users)
    .set({ status, approvedAt: status === "approved" ? new Date() : null, approvedBy: status === "approved" ? admin.id : null })
    .where(eq(users.id, userId))
    .returning();
  if (u && status === "approved" && u.email) await acceptPendingInvites(u.id, u.email);
  await audit({ userId: admin.id, action: `user.${status}`, detail: u?.email ?? userId });
  revalidatePath("/admin");
}

export async function setPlatformAdminAction(formData: FormData) {
  const admin = await requirePlatformAdmin();
  const userId = z.string().parse(formData.get("userId"));
  const value = formData.get("value") === "1";
  if (userId === admin.id) throw new Error("Você não pode mudar o próprio papel.");
  await db.update(users).set({ isPlatformAdmin: value }).where(eq(users.id, userId));
  await audit({ userId: admin.id, action: value ? "user.admin_granted" : "user.admin_revoked", detail: userId });
  revalidatePath("/admin");
}
