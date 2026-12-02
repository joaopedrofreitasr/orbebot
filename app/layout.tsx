import type { Metadata } from "next";
import { Caveat, Inter, STIX_Two_Text } from "next/font/google";
import "./globals.css";

// Interface: Inter 400–700 (fonte variável).
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

// Títulos da lousa e destaques manuscritos: Caveat 500 e 700.
const caveat = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
  weight: ["500", "700"],
  display: "swap",
  preload: false,
});

// Matemática: STIX Two Text (itálico, com o normal para números e operadores).
const stix = STIX_Two_Text({
  variable: "--font-stix",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "Orbe",
  description: "Seu professor de matemática com IA.",
  icons: { icon: "/orbe-3d.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${caveat.variable} ${stix.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
