import { ethers } from "ethers";
import addresses31337 from "@shared/addresses/31337.json";
import MarketplaceNFTAbi from "@shared/abis/MarketplaceNFT.json";
import MarketplaceAbi from "@shared/abis/Marketplace.json";

export const TARGET_CHAIN_ID = Number(
  process.env.NEXT_PUBLIC_CHAIN_ID || 31337
);

export const CONTRACTS = {
  nftAddress: addresses31337.MarketplaceNFT,
  marketplaceAddress: addresses31337.Marketplace,
};

export function getNFTContract(signerOrProvider: ethers.ContractRunner) {
  return new ethers.Contract(
    CONTRACTS.nftAddress,
    MarketplaceNFTAbi,
    signerOrProvider
  );
}

export function getMarketplaceContract(
  signerOrProvider: ethers.ContractRunner
) {
  return new ethers.Contract(
    CONTRACTS.marketplaceAddress,
    MarketplaceAbi,
    signerOrProvider
  );
}
