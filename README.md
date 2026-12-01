# Pagô

**Contas a pagar de várias empresas (vários CNPJs) num lugar só.** Código aberto, feito no Brasil.
Grátis para uso não comercial; uso comercial com licença paga (veja [Licença](#licença)).

O Pagô junta as notas e os boletos dos seus fornecedores, de todas as suas empresas, num painel só:
o que vence hoje, o que vence na semana, o que já venceu e quanto você deve para cada fornecedor.

> Status: primeira versão pública (v0.1). Está funcionando, mas ainda é cedo. Abra uma issue com o que faltou ou deu errado.

## O que já faz

- **Login com Google** e **aprovação manual**: quem entra fica pendente até um administrador aprovar.
- **Organizações**: cada organização tem as suas empresas, fornecedores, notas, contas e certificados. Nada é compartilhado entre organizações.
- **Várias empresas por organização** (um CNPJ por empresa) e **painel consolidado** de todas elas.
- **Contas a pagar** no mesmo formato da planilha que muita gente usa: EMPRESA, FORNECEDOR, ITEM, NOTA FISCAL, EMISSÃO, VALOR, VENCIMENTO, SITUAÇÃO e PRAZO. Filtros, busca, marcar como pago, exportar CSV.
- **Importar a planilha atual** (.xlsx ou .csv), sem duplicar linhas.
- **Importar XML de NF-e**: cada duplicata da nota (`cobr/dup`) vira uma conta com o vencimento certo.
- **Buscar as NF-e na SEFAZ** com o certificado A1 de cada empresa (`NFeDistribuicaoDFe`), manifestando “Ciência da Operação” para receber o XML completo. Roda por cron e por botão.
- **Boletos**: lê linha digitável e código de barras (bancário e arrecadação, com o fator de vencimento novo de 2025) e acha a linha dentro do PDF do boleto para ligar à conta certa.

## Segurança e segregação

- Todo dado de negócio tem `org_id`, e toda consulta passa pelo `org_id` da organização da qual o usuário é membro (`requireOrg()` em `src/lib/session.ts`). Os testes em `tests/tenancy.test.ts` cobrem isso.
- O certificado A1 (.pfx) e a senha são cifrados com **AES-256-GCM** usando uma chave derivada (HKDF) da `PAGO_MASTER_KEY` **e do id da organização**, com o id também como dado autenticado. Um certificado copiado para outra organização não decifra. Ver `src/lib/crypto.ts`.
- Nenhum certificado, senha ou segredo vai para o repositório: `.gitignore` bloqueia `.env*`, `*.pfx`, `*.p12`, `*.pem` e `*.key`.
- O administrador da plataforma aprova pessoas, mas não vê dados de organizações das quais não participa.
- Achou um problema de segurança? Veja [SECURITY.md](SECURITY.md).

## MCP (para agentes de IA)

O Pagô tem um servidor MCP (Streamable HTTP) em `/api/mcp`. Gere uma chave em **MCP e API** e configure o seu agente:

```json
{ "mcpServers": { "pago": { "type": "http", "url": "https://SEU_DOMINIO/api/mcp",
  "headers": { "Authorization": "Bearer pago_..." } } } }
```

Ferramentas: `resumo_painel`, `listar_empresas`, `criar_empresa`, `listar_contas`, `criar_conta`, `marcar_paga`,
`atualizar_conta`, `ler_boleto`, `importar_nfe_xml`, `importar_planilha_csv` e `listar_fornecedores`.
A chave só enxerga a organização em que foi criada, com as permissões de quem a criou.

## Rodando localmente

Requisitos: Node 20+ e Postgres 14+.

```bash
git clone https://github.com/thiagopatzdorf/pago && cd pago
npm install
cp .env.example .env.local   # preencha as variáveis
npm run db:migrate           # cria as tabelas
npm run dev                  # http://localhost:3000
```

O primeiro usuário que entrar vira administrador (ou defina `PAGO_ADMIN_EMAILS`).

Para deixar uma organização pronta (empresas, dono, convidados e a planilha importada):

```bash
npx tsx scripts/seed-org.ts --org "Minha Holding" --dono voce@empresa.com --convites a@x.com,b@x.com --planilha contas.xlsx
```

### Login com Google

1. Em <https://console.cloud.google.com/apis/credentials>, crie um **ID do cliente OAuth** do tipo “Aplicativo da Web”.
2. URI de redirecionamento autorizado: `http://localhost:3000/api/auth/callback/google` (e a do seu domínio em produção).
3. Coloque o ID e a chave secreta em `AUTH_GOOGLE_ID` e `AUTH_GOOGLE_SECRET`.

## Publicando (Vercel + Neon)

1. Crie um banco Postgres no [Neon](https://neon.tech) (o plano grátis serve) e copie a connection string.
2. Importe o repositório na [Vercel](https://vercel.com/new) e configure as variáveis do `.env.example`.
3. O `vercel.json` já roda as migrações antes de cada build.
4. Adicione `https://SEU_DOMINIO/api/auth/callback/google` no cliente OAuth do Google.

O `vercel.json` agenda a busca na SEFAZ uma vez por dia (limite do plano Hobby). No plano Pro, troque para `7 * * * *` para buscar de hora em hora. A SEFAZ pede no mínimo 1 hora entre consultas sem novidades, e o Pagô já respeita isso.

## Variáveis de ambiente

| Variável | Para quê |
| --- | --- |
| `DATABASE_URL` | Postgres |
| `AUTH_SECRET` | Segredo do Auth.js (`openssl rand -base64 32`) |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | OAuth do Google |
| `PAGO_MASTER_KEY` | Chave mestra que cifra os certificados (32 bytes em base64). Guarde bem: sem ela os certificados precisam ser reenviados |
| `PAGO_ADMIN_EMAILS` | E-mails que entram já aprovados como administradores |
| `PAGO_PREAPPROVED_EMAILS` | E-mails que entram já aprovados (sem ser admin). Convidados por uma organização também entram direto |
| `SEFAZ_AMBIENTE` | `producao` ou `homologacao` |
| `CRON_SECRET` | Protege `/api/cron/sefaz` |

## Como está organizado

```
src/
  app/                 telas (Next.js App Router) e server actions
  db/schema.ts         tabelas (Drizzle ORM)
  lib/boleto.ts        linha digitável e código de barras
  lib/nfe.ts           leitura do XML da NF-e e do resumo da SEFAZ
  lib/spreadsheet.ts   importação da planilha
  lib/crypto.ts        cifra por organização
  lib/sefaz/           certificado A1, SOAP com mTLS, DistDFe e manifestação
  lib/services/        regras de negócio, sempre recebendo o orgId
tests/                 vitest (os testes de banco rodam com TEST_DATABASE_URL)
```

## Testes

```bash
npm test                                                   # unitários
TEST_DATABASE_URL=postgres://.../pago_test npm test        # inclui segregação no Postgres
```

## Próximos passos

- DDA (boletos registrados contra o CNPJ) via API dos bancos.
- Conciliação com o extrato (Open Finance / OFX).
- Aprovação de pagamento em dois passos e alçadas.
- Alertas por e-mail/WhatsApp do que vence no dia.
- Anexar o PDF do boleto e da nota à conta.

Contribuições são bem-vindas: abra uma issue antes de PRs grandes.

## Licença

Licença dupla:

- **Uso não comercial: grátis**, sob a [PolyForm Noncommercial 1.0.0](LICENSE) (pessoal, estudo, testes, ONGs, escolas, órgãos públicos).
- **Uso comercial: pago.** Para usar numa empresa com fins lucrativos, oferecer como serviço ou revender, veja [LICENSE-COMERCIAL.md](LICENSE-COMERCIAL.md).

O código é aberto para ler, testar e contribuir, mas não é “open source” no sentido da OSI, porque o uso comercial depende de licença.
