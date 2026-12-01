import {
  pgTable,
  pgEnum,
  text,
  timestamp,
  integer,
  boolean,
  primaryKey,
  uuid,
  numeric,
  date,
  uniqueIndex,
  index,
  customType,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

/* ------------------------------------------------------------------ */
/* Usuários e autenticação (tabelas do Auth.js + status de aprovação)  */
/* ------------------------------------------------------------------ */

export const userStatus = pgEnum("user_status", ["pending", "approved", "blocked"]);

export const users = pgTable("user", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
  status: userStatus("status").notNull().default("pending"),
  isPlatformAdmin: boolean("is_platform_admin").notNull().default(false),
  activeOrgId: uuid("active_org_id"),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  approvedAt: timestamp("approved_at", { mode: "date" }),
  approvedBy: text("approved_by"),
});

export const accounts = pgTable(
  "account",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

/* ------------------------------------------------------------------ */
/* Organizações: a fronteira de segregação de dados                    */
/* ------------------------------------------------------------------ */

export const orgRole = pgEnum("org_role", ["owner", "admin", "member"]);

export const organizations = pgTable("organization", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
});

export const memberships = pgTable(
  "membership",
  {
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: orgRole("role").notNull().default("member"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.userId] })],
);

/** Convite por e-mail: vira membership quando a pessoa entra e é aprovada. */
export const orgInvites = pgTable(
  "org_invite",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: orgRole("role").notNull().default("member"),
    invitedBy: text("invited_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("org_invite_org_email").on(t.orgId, t.email)],
);

/* ------------------------------------------------------------------ */
/* Empresas (CNPJs) e certificados A1                                  */
/* ------------------------------------------------------------------ */

export const companies = pgTable(
  "company",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** Pode ficar vazio quando a empresa vem da planilha só com o nome. */
    cnpj: text("cnpj"),
    name: text("name").notNull(),
    uf: text("uf"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("company_org_cnpj").on(t.orgId, t.cnpj)],
);

/**
 * Certificado A1 de uma empresa. O .pfx e a senha ficam cifrados com AES-256-GCM
 * usando uma chave derivada (HKDF) da chave mestra + id da organização, então um
 * certificado só pode ser decifrado no contexto da organização dona.
 */
export const certificates = pgTable("certificate", {
  companyId: uuid("company_id")
    .primaryKey()
    .references(() => companies.id, { onDelete: "cascade" }),
  orgId: uuid("org_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  pfxEncrypted: bytea("pfx_encrypted").notNull(),
  passwordEncrypted: bytea("password_encrypted").notNull(),
  subject: text("subject").notNull(),
  cnpj: text("cnpj").notNull(),
  notAfter: timestamp("not_after", { mode: "date" }).notNull(),
  uploadedBy: text("uploaded_by").references(() => users.id, { onDelete: "set null" }),
  uploadedAt: timestamp("uploaded_at", { mode: "date" }).notNull().defaultNow(),
});

/** Estado da consulta NFeDistribuicaoDFe por empresa. */
export const sefazSync = pgTable("sefaz_sync", {
  companyId: uuid("company_id")
    .primaryKey()
    .references(() => companies.id, { onDelete: "cascade" }),
  orgId: uuid("org_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  lastNsu: text("last_nsu").notNull().default("000000000000000"),
  maxNsu: text("max_nsu"),
  lastRunAt: timestamp("last_run_at", { mode: "date" }),
  nextAllowedAt: timestamp("next_allowed_at", { mode: "date" }),
  lastStatus: text("last_status"),
  lastMessage: text("last_message"),
});

/* ------------------------------------------------------------------ */
/* Fornecedores, NF-e e contas a pagar                                 */
/* ------------------------------------------------------------------ */

export const suppliers = pgTable(
  "supplier",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    cnpj: text("cnpj"),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("supplier_org_cnpj").on(t.orgId, t.cnpj),
    index("supplier_org_name").on(t.orgId, t.name),
  ],
);

export const invoiceSource = pgEnum("invoice_source", ["upload", "sefaz", "planilha", "manual"]);
export const invoiceKind = pgEnum("invoice_kind", ["completa", "resumo"]);

export const invoices = pgTable(
  "invoice",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    accessKey: text("access_key"),
    number: text("number"),
    series: text("series"),
    issuedAt: date("issued_at"),
    total: numeric("total", { precision: 14, scale: 2 }),
    kind: invoiceKind("kind").notNull().default("completa"),
    source: invoiceSource("source").notNull(),
    xml: text("xml"),
    manifestedAt: timestamp("manifested_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("invoice_org_key").on(t.orgId, t.accessKey),
    index("invoice_org_company").on(t.orgId, t.companyId),
  ],
);

export const payableStatus = pgEnum("payable_status", ["aberta", "paga", "cancelada"]);
export const payableKind = pgEnum("payable_kind", ["boleto", "imposto", "pix", "transferencia", "outro"]);

export const payables = pgTable(
  "payable",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    /** Número da nota como aparece na planilha (ex.: "79018"). */
    document: text("document"),
    /** Parcela da duplicata (ex.: "001"). */
    installment: text("installment"),
    /** Coluna ITEM da planilha. */
    description: text("description"),
    kind: payableKind("kind").notNull().default("boleto"),
    issuedAt: date("issued_at"),
    dueDate: date("due_date"),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    /** Coluna PRAZO da planilha (ex.: "30DD"). */
    terms: text("terms"),
    status: payableStatus("status").notNull().default("aberta"),
    paidAt: date("paid_at"),
    paidAmount: numeric("paid_amount", { precision: 14, scale: 2 }),
    digitableLine: text("digitable_line"),
    barcode: text("barcode"),
    notes: text("notes"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    index("payable_org_due").on(t.orgId, t.dueDate),
    index("payable_org_company").on(t.orgId, t.companyId),
    uniqueIndex("payable_invoice_installment").on(t.invoiceId, t.installment),
  ],
);

/** Trilha de auditoria por organização. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id").references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    detail: text("detail"),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("audit_org_created").on(t.orgId, t.createdAt)],
);

/** Chave de API para o servidor MCP e integrações. Guardamos só o hash. */
export const apiTokens = pgTable(
  "api_token",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    prefix: text("prefix").notNull(),
    tokenHash: text("token_hash").notNull(),
    lastUsedAt: timestamp("last_used_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { mode: "date" }),
  },
  (t) => [uniqueIndex("api_token_hash").on(t.tokenHash), index("api_token_org").on(t.orgId)],
);
