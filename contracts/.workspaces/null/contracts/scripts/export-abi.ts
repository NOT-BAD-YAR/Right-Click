import * as fs from "fs";
import * as path from "path";

function exportAbi(contractName: string) {
  const artifactPath = path.resolve(
    __dirname,
    `../artifacts/contracts/${contractName}.sol/${contractName}.json`
  );

  if (!fs.existsSync(artifactPath)) {
    throw new Error(
      `Artifact not found at ${artifactPath}. Run "npm run compile" first.`
    );
  }

  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
  const abisDir = path.resolve(__dirname, "../../shared/abis");
  fs.mkdirSync(abisDir, { recursive: true });

  const outPath = path.join(abisDir, `${contractName}.json`);
  fs.writeFileSync(outPath, JSON.stringify(artifact.abi, null, 2));
  console.log(`Exported ABI for ${contractName} -> ${outPath}`);
}

function main() {
  exportAbi("MarketplaceNFT");
  exportAbi("Marketplace");
}

main();
