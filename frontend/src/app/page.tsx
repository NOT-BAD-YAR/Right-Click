"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, History, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { AssetItem, fetchAssets } from "@/lib/api";
import { NFTCard } from "@/components/NFTCard";

export default function HomePage() {
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAssets()
      .then((data) => setAssets(data.slice(0, 8)))
      .catch(() => setAssets([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-14">
      {/* Hero */}
      <section className="glass-card relative overflow-hidden rounded-3xl p-8 sm:p-12">
        <div className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3.5 py-1.5 text-xs font-medium text-violet-300">
            <Sparkles className="h-3.5 w-3.5" />
            AI-Verified Originality + On-Chain Provenance
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
            Mint, Collect &amp; Trade{" "}
            <span className="gradient-text">Unique Creations</span>
          </h1>

          <p className="text-base text-slate-300 sm:text-lg">
            Upload digital art, photography, music, videos, 3D models, gaming
            assets, or tokenized physical items. Every upload is screened by AI
            for duplicates before minting and tracked transparently on-chain.
          </p>

          <div className="flex flex-wrap gap-4 pt-2">
            <Link
              href="/explore"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-500/25 hover:opacity-90 transition"
            >
              Explore Marketplace
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/create"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10 transition"
            >
              Create &amp; Mint NFT
            </Link>
          </div>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <ShieldCheck className="h-6 w-6 text-emerald-400" />
            <h3 className="mt-2 font-semibold text-white">
              AI Duplicate Guard
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Perceptual hashing &amp; visual embeddings block stolen or copied
              artwork before minting.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <Zap className="h-6 w-6 text-amber-400" />
            <h3 className="mt-2 font-semibold text-white">
              Instant Sales &amp; Auctions
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              List at a fixed price or launch a timed auction with automatic
              creator royalties.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <History className="h-6 w-6 text-cyan-400" />
            <h3 className="mt-2 font-semibold text-white">
              Ownership History
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Every mint, bid, sale, and resale is indexed into a verifiable
              provenance timeline.
            </p>
          </div>
        </div>
      </section>

      {/* Featured Drops */}
      <section className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-white">Latest Creations</h2>
            <p className="text-sm text-slate-400">
              Freshly minted &amp; indexed from your blockchain
            </p>
          </div>
          <Link
            href="/explore"
            className="text-sm font-medium text-violet-300 hover:text-violet-200"
          >
            View all →
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="glass-card h-80 animate-pulse rounded-2xl"
              />
            ))}
          </div>
        ) : assets.length === 0 ? (
          <div className="glass-card rounded-2xl p-10 text-center">
            <p className="text-slate-300">No NFTs minted yet.</p>
            <Link
              href="/create"
              className="mt-4 inline-block rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              Mint Your First Creation
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {assets.map((asset) => (
              <NFTCard key={asset.tokenId} asset={asset} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
