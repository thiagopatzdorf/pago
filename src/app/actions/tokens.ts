"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { apiTokens } from "@/db/schema";
import { requireOrg } from "@/lib/session";
import { createApiToken } from "@/lib/api-tokens";
import { audit } from "@/lib/audit";

export type TokenState = { token?: string; error?: string } | null;

export async function createTokenAction(_prev: TokenState, formData: FormData): Promise<TokenState> {
  const ctx = await requireOrg();
  const name = z.string().trim().min(1).max(60).safeParse(formData.get("name"));
  if (!name.success) return { error: "Dê um nome para a chave (ex.: Claude do Thiago)." };
  const token = await createApiToken(db, { orgId: ctx.orgId, userId: ctx.userId, name: name.data });
  await audit({ orgId: ctx.orgId, userId: ctx.userId, action: "api_token.created", detail: name.data });
  revalidatePath("/integracoes");
  return { token };
}

export async function revokeTokenAction(formData: FormData) {
  const ctx = await requireOrg();
  const id = z.string().uuid().parse(formData.get("id"));
  const where = ctx.role === "member"
    ? and(eq(apiTokens.orgId, ctx.orgId), eq(apiTokens.id, id), eq(apiTokens.userId, ctx.userId))
    : and(eq(apiTokens.orgId, ctx.orgId), eq(apiTokens.id, id));
  await db.update(apiTokens).set({ revokedAt: new Date() }).where(where);
  await audit({ orgId: ctx.orgId, userId: ctx.userId, action: "api_token.revoked", detail: id });
  revalidatePath("/integracoes");
}
