/**
 * Cria uma organização pronta para uso: empresas, dono, convidados e a planilha importada.
 *
 *   DATABASE_URL=... npx tsx scripts/seed-org.ts \
 *     --org "Minha Holding" --dono voce@empresa.com \
 *     --convites a@empresa.com,b@empresa.com --planilha contas.xlsx
 *
 * Os e-mails viram convites: quando a pessoa entra com o Google, já cai aprovada na organização.
 */
import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { organizations, orgInvites, users, memberships } from "../src/db/schema";
import { parseSpreadsheet } from "../src/lib/spreadsheet";
import { importSheetRows } from "../src/lib/services/payables";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const orgName = arg("org");
  const owner = arg("dono")?.toLowerCase();
  if (!orgName || !owner) throw new Error("Use --org e --dono");
  const invites = (arg("convites") ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean).slice(0, 19);

  let [org] = await db.select().from(organizations).where(eq(organizations.name, orgName));
  if (!org) [org] = await db.insert(organizations).values({ name: orgName }).returning();

  for (const [email, role] of [[owner, "owner"], ...invites.map((e) => [e, "member"])] as [string, "owner" | "member"][]) {
    const [u] = await db.select().from(users).where(eq(users.email, email));
    if (u) {
      await db.update(users).set({ status: "approved", approvedAt: new Date(), activeOrgId: org.id }).where(eq(users.id, u.id));
      await db.insert(memberships).values({ orgId: org.id, userId: u.id, role }).onConflictDoNothing();
    } else {
      await db.insert(orgInvites).values({ orgId: org.id, email, role }).onConflictDoNothing();
    }
  }

  const file = arg("planilha");
  if (file) {
    const parsed = await parseSpreadsheet(fs.readFileSync(file), path.basename(file));
    const res = await importSheetRows(db, org.id, parsed.rows, null);
    console.log(`Planilha: ${res.created} contas criadas, ${res.skipped} já existiam, ${parsed.errors.length} linhas com erro.`);
  }
  console.log(`Organização "${org.name}" (${org.id}) pronta. Dono: ${owner}. Convidados: ${invites.length}.`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
