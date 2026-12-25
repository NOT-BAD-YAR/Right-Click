"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, Sparkles, Wallet } from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { shortAddr } from "@/lib/api";

export function Navbar() {
  const pathname = usePathname();
  const {
    address,
    balanceEth,
    isWrongNetwork,
    isConnecting,
    connectWallet,
    switchToHardhat,
  } = useWallet();

  const navLink = (href: string, label: string) => {
    const active = pathname === href;
    return (
      <Link
        href={href}
        className={`px-3.5 py-2 rounded-xl text-sm font-medium transition ${
          active
            ? "bg-violet-500/20 text-violet-300 border border-violet-500/30"
            : "text-slate-300 hover:text-white hover:bg-white/5"
        }`}
      >
        {label}
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#070A12]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 shadow-lg shadow-violet-500/25">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight">
              Aether<span className="gradient-text">Vault</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1.5 md:flex">
            {navLink("/explore", "Explore")}
            {navLink("/create", "Create & Mint")}
            {navLink("/profile", "My Portfolio")}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {isWrongNetwork && (
            <button
              onClick={switchToHardhat}
              className="flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 transition"
            >
              <AlertTriangle className="h-4 w-4" />
              Switch to Hardhat (31337)
            </button>
          )}

          {address ? (
            <Link
              href="/profile"
              className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-sm hover:border-violet-400/40 transition"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              <span className="font-semibold text-emerald-300">
                {balanceEth} ETH
              </span>
              <span className="text-slate-400">|</span>
              <span className="font-mono text-slate-200">
                {shortAddr(address)}
              </span>
            </Link>
          ) : (
            <button
              onClick={connectWallet}
              disabled={isConnecting}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-violet-500/25 hover:opacity-90 disabled:opacity-50 transition"
            >
              <Wallet className="h-4 w-4" />
              {isConnecting ? "Connecting..." : "Connect Wallet"}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
