import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Pagô · contas a pagar de todas as suas empresas", template: "%s · Pagô" },
  description:
    "Contas a pagar de vários CNPJs num painel só. NF-e direto da SEFAZ, boletos lidos sozinhos e um servidor MCP para o seu agente de IA.",
  openGraph: {
    title: "Pagô",
    description: "Contas a pagar de vários CNPJs num painel só. NF-e da SEFAZ, boletos e MCP.",
    type: "website",
    locale: "pt_BR",
  },
};

export const viewport: Viewport = { themeColor: "#047857" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
      </head>
      <body>{children}</body>
    </html>
  );
}
