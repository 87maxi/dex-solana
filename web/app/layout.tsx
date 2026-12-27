import type { Metadata } from "next";
import { Inter, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

// Inter for body text - maximum readability with clean, modern aesthetic
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

// Space Grotesk for headings - distinctive character with Web3 appeal
const spaceGrotesk = Space_Grotesk({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

// JetBrains Mono for numbers and technical data - excellent legibility
const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "DEX | Decentralized Exchange Protocol",
  description:
    "Swap tokens, provide liquidity, and earn fees on a trustless AMM",
  keywords: ["solana", "dex", "defi", "swap", "liquidity", "crypto"],
  authors: [{ name: "DEX Protocol" }],
  openGraph: {
    title: "DEX | Decentralized Exchange Protocol",
    description: "Swap tokens, provide liquidity, and earn fees on a trustless AMM",
    type: "website",
    locale: "en_US",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-gradient-to-b from-background to-background/95 font-sans text-foreground selection:bg-teal/20 selection:text-teal-900">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
