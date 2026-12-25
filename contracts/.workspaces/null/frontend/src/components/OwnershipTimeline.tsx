import {
  ArrowRightLeft,
  CheckCircle2,
  Gavel,
  Sparkles,
  Tag,
  XCircle,
} from "lucide-react";
import { OwnershipEventItem, formatEth, shortAddr } from "@/lib/api";

const EVENT_STYLE: Record<
  string,
  { label: string; color: string; icon: React.ReactNode }
> = {
  MINTED: {
    label: "Minted",
    color: "text-violet-300 bg-violet-500/15 border-violet-500/30",
    icon: <Sparkles className="h-4 w-4" />,
  },
  LISTED: {
    label: "Listed for Sale",
    color: "text-cyan-300 bg-cyan-500/15 border-cyan-500/30",
    icon: <Tag className="h-4 w-4" />,
  },
  SOLD: {
    label: "Sold",
    color: "text-emerald-300 bg-emerald-500/15 border-emerald-500/30",
    icon: <CheckCircle2 className="h-4 w-4" />,
  },
  CANCELED: {
    label: "Listing Canceled",
    color: "text-slate-300 bg-slate-500/15 border-slate-500/30",
    icon: <XCircle className="h-4 w-4" />,
  },
  AUCTION_CREATED: {
    label: "Auction Started",
    color: "text-amber-300 bg-amber-500/15 border-amber-500/30",
    icon: <Gavel className="h-4 w-4" />,
  },
  BID_PLACED: {
    label: "Bid Placed",
    color: "text-amber-200 bg-amber-500/10 border-amber-400/20",
    icon: <Gavel className="h-4 w-4" />,
  },
  AUCTION_ENDED: {
    label: "Auction Settled",
    color: "text-emerald-300 bg-emerald-500/15 border-emerald-500/30",
    icon: <CheckCircle2 className="h-4 w-4" />,
  },
  TRANSFER: {
    label: "Transferred",
    color: "text-blue-300 bg-blue-500/15 border-blue-500/30",
    icon: <ArrowRightLeft className="h-4 w-4" />,
  },
};

export function OwnershipTimeline({
  history,
}: {
  history: OwnershipEventItem[];
}) {
  if (!history.length) {
    return (
      <p className="text-sm text-slate-400">No on-chain events indexed yet.</p>
    );
  }

  return (
    <div className="space-y-3">
      {history.map((item) => {
        const style = EVENT_STYLE[item.eventType] || EVENT_STYLE.TRANSFER;
        return (
          <div
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl border ${style.color}`}
              >
                {style.icon}
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  {style.label}
                </p>
                <p className="text-xs text-slate-400">
                  From{" "}
                  <span className="font-mono text-slate-300">
                    {shortAddr(item.fromAddress)}
                  </span>{" "}
                  →{" "}
                  <span className="font-mono text-slate-300">
                    {shortAddr(item.toAddress)}
                  </span>
                </p>
              </div>
            </div>

            <div className="text-right">
              {item.priceWei && item.priceWei !== "0" && (
                <p className="text-sm font-semibold text-emerald-300">
                  {formatEth(item.priceWei)} ETH
                </p>
              )}
              <p className="text-[11px] font-mono text-slate-500">
                Block #{item.blockNumber}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
