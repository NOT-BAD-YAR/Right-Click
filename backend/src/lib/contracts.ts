import fs from "fs";
import path from "path";
import { ethers } from "ethers";
import { env } from "../config/env";

interface DeployedAddresses {
  chainId: number;
  MarketplaceNFT: string;
  Marketplace: string;
}

export function loadContracts() {
  const sharedDir = path.resolve(__dirname, "../../../shared");
  const addressesPath = path.join(sharedDir, "addresses", `${env.chainId}.json`);
  const nftAbiPath = path.join(sharedDir, "abis", "MarketplaceNFT.json");
  const marketplaceAbiPath = path.join(sharedDir, "abis", "Marketplace.json");

  if (!fs.existsSync(addressesPath)) {
    throw new Error(
      `Deployed addresses not found at ${addressesPath}. Run deploy:local in contracts/ first.`
    );
  }
  if (!fs.existsSync(nftAbiPath) || !fs.existsSync(marketplaceAbiPath)) {
    throw new Error(
      `ABIs not found in ${path.join(sharedDir, "abis")}. Run "npm run export-abi" in contracts/ first.`
    );
  }

  const addresses: DeployedAddresses = JSON.parse(
    fs.readFileSync(addressesPath, "utf8")
  );
  const nftAbi = JSON.parse(fs.readFileSync(nftAbiPath, "utf8"));
  const marketplaceAbi = JSON.parse(fs.readFileSync(marketplaceAbiPath, "utf8"));

  const provider = new ethers.JsonRpcProvider(env.rpcUrl);
  const nftContract = new ethers.Contract(
    addresses.MarketplaceNFT,
    nftAbi,
    provider
  );
  const marketplaceContract = new ethers.Contract(
    addresses.Marketplace,
    marketplaceAbi,
    provider
  );

  return { provider, addresses, nftContract, marketplaceContract };
}
