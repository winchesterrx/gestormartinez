import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Central de Gestão Técnica — FIORILLI | MARTINEZ & CARVALHO",
  description:
    "Sistema corporativo interno de gestão técnica de clientes, módulos, infraestrutura, acessos protegidos e base de conhecimento.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="bg-[#F1F5F9] text-[#0F172A] antialiased selection:bg-sky-200 selection:text-slate-900">
        {children}
      </body>
    </html>
  );
}

