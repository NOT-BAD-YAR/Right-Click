import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  const chainId = network.chainId.toString();

  console.log(`Deploying contracts with account: ${deployer.address}`);
  console.log(`Network chainId: ${chainId}`);

  // 1. Deploy MarketplaceNFT
  const MarketplaceNFT = await ethers.getContractFactory("MarketplaceNFT");
  const nft = await MarketplaceNFT.deploy();
  await nft.waitForDeployment();
  const nftAddress = await nft.getAddress();
  console.log(`MarketplaceNFT deployed to: ${nftAddress}`);

  // 2. Deploy Marketplace (2.5% = 250 bps platform fee)
  const initialPlatformFeeBps = 250;
  const Marketplace = await ethers.getContractFactory("Marketplace");
  const marketplace = await Marketplace.deploy(initialPlatformFeeBps);
  await marketplace.waitForDeployment();
  const marketplaceAddress = await marketplace.getAddress();
  console.log(`Marketplace deployed to: ${marketplaceAddress}`);

  // 3. Save deployed addresses to /shared/addresses/<chainId>.json
  const addressesDir = path.resolve(__dirname, "../../shared/addresses");
  fs.mkdirSync(addressesDir, { recursive: true });

  const outPath = path.join(addressesDir, `${chainId}.json`);
  const payload = {
    chainId: Number(chainId),
    MarketplaceNFT: nftAddress,
    Marketplace: marketplaceAddress,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
  };

  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));
  console.log(`Saved contract addresses to ${outPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
