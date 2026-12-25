"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { AssetItem, fetchAssets } from "@/lib/api";
import { NFTCard } from "@/components/NFTCard";

const CATEGORIES = [
  "All",
  "Digital Art",
  "Photography",
  "Music",
  "Videos",
  "3D Models",
  "Digital Collectibles",
  "Gaming Assets",
  "Digital Certificates",
  "Tokenized Physical",
];

export default function ExplorePage() {
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [category, setCategory] = useState("All");
  const [saleFilter, setSaleFilter] = useState<"all" | "fixed" | "auction">(
    "all"
  );
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchAssets({ category, search })
      .then(setAssets)
      .catch(() => setAssets([]))
      .finally(() => setLoading(false));
  }, [category, search]);

  const filtered = assets.filter((a) => {
    if (saleFilter === "fixed") return (a.listings?.length ?? 0) > 0;
    if (saleFilter === "auction") return (a.auctions?.length ?? 0) > 0;
    return true;
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Explore Marketplace</h1>
          <p className="text-sm text-slate-400">
            Browse verified creations, fixed-price drops, and live auctions
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search artworks..."
              className="w-64 rounded-xl border border-white/10 bg-white/5 py-2 pl-9 pr-4 text-sm text-white placeholder-slate-400 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <select
            value={saleFilter}
            onChange={(e) =>
              setSaleFilter(e.target.value as "all" | "fixed" | "auction")
            }
            className="rounded-xl border border-white/10 bg-[#0F1629] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
          >
            <option value="all">All Status</option>
            <option value="fixed">Buy Now</option>
            <option value="auction">Live Auction</option>
          </select>
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              category === cat
                ? "bg-violet-600 text-white shadow-md shadow-violet-500/25"
                : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="glass-card h-80 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center text-slate-400">
          No matching NFTs found.
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((asset) => (
            <NFTCard key={asset.tokenId} asset={asset} />
          ))}
        </div>
      )}
    </div>
  );
}
