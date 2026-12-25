"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ethers } from "ethers";
import {
  Clock,
  Gavel,
  History,
  Loader2,
  ShieldCheck,
  Tag,
  Wallet,
} from "lucide-react";
import { useWallet } from "@/context/WalletContext";
import {
  AssetItem,
  OwnershipEventItem,
  fetchAssetDetail,
  formatEth,
  shortAddr,
} from "@/lib/api";
import {
  CONTRACTS,
  getMarketplaceContract,
  getNFTContract,
} from "@/lib/contracts";
import { MediaRenderer } from "@/components/MediaRenderer";
import { OwnershipTimeline } from "@/components/OwnershipTimeline";

export default function AssetDetailPage() {
  const params = useParams<{ id: string }>();
  const tokenId = params.id;
  const {
    address,
    signer,
    isWrongNetwork,
    connectWallet,
    switchToHardhat,
    refreshBalance,
  } = useWallet();

  const [asset, setAsset] = useState<AssetItem | null>(null);
  const [history, setHistory] = useState<OwnershipEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [txStatus, setTxStatus] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // Listing / Auction / Bid form states
  const [saleMode, setSaleMode] = useState<"fixed" | "auction">("fixed");
  const [priceInput, setPriceInput] = useState("1");
  const [durationMins, setDurationMins] = useState("10");
  const [bidInput, setBidInput] = useState("");
  const [pendingRefundEth, setPendingRefundEth] = useState("0");

  const loadData = useCallback(async () => {
    try {
      const data = await fetchAssetDetail(tokenId);
      setAsset(data.asset);
      setHistory(data.history);
    } catch {
      setAsset(null);
    } finally {
      setLoading(false);
    }
  }, [tokenId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!signer || !address) return;
    const mkt = getMarketplaceContract(signer);
    mkt
      .pendingReturns(address)
      .then((val: bigint) => setPendingRefundEth(ethers.formatEther(val)))
      .catch(() => {});
  }, [signer, address, asset]);

  const runTx = async (label: string, fn: () => Promise<void>) => {
    setErrorMsg("");
    if (!address || !signer) {
      await connectWallet();
      return;
    }
    if (isWrongNetwork) {
      await switchToHardhat();
      return;
    }
    setBusy(true);
    setTxStatus(label);
    try {
      await fn();
      await refreshBalance();
      setTxStatus("Syncing blockchain indexer...");
      setTimeout(() => {
        loadData();
        setTxStatus("");
      }, 2200);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Transaction failed");
      setTxStatus("");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="glass-card h-96 animate-pulse rounded-3xl" />;
  }

  if (!asset) {
    return (
      <div className="glass-card rounded-3xl p-12 text-center text-slate-300">
        NFT #{tokenId} not found yet. If you just minted it, wait 2 seconds and
        refresh.
      </div>
    );
  }

  const activeListing = asset.listings?.[0];
  const activeAuction = asset.auctions?.[0];
  const isOwner =
    address?.toLowerCase() === asset.currentOwner.toLowerCase();
  const isListingSeller =
    address?.toLowerCase() === activeListing?.seller.toLowerCase();
  const isAuctionSeller =
    address?.toLowerCase() === activeAuction?.seller.toLowerCase();
  const auctionEnded =
    activeAuction && new Date(activeAuction.endTime).getTime() <= Date.now();

  const handleListOrAuction = () =>
    runTx("1/2 Approving Marketplace in MetaMask...", async () => {
      if (!signer) return;
      const nft = getNFTContract(signer);
      const mkt = getMarketplaceContract(signer);

      const approved = await nft.getApproved(asset.tokenId);
      if (
        approved.toLowerCase() !== CONTRACTS.marketplaceAddress.toLowerCase()
      ) {
        const approveTx = await nft.approve(
          CONTRACTS.marketplaceAddress,
          asset.tokenId
        );
        await approveTx.wait();
      }

      const weiPrice = ethers.parseEther(priceInput || "0");
      if (saleMode === "fixed") {
        setTxStatus("2/2 Listing NFT at fixed price...");
        const tx = await mkt.listItem(
          CONTRACTS.nftAddress,
          asset.tokenId,
          weiPrice
        );
        await tx.wait();
      } else {
        setTxStatus("2/2 Starting timed auction...");
        const secs = Math.max(60, Number(durationMins || 10) * 60);
        const tx = await mkt.createAuction(
          CONTRACTS.nftAddress,
          asset.tokenId,
          weiPrice,
          secs
        );
        await tx.wait();
      }
    });

  const handleBuy = () =>
    runTx("Confirm purchase in MetaMask...", async () => {
      if (!signer || !activeListing) return;
      const mkt = getMarketplaceContract(signer);
      const tx = await mkt.buyItem(activeListing.listingId, {
        value: BigInt(activeListing.priceWei),
      });
      await tx.wait();
    });

  const handleCancelListing = () =>
    runTx("Canceling listing...", async () => {
      if (!signer || !activeListing) return;
      const mkt = getMarketplaceContract(signer);
      const tx = await mkt.cancelListing(activeListing.listingId);
      await tx.wait();
    });

  const handlePlaceBid = () =>
    runTx("Placing bid in MetaMask...", async () => {
      if (!signer || !activeAuction) return;
      const mkt = getMarketplaceContract(signer);
      const tx = await mkt.placeBid(activeAuction.auctionId, {
        value: ethers.parseEther(bidInput || "0"),
      });
      await tx.wait();
    });

  const handleEndAuction = () =>
    runTx("Settling auction...", async () => {
      if (!signer || !activeAuction) return;
      const mkt = getMarketplaceContract(signer);
      const tx = await mkt.endAuction(activeAuction.auctionId);
      await tx.wait();
    });

  const handleWithdrawRefund = () =>
    runTx("Withdrawing outbid refund...", async () => {
      if (!signer) return;
      const mkt = getMarketplaceContract(signer);
      const tx = await mkt.withdrawBidRefund();
      await tx.wait();
      setPendingRefundEth("0");
    });

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Left: Media Preview */}
      <div className="lg:col-span-6 space-y-6">
        <div className="glass-card overflow-hidden rounded-3xl">
          <MediaRenderer
            mediaUrl={asset.mediaUrl}
            mediaType={asset.mediaType}
            name={asset.name}
            className="h-[440px] w-full"
          />
        </div>

        <div className="glass-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">Details</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-white/[0.03] p-3">
              <p className="text-slate-400">Token ID</p>
              <p className="mt-0.5 font-mono font-semibold text-white">
                #{asset.tokenId}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <p className="text-slate-400">Creator Royalty</p>
              <p className="mt-0.5 font-semibold text-violet-300">
                {(asset.royaltyBps / 100).toFixed(1)}%
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <p className="text-slate-400">Original Creator</p>
              <p className="mt-0.5 font-mono text-slate-200">
                {shortAddr(asset.creator)}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] p-3">
              <p className="text-slate-400">Current Owner</p>
              <p className="mt-0.5 font-mono text-emerald-300">
                {shortAddr(asset.currentOwner)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Info, Trading Actions & Ownership History */}
      <div className="lg:col-span-6 space-y-6">
        <div className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="rounded-full border border-violet-500/30 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-300">
              {asset.category}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
              <ShieldCheck className="h-4 w-4" /> AI Verified Unique
            </span>
          </div>

          <h1 className="text-3xl font-bold text-white">{asset.name}</h1>
          {asset.description && (
            <p className="text-sm text-slate-300">{asset.description}</p>
          )}

          {/* Active Fixed-Price Listing */}
          {activeListing && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 space-y-4">
              <div>
                <p className="text-xs text-emerald-300/80">Current Price</p>
                <p className="text-3xl font-bold text-white">
                  {formatEth(activeListing.priceWei)} ETH
                </p>
              </div>
              {isListingSeller ? (
                <button
                  onClick={handleCancelListing}
                  disabled={busy}
                  className="w-full rounded-xl border border-rose-500/40 bg-rose-500/20 py-3 text-sm font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50"
                >
                  Cancel Listing
                </button>
              ) : (
                <button
                  onClick={handleBuy}
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-500/20 hover:opacity-90 disabled:opacity-50"
                >
                  <Wallet className="h-4 w-4" />
                  Buy Now for {formatEth(activeListing.priceWei)} ETH
                </button>
              )}
            </div>
          )}

          {/* Active Auction */}
          {activeAuction && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-amber-300/80">
                    {activeAuction.highestBidWei
                      ? "Current Highest Bid"
                      : "Minimum Bid"}
                  </p>
                  <p className="text-3xl font-bold text-white">
                    {formatEth(
                      activeAuction.highestBidWei || activeAuction.minPriceWei
                    )}{" "}
                    ETH
                  </p>
                </div>
                <div className="text-right text-xs text-amber-200">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {auctionEnded
                      ? "Auction Ended"
                      : `Ends ${new Date(activeAuction.endTime).toLocaleTimeString()}`}
                  </span>
                </div>
              </div>

              {auctionEnded ? (
                <button
                  onClick={handleEndAuction}
                  disabled={busy}
                  className="w-full rounded-xl bg-amber-500 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  Settle Auction &amp; Transfer NFT
                </button>
              ) : !isAuctionSeller ? (
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={bidInput}
                    onChange={(e) => setBidInput(e.target.value)}
                    placeholder="Bid in ETH"
                    className="flex-1 rounded-xl border border-white/15 bg-black/30 px-4 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    onClick={handlePlaceBid}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                  >
                    <Gavel className="h-4 w-4" /> Place Bid
                  </button>
                </div>
              ) : (
                <p className="text-xs text-amber-200/80">
                  Your auction is live. You can settle it after the timer ends.
                </p>
              )}
            </div>
          )}

          {/* Outbid Refund Banner */}
          {Number(pendingRefundEth) > 0 && (
            <div className="flex items-center justify-between rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4">
              <p className="text-xs text-cyan-200">
                You have{" "}
                <span className="font-bold">{pendingRefundEth} ETH</span>{" "}
                available from an outbid refund.
              </p>
              <button
                onClick={handleWithdrawRefund}
                disabled={busy}
                className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Withdraw
              </button>
            </div>
          )}

          {/* Owner Resell / List Panel */}
          {isOwner && !activeListing && !activeAuction && (
            <div className="rounded-2xl border border-white/15 bg-white/[0.03] p-5 space-y-4">
              <h3 className="text-sm font-semibold text-white">
                List or Resell This NFT
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSaleMode("fixed")}
                  className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${
                    saleMode === "fixed"
                      ? "bg-violet-600 text-white"
                      : "bg-white/5 text-slate-300"
                  }`}
                >
                  <Tag className="mr-1 inline h-3.5 w-3.5" /> Fixed Price
                </button>
                <button
                  type="button"
                  onClick={() => setSaleMode("auction")}
                  className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${
                    saleMode === "auction"
                      ? "bg-amber-500 text-slate-950"
                      : "bg-white/5 text-slate-300"
                  }`}
                >
                  <Gavel className="mr-1 inline h-3.5 w-3.5" /> Timed Auction
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    {saleMode === "fixed" ? "Price (ETH)" : "Min Bid (ETH)"}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
                {saleMode === "auction" && (
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      Duration (minutes)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={durationMins}
                      onChange={(e) => setDurationMins(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <button
                onClick={handleListOrAuction}
                disabled={busy}
                className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {saleMode === "fixed" ? "Approve & List NFT" : "Approve & Start Auction"}
              </button>
            </div>
          )}

          {txStatus && (
            <div className="flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3 text-xs text-cyan-200">
              <Loader2 className="h-4 w-4 animate-spin" /> {txStatus}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Ownership History Timeline */}
        <div className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-cyan-400" />
            <h2 className="text-lg font-bold text-white">
              Ownership History (Provenance)
            </h2>
          </div>
          <OwnershipTimeline history={history} />
        </div>
      </div>
    </div>
  );
}
