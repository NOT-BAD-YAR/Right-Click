import Link from "next/link";
import { Gavel, Tag } from "lucide-react";
import { AssetItem, formatEth, shortAddr } from "@/lib/api";
import { MediaRenderer } from "./MediaRenderer";

export function NFTCard({ asset }: { asset: AssetItem }) {
  const activeListing = asset.listings?.[0];
  const activeAuction = asset.auctions?.[0];

  return (
    <Link
      href={`/asset/${asset.tokenId}`}
      className="glass-card group flex flex-col overflow-hidden rounded-2xl transition duration-300 hover:-translate-y-1 hover:border-violet-500/40 hover:shadow-2xl hover:shadow-violet-500/10"
    >
      <div className="relative overflow-hidden">
        <MediaRenderer
          mediaUrl={asset.mediaUrl}
          mediaType={asset.mediaType}
          name={asset.name}
          className="h-60 w-full"
        />
        <span className="absolute right-3 top-3 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-md">
          {asset.category}
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-base font-semibold text-white">
              {asset.name}
            </h3>
            <span className="text-xs font-mono text-slate-400">
              #{asset.tokenId}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Owner:{" "}
            <span className="font-mono text-slate-300">
              {shortAddr(asset.currentOwner)}
            </span>
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
          {activeListing ? (
            <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-300">
              <Tag className="h-4 w-4" />
              {formatEth(activeListing.priceWei)} ETH
            </div>
          ) : activeAuction ? (
            <div className="flex items-center gap-1.5 text-sm font-semibold text-amber-300">
              <Gavel className="h-4 w-4" />
              {activeAuction.highestBidWei
                ? `${formatEth(activeAuction.highestBidWei)} ETH`
                : `Min ${formatEth(activeAuction.minPriceWei)} ETH`}
            </div>
          ) : (
            <span className="text-xs text-slate-500">Not listed</span>
          )}

          <span className="rounded-lg bg-white/5 px-2.5 py-1 text-xs font-medium text-violet-300 group-hover:bg-violet-500/20">
            View
          </span>
        </div>
      </div>
    </Link>
  );
}
