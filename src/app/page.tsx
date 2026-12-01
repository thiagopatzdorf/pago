import Link from "next/link";
import { auth } from "@/auth";
import { Logo } from "@/components/logo";
import { IconBarcode, IconBolt, IconBuilding, IconFile, IconGithub, IconPlug, IconShield, IconCheck } from "@/components/icons";

const GITHUB = "https://github.com/thiagopatzdorf/pago";

const FEATURES = [
  { icon: IconBuilding, title: "Todos os CNPJs num painel", text: "De 1 a 20 empresas. Vencidas, hoje, semana e mês, por empresa e por fornecedor." },
  { icon: IconFile, title: "NF-e direto da SEFAZ", text: "Com o certificado A1 de cada empresa, as notas de entrada chegam sozinhas, com os vencimentos das duplicatas." },
  { icon: IconBarcode, title: "Boleto sem digitar", text: "Solte o PDF: o Pagô lê a linha digitável, confere os dígitos e liga à conta certa." },
  { icon: IconPlug, title: "MCP para o seu agente", text: "Claude, Cursor ou qualquer agente com MCP lê o painel, cadastra contas e dá baixa por você." },
  { icon: IconShield, title: "Dados separados de verdade", text: "Cada organização com sua chave de cifra. O certificado de uma nunca abre em outra." },
  { icon: IconBolt, title: "Começa pela sua planilha", text: "Importe a planilha de hoje (EMPRESA, FORNECEDOR, NOTA, VALOR, VENCIMENTO…) e pronto." },
];

function MockDashboard() {
  const bars = [38, 22, 64, 100, 18, 44, 30, 12];
  return (
    <div className="relative rounded-2xl border border-white/10 bg-white/[0.04] p-4 shadow-2xl shadow-black/40 backdrop-blur">
      <div className="mb-4 flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" /><span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
        <span className="ml-3 text-[11px] text-slate-400">pagou.fabweb.io/painel</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[["Vencidas", "R$ 0,00", "text-red-300"], ["7 dias", "R$ 11.927", "text-white"], ["Em aberto", "R$ 52.038", "text-emerald-300"]].map(([l, v, c]) => (
          <div key={l} className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <div className="text-[10px] text-slate-400">{l}</div>
            <div className={`mt-1 text-sm font-semibold tabular-nums ${c}`}>{v}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex h-28 items-end gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
        {bars.map((h, i) => (
          <div key={i} className={`flex-1 rounded-sm ${i === 0 ? "bg-amber-400" : "bg-gradient-to-t from-emerald-600 to-emerald-300"}`} style={{ height: `${h}%` }} />
        ))}
      </div>
      <div className="mt-3 space-y-1.5">
        {[["ALFA COMÉRCIO", "Fornecedora Exemplo", "R$ 2.355,80", "07/12"], ["BETA LOJA", "Indústria Modelo", "R$ 938,30", "06/12"], ["GAMA IMPORTS", "Plásticos Sul", "R$ 5.464,27", "22/12"]].map((r) => (
          <div key={r[0] + r[3]} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2 text-[11px]">
            <span className="w-24 truncate font-medium text-slate-200">{r[0]}</span>
            <span className="hidden w-28 truncate text-slate-400 sm:block">{r[1]}</span>
            <span className="tabular-nums text-slate-200">{r[2]}</span>
            <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-sky-300">{r[3]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function Home() {
  const session = await auth();
  const loggedIn = !!session?.user;
  return (
    <div className="bg-white">
      <section className="relative overflow-hidden bg-ink-950 text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_10%,rgba(16,185,129,0.25),transparent),radial-gradient(40%_40%_at_10%_90%,rgba(16,185,129,0.12),transparent)]" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:48px_48px]" />
        <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <Logo dark className="text-lg" />
          <nav className="flex items-center gap-2 text-sm">
            <a href={GITHUB} className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-slate-300 hover:text-white sm:inline-flex"><IconGithub /> GitHub</a>
            <Link href={loggedIn ? "/painel" : "/entrar"} className="rounded-lg bg-white px-3.5 py-2 font-medium text-slate-900 hover:bg-slate-100">
              {loggedIn ? "Abrir o painel" : "Entrar"}
            </Link>
          </nav>
        </header>

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pb-24 pt-10 lg:grid-cols-2 lg:pt-16">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Código aberto · com MCP
            </span>
            <h1 className="mt-5 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-[3.3rem]">
              Todas as contas<br />de todos os seus<br /><span className="bg-gradient-to-r from-emerald-300 to-emerald-500 bg-clip-text text-transparent">CNPJs, num lugar só.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg text-slate-300">
              O Pagô busca as notas dos fornecedores na SEFAZ, lê os boletos e mostra o que vence hoje, na semana e no mês, de todas as empresas.
              Sem planilha, sem esquecer boleto.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={loggedIn ? "/painel" : "/entrar"} className="btn px-5 py-3 text-base">{loggedIn ? "Abrir o painel" : "Começar grátis"}</Link>
              <a href={GITHUB} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-5 py-3 text-base font-medium text-white hover:bg-white/5"><IconGithub /> Ver o código</a>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-400">
              {["Login com Google", "Até 20 CNPJs", "Certificado cifrado por organização"].map((t) => (
                <li key={t} className="flex items-center gap-1.5"><IconCheck className="h-4 w-4 text-emerald-400" /> {t}</li>
              ))}
            </ul>
          </div>
          <MockDashboard />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="max-w-2xl">
          <div className="eyebrow">O que ele faz</div>
          <h2 className="mt-2 text-3xl font-bold tracking-tight">Feito para quem paga fornecedor de várias empresas ao mesmo tempo</h2>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-slate-200 p-6 transition hover:border-brand-300 hover:shadow-lg hover:shadow-brand-900/5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-5 w-5" /></span>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-[#f6f7f5]">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-20 lg:grid-cols-2">
          <div>
            <div className="eyebrow">Para quem usa agente de IA</div>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">Seu agente cuida das contas</h2>
            <p className="mt-4 text-slate-600">
              O Pagô tem um servidor MCP. Gere uma chave em “MCP e API”, cole na configuração do Claude, Cursor ou do seu agente e peça:
              “o que vence esta semana?”, “cadastra esse boleto na Alfa”, “marca como paga a nota 12345”.
            </p>
          </div>
          <pre className="overflow-x-auto rounded-2xl bg-ink-950 p-5 text-[13px] leading-relaxed text-emerald-200 shadow-xl"><code>{`{
  "mcpServers": {
    "pago": {
      "url": "https://pagou.fabweb.io/api/mcp",
      "headers": {
        "Authorization": "Bearer pago_••••••••"
      }
    }
  }
}`}</code></pre>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20 text-center">
        <h2 className="text-3xl font-bold tracking-tight">Comece pela planilha que você já tem</h2>
        <p className="mx-auto mt-3 max-w-xl text-slate-600">Entre com o Google, diga quantos CNPJs você tem e importe. Em dois minutos o painel está de pé.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href={loggedIn ? "/painel" : "/entrar"} className="btn px-5 py-3 text-base">{loggedIn ? "Abrir o painel" : "Entrar com Google"}</Link>
        </div>
      </section>

      <footer className="border-t border-slate-200">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-sm text-slate-500">
          <Logo className="text-sm" />
          <span>Código aberto · grátis para uso não comercial · <a className="underline" href={`${GITHUB}/blob/main/LICENSE-COMERCIAL.md`}>licença comercial</a></span>
        </div>
      </footer>
    </div>
  );
}
