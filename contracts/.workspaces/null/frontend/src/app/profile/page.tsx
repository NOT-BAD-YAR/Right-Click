"use client";

import { useCallback, useEffect, useState } from "react";
import { ethers } from "ethers";
import { Coins, Wallet } from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import { AssetItem, fetchProfile, shortAddr } from "@/lib/api";
import { getMarketplaceContract } from "@/lib/contracts";
import { NFTCard } from "@/components/NFTCard";

export default function ProfilePage() {
  const { address, balanceEth, signer, connectWallet, refreshBalance } =
    useWallet();

  const [tab, setTab] = useState<"owned" | "created">("owned");
  const [owned, setOwned] = useState<AssetItem[]>([]);
  const [created, setCreated] = useState<AssetItem[]>([]);
  const [isPlatformOwner, setIsPlatformOwner] = useState(false);
  const [accumulatedFeesEth, setAccumulatedFeesEth] = useState("0");
  const [withdrawing, setWithdrawing] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!address) return;
    try {
      const data = await fetchProfile(address);
      setOwned(data.owned);
      setCreated(data.created);
    } catch {
      setOwned([]);
      setCreated([]);
    }
  }, [address]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (!signer || !address) return;
    const mkt = getMarketplaceContract(signer);
    Promise.all([mkt.owner(), mkt.accumulatedFees()])
      .then(([ownerAddr, fees]: [string, bigint]) => {
        setIsPlatformOwner(ownerAddr.toLowerCase() === address.toLowerCase());
        setAccumulatedFeesEth(ethers.formatEther(fees));
      })
      .catch(() => {});
  }, [signer, address]);

  const handleWithdrawFees = async () => {
    if (!signer || !address) return;
    setWithdrawing(true);
    try {
      const mkt = getMarketplaceContract(signer);
      const tx = await mkt.withdrawPlatformFees(address);
      await tx.wait();
      setAccumulatedFeesEth("0");
      await refreshBalance();
    } finally {
      setWithdrawing(false);
    }
  };

  if (!address) {
    return (
      <div className="glass-card mx-auto max-w-lg rounded-3xl p-10 text-center space-y-4">
        <Wallet className="mx-auto h-12 w-12 text-violet-400" />
        <h1 className="text-2xl font-bold text-white">Connect Your Wallet</h1>
        <p className="text-sm text-slate-400">
          Connect MetaMask to view your owned NFTs, created works, and resell
          items on the marketplace.
        </p>
        <button
          onClick={connectWallet}
          className="rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-6 py-3 text-sm font-semibold text-white"
        >
          Connect MetaMask
        </button>
      </div>
    );
  }

  const displayed = tab === "owned" ? owned : created;

  return (
    <div className="space-y-8">
      <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <p className="text-xs uppercase tracking-wider text-slate-400">
            Connected Wallet
          </p>
          <h1 className="mt-1 font-mono text-xl font-bold text-white">
            {shortAddr(address)}
          </h1>
          <p className="mt-1 text-sm text-emerald-300">{balanceEth} ETH</p>
        </div>

        {isPlatformOwner && (
          <div className="flex items-center gap-4 rounded-2xl border border-violet-500/30 bg-violet-500/10 p-4">
            <div>
              <p className="text-xs text-violet-300">
                Platform Fees Earned (Owner)
              </p>
              <p className="text-lg font-bold text-white">
                {accumulatedFeesEth} ETH
              </p>
            </div>
            <button
              onClick={handleWithdrawFees}
              disabled={withdrawing || Number(accumulatedFeesEth) <= 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
            >
              <Coins className="h-4 w-4" />
              {withdrawing ? "Withdrawing..." : "Withdraw"}
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-3">
        <button
          onClick={() => setTab("owned")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === "owned"
              ? "bg-violet-600 text-white"
              : "bg-white/5 text-slate-300 hover:bg-white/10"
          }`}
        >
          Owned ({owned.length})
        </button>
        <button
          onClick={() => setTab("created")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === "created"
              ? "bg-violet-600 text-white"
              : "bg-white/5 text-slate-300 hover:bg-white/10"
          }`}
        >
          Created ({created.length})
        </button>
      </div>

      {displayed.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center text-slate-400">
          No NFTs in this tab yet.
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {displayed.map((asset) => (
            <NFTCard key={asset.tokenId} asset={asset} />
          ))}
        </div>
      )}
    </div>
  );
}
