import { ethers } from "ethers";
import { loadContracts } from "../lib/contracts";
import { prisma } from "../lib/prisma";

async function fetchMetadataFields(tokenURI: string) {
  const fallback = {
    name: "Untitled NFT",
    description: "",
    category: "Digital Art",
    mediaType: "image",
    mediaUrl: tokenURI,
  };

  try {
    if (!tokenURI.startsWith("http://") && !tokenURI.startsWith("https://")) {
      return fallback;
    }
    const res = await fetch(tokenURI);
    if (!res.ok) return fallback;
    const json = (await res.json()) as Record<string, unknown>;
    return {
      name: String(json.name || fallback.name),
      description: String(json.description || ""),
      category: String(json.category || fallback.category),
      mediaType: String(json.mediaType || fallback.mediaType),
      mediaUrl: String(json.image || tokenURI),
    };
  } catch {
    return fallback;
  }
}

async function recordEvent(data: {
  tokenId: number;
  eventType: string;
  fromAddress: string;
  toAddress: string;
  priceWei?: string | null;
  txHash: string;
  blockNumber: number;
}) {
  await prisma.ownershipEvent.upsert({
    where: {
      txHash_eventType_tokenId: {
        txHash: data.txHash,
        eventType: data.eventType,
        tokenId: data.tokenId,
      },
    },
    update: {},
    create: {
      tokenId: data.tokenId,
      eventType: data.eventType,
      fromAddress: data.fromAddress,
      toAddress: data.toAddress,
      priceWei: data.priceWei ?? null,
      txHash: data.txHash,
      blockNumber: data.blockNumber,
    },
  });
}

