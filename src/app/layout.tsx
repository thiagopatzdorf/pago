import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pagô · contas a pagar",
  description: "Contas a pagar de várias empresas num lugar só. Open source.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
