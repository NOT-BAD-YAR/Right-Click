import type { Metadata } from "next";
import "./globals.css";
import { WalletProvider } from "@/context/WalletContext";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "AetherVault | AI-Verified NFT Marketplace",
  description:
    "Create, verify originality with AI, mint, buy, auction, and resell NFTs with full on-chain ownership history.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#070A12] bg-hero-glow text-slate-100 antialiased">
        <WalletProvider>
          <Navbar />
          <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
            {children}
          </main>
        </WalletProvider>
      </body>
    </html>
  );
}
