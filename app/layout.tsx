import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Arremate — Operação Omnichannel",
  description:
    "Demonstração interativa de operação pós-compra: distribuição, fulfillment, retirada, entrega e logística reversa.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased">{children}</body>
    </html>
  );
}
