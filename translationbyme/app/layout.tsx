import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "စာပေနန်းတော် AI Translator & Novel Studio",
  description: "Soft Pastel AI Novel Translator, Proofreader & Library Platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="my">
      <body>{children}</body>
    </html>
  );
}