export async function startBlockchainIndexer() {
  const { provider, addresses, nftContract, marketplaceContract } =
    loadContracts();

  const handleNFTMinted = async (
    tokenIdRaw: bigint,
    creator: string,
    tokenURI: string,
    royaltyBpsRaw: bigint,
    event: ethers.EventLog | ethers.Log
  ) => {
    const tokenId = Number(tokenIdRaw);
    const meta = await fetchMetadataFields(tokenURI);

    await prisma.asset.upsert({
      where: { tokenId },
      update: { currentOwner: creator },
      create: {
        tokenId,
        contractAddress: addresses.MarketplaceNFT,
        creator,
        currentOwner: creator,
        tokenURI,
        name: meta.name,
        description: meta.description,
        category: meta.category,
        mediaType: meta.mediaType,
        mediaUrl: meta.mediaUrl,
        royaltyBps: Number(royaltyBpsRaw),
      },
    });

    await recordEvent({
      tokenId,
      eventType: "MINTED",
      fromAddress: ethers.ZeroAddress,
      toAddress: creator,
      txHash: event.transactionHash,
      blockNumber: event.blockNumber,
    });
  };

  const handleTransfer = async (
    from: string,
    to: string,
    tokenIdRaw: bigint,
    event: ethers.EventLog | ethers.Log
  ) => {
    const tokenId = Number(tokenIdRaw);
    if (from === ethers.ZeroAddress) return;

    const existing = await prisma.asset.findUnique({ where: { tokenId } });
    if (!existing) return;

    await prisma.asset.update({
      where: { tokenId },
      data: { currentOwner: to },
    });

    if (from !== addresses.Marketplace && to !== addresses.Marketplace) {
      await recordEvent({
        tokenId,
        eventType: "TRANSFER",
        fromAddress: from,
        toAddress: to,
        txHash: event.transactionHash,
        blockNumber: event.blockNumber,
      });
    }
  };

  const handleItemListed = async (
    listingIdRaw: bigint,
    _nftContract: string,
    tokenIdRaw: bigint,
    seller: string,
    priceRaw: bigint,
    event: ethers.EventLog | ethers.Log
  ) => {
    const listingId = Number(listingIdRaw);
    const tokenId = Number(tokenIdRaw);
    const priceWei = priceRaw.toString();

    await prisma.listing.upsert({
      where: { listingId },
      update: { status: "ACTIVE", priceWei },
      create: {
        listingId,
        tokenId,
        seller,
        priceWei,
        status: "ACTIVE",
      },
    });

    await recordEvent({
      tokenId,
      eventType: "LISTED",
      fromAddress: seller,
      toAddress: addresses.Marketplace,
      priceWei,
      txHash: event.transactionHash,
      blockNumber: event.blockNumber,
    });
  };

  const handleItemSold = async (
    listingIdRaw: bigint,
    _nftContract: string,
    tokenIdRaw: bigint,
    seller: string,
    buyer: string,
    priceRaw: bigint,
    event: ethers.EventLog | ethers.Log
  ) => {
    const listingId = Number(listingIdRaw);
    const tokenId = Number(tokenIdRaw);
    const priceWei = priceRaw.toString();

    await prisma.listing.updateMany({
      where: { listingId },
      data: { status: "SOLD", soldAt: new Date() },
    });

    await prisma.asset.updateMany({
      where: { tokenId },
      data: { currentOwner: buyer },
    });

    await recordEvent({
      tokenId,
      eventType: "SOLD",
      fromAddress: seller,
      toAddress: buyer,
      priceWei,
      txHash: event.transactionHash,
      blockNumber: event.blockNumber,
    });
  };

  const handleListingCanceled = async (
    listingIdRaw: bigint,
    event: ethers.EventLog | ethers.Log
  ) => {
    const listingId = Number(listingIdRaw);
    const listing = await prisma.listing.findUnique({ where: { listingId } });
    if (!listing) return;

    await prisma.listing.update({
      where: { listingId },
      data: { status: "CANCELED" },
    });

    await prisma.asset.update({
      where: { tokenId: listing.tokenId },
      data: { currentOwner: listing.seller },
    });

    await recordEvent({
      tokenId: listing.tokenId,
      eventType: "CANCELED",
      fromAddress: addresses.Marketplace,
      toAddress: listing.seller,
      txHash: event.transactionHash,
      blockNumber: event.blockNumber,
    });
  };

  const handleAuctionCreated = async (
    auctionIdRaw: bigint,
    _nftContract: string,
    tokenIdRaw: bigint,
    seller: string,
    minPriceRaw: bigint,
    endTimeRaw: bigint,
    event: ethers.EventLog | ethers.Log
  ) => {
    const auctionId = Number(auctionIdRaw);
    const tokenId = Number(tokenIdRaw);
    const minPriceWei = minPriceRaw.toString();
    const endTime = new Date(Number(endTimeRaw) * 1000);

    await prisma.auction.upsert({
      where: { auctionId },
      update: {},
      create: {
        auctionId,
        tokenId,
        seller,
        minPriceWei,
        endTime,
        settled: false,
      },
    });

    await recordEvent({
      tokenId,
      eventType: "AUCTION_CREATED",
      fromAddress: seller,
      toAddress: addresses.Marketplace,
      priceWei: minPriceWei,
      txHash: event.transactionHash,
      blockNumber: event.blockNumber,
    });
  };

  const handleBidPlaced = async (
    auctionIdRaw: bigint,
    bidder: string,
    amountRaw: bigint,
    event: ethers.EventLog | ethers.Log
  ) => {
    const auctionId = Number(auctionIdRaw);
    const amountWei = amountRaw.toString();
    const auction = await prisma.auction.findUnique({ where: { auctionId } });
    if (!auction) return;

    await prisma.auction.update({
      where: { auctionId },
      data: { highestBidder: bidder, highestBidWei: amountWei },
    });

    await recordEvent({
      tokenId: auction.tokenId,
      eventType: "BID_PLACED",
      fromAddress: bidder,
      toAddress: addresses.Marketplace,
      priceWei: amountWei,
      txHash: event.transactionHash,
      blockNumber: event.blockNumber,
    });
  };

  const handleAuctionEnded = async (
    auctionIdRaw: bigint,
    winner: string,
    finalPriceRaw: bigint,
    event: ethers.EventLog | ethers.Log
  ) => {
    const auctionId = Number(auctionIdRaw);
    const auction = await prisma.auction.findUnique({ where: { auctionId } });
    if (!auction) return;

    await prisma.auction.update({
      where: { auctionId },
      data: { settled: true },
    });

    const newOwner = winner === ethers.ZeroAddress ? auction.seller : winner;

    await prisma.asset.update({
      where: { tokenId: auction.tokenId },
      data: { currentOwner: newOwner },
    });

    await recordEvent({
      tokenId: auction.tokenId,
      eventType: "AUCTION_ENDED",
      fromAddress: auction.seller,
      toAddress: newOwner,
      priceWei: finalPriceRaw.toString(),
      txHash: event.transactionHash,
      blockNumber: event.blockNumber,
    });
  };

  async function syncRange(fromBlock: number, toBlock: number) {
    if (fromBlock > toBlock) return;

    const mintedLogs = await nftContract.queryFilter(
      nftContract.filters.NFTMinted(),
      fromBlock,
      toBlock
    );
    for (const log of mintedLogs) {
      if ("args" in log) {
        await handleNFTMinted(
          log.args[0],
          log.args[1],
          log.args[2],
          log.args[3],
          log
        );
      }
    }

    const transferLogs = await nftContract.queryFilter(
      nftContract.filters.Transfer(),
      fromBlock,
      toBlock
    );
    for (const log of transferLogs) {
      if ("args" in log) {
        await handleTransfer(log.args[0], log.args[1], log.args[2], log);
      }
    }

    const listedLogs = await marketplaceContract.queryFilter(
      marketplaceContract.filters.ItemListed(),
      fromBlock,
      toBlock
    );
    for (const log of listedLogs) {
      if ("args" in log) {
        await handleItemListed(
          log.args[0],
          log.args[1],
          log.args[2],
          log.args[3],
          log.args[4],
          log
        );
      }
    }

    const soldLogs = await marketplaceContract.queryFilter(
      marketplaceContract.filters.ItemSold(),
      fromBlock,
      toBlock
    );
    for (const log of soldLogs) {
      if ("args" in log) {
        await handleItemSold(
          log.args[0],
          log.args[1],
          log.args[2],
          log.args[3],
          log.args[4],
          log.args[5],
          log
        );
      }
    }

    const canceledLogs = await marketplaceContract.queryFilter(
      marketplaceContract.filters.ListingCanceled(),
      fromBlock,
      toBlock
    );
    for (const log of canceledLogs) {
      if ("args" in log) {
        await handleListingCanceled(log.args[0], log);
      }
    }

    const auctionCreatedLogs = await marketplaceContract.queryFilter(
      marketplaceContract.filters.AuctionCreated(),
      fromBlock,
      toBlock
    );
    for (const log of auctionCreatedLogs) {
      if ("args" in log) {
        await handleAuctionCreated(
          log.args[0],
          log.args[1],
          log.args[2],
          log.args[3],
          log.args[4],
          log.args[5],
          log
        );
      }
    }

    const bidLogs = await marketplaceContract.queryFilter(
      marketplaceContract.filters.BidPlaced(),
      fromBlock,
      toBlock
    );
    for (const log of bidLogs) {
      if ("args" in log) {
        await handleBidPlaced(log.args[0], log.args[1], log.args[2], log);
      }
    }

    const auctionEndedLogs = await marketplaceContract.queryFilter(
      marketplaceContract.filters.AuctionEnded(),
      fromBlock,
      toBlock
    );
    for (const log of auctionEndedLogs) {
      if ("args" in log) {
        await handleAuctionEnded(log.args[0], log.args[1], log.args[2], log);
      }
    }
  }

  let lastSyncedBlock = await provider.getBlockNumber();
  await syncRange(0, lastSyncedBlock);
  console.log(`Blockchain indexer synced up to block #${lastSyncedBlock}.`);

  let syncing = false;
  setInterval(async () => {
    if (syncing) return;
    syncing = true;
    try {
      const latestBlock = await provider.getBlockNumber();
      if (latestBlock > lastSyncedBlock) {
        await syncRange(lastSyncedBlock + 1, latestBlock);
        lastSyncedBlock = latestBlock;
      }
    } catch (err) {
      console.warn(
        "Indexer poll error:",
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      syncing = false;
    }
  }, 2000);
}
