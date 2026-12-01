import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

declare global {
  // eslint-disable-next-line no-var
  var __pagoSql: ReturnType<typeof postgres> | undefined;
}

// postgres() só abre conexão na primeira consulta, então o build não precisa do banco.
const sql =
  globalThis.__pagoSql ??
  postgres(process.env.DATABASE_URL ?? "postgres://localhost:5432/pago", { max: 5, prepare: false });
if (process.env.NODE_ENV !== "production") globalThis.__pagoSql = sql;

export const db = drizzle({ client: sql, schema });
export type DB = typeof db;
export { schema };
