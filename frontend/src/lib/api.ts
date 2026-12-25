import { ethers } from "ethers";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4000";

export interface ListingItem {
  id: number;
  listingId: number;
  tokenId: number;
  seller: string;
  priceWei: string;
  status: string;
  createdAt: string;
}

export interface AuctionItem {
  id: number;
  auctionId: number;
  tokenId: number;
  seller: string;
  minPriceWei: string;
  highestBidder: string | null;
  highestBidWei: string | null;
  endTime: string;
  settled: boolean;
}

export interface AssetItem {
  id: number;
  tokenId: number;
  contractAddress: string;
  creator: string;
  currentOwner: string;
  tokenURI: string;
  name: string;
  description: string;
  category: string;
  mediaType: string;
  mediaUrl: string;
  royaltyBps: number;
  mintedAt: string;
  listings?: ListingItem[];
  auctions?: AuctionItem[];
}

export interface OwnershipEventItem {
  id: number;
  tokenId: number;
  eventType: string;
  fromAddress: string;
  toAddress: string;
  priceWei: string | null;
  txHash: string;
  blockNumber: number;
  timestamp: string;
}

export interface UploadResponse {
  mediaUrl: string;
  tokenURI: string;
  metadata: Record<string, unknown>;
  aiCheck: {
    is_duplicate: boolean;
    status: "unique" | "warning" | "duplicate";
    similarity: number;
    matched_asset_id: string | null;
    reason: string;
  } | null;
}

export function shortAddr(addr?: string | null): string {
  if (!addr) return "";
  if (addr === ethers.ZeroAddress) return "0x0000...0000";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function formatEth(wei?: string | null): string {
  if (!wei) return "0";
  try {
    const val = Number(ethers.formatEther(wei));
    return val % 1 === 0 ? val.toFixed(0) : val.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  } catch {
    return "0";
  }
}

export async function fetchAssets(params?: {
  category?: string;
  search?: string;
  owner?: string;
}): Promise<AssetItem[]> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== "All")
    qs.set("category", params.category);
  if (params?.search) qs.set("search", params.search);
  if (params?.owner) qs.set("owner", params.owner);

  const res = await fetch(`${API_URL}/api/assets?${qs.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Failed to load assets");
  const data = await res.json();
  return data.assets || [];
}

export async function fetchAssetDetail(tokenId: string | number): Promise<{
  asset: AssetItem;
  history: OwnershipEventItem[];
}> {
  const [assetRes, histRes] = await Promise.all([
    fetch(`${API_URL}/api/assets/${tokenId}`, { cache: "no-store" }),
    fetch(`${API_URL}/api/assets/${tokenId}/history`, { cache: "no-store" }),
  ]);

  if (!assetRes.ok) throw new Error("Asset not found");
  const assetData = await assetRes.json();
  const histData = histRes.ok ? await histRes.json() : { history: [] };

  return { asset: assetData.asset, history: histData.history || [] };
}

export async function fetchProfile(address: string): Promise<{
  created: AssetItem[];
  owned: AssetItem[];
  activeListings: Array<ListingItem & { asset: AssetItem }>;
}> {
  const res = await fetch(`${API_URL}/api/profile/${address}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Failed to load profile");
  return res.json();
}

export async function uploadAsset(formData: FormData): Promise<UploadResponse> {
  const res = await fetch(`${API_URL}/api/upload`, {
    method: "POST",
    body: formData,
  });
  const rawText = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(rawText);
  } catch {
    throw new Error(
      `Backend at ${API_URL} returned non-JSON (${res.status}). Make sure backend is running on port 4000.`
    );
  }

  if (!res.ok) {
    const err = new Error(String(data.error || "Upload failed")) as Error & {
      aiCheck?: UploadResponse["aiCheck"];
    };
    err.aiCheck = data.aiCheck as UploadResponse["aiCheck"];
    throw err;
  }
  return data as unknown as UploadResponse;
}
