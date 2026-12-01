import { db } from "@/db";
import { resolveApiToken } from "@/lib/api-tokens";
import { handleRpc, SERVER_INFO } from "@/lib/mcp";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const unauthorized = () =>
  new Response(JSON.stringify({ error: "Chave de API ausente ou inválida. Gere uma em MCP e API, no Pagô." }), {
    status: 401,
    headers: { "Content-Type": "application/json", "WWW-Authenticate": 'Bearer realm="pago"' },
  });

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null;
  const ctx = await resolveApiToken(db, token);
  if (!ctx) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } }, { status: 400 });
  }
  const batch = Array.isArray(body) ? body : [body];
  const out = (await Promise.all(batch.map((m) => handleRpc(db, ctx, m)))).filter(Boolean);
  if (out.length === 0) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(body) ? out : out[0]);
}

export async function GET() {
  // Sem stream de servidor: este servidor MCP é sem estado e só responde a POST.
  return Response.json({ ...SERVER_INFO, transport: "streamable-http", docs: "https://github.com/thiagopatzdorf/pago#mcp" }, { status: 405, headers: { Allow: "POST" } });
}

export async function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
