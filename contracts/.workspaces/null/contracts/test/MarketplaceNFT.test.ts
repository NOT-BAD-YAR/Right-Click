import { expect } from "chai";
import { ethers } from "hardhat";

describe("MarketplaceNFT", function () {
  async function deployFixture() {
    const [owner, creator, other] = await ethers.getSigners();
    const MarketplaceNFT = await ethers.getContractFactory("MarketplaceNFT");
    const nft = await MarketplaceNFT.deploy();
    await nft.waitForDeployment();
    return { nft, owner, creator, other };
  }

  it("mints an NFT, sets tokenURI, tracks creator, and emits NFTMinted", async function () {
    const { nft, creator } = await deployFixture();
    const uri = "ipfs://QmExampleHash123";
    const royaltyBps = 500; // 5%

    await expect(nft.connect(creator).mintNFT(uri, royaltyBps))
      .to.emit(nft, "NFTMinted")
      .withArgs(1, creator.address, uri, royaltyBps);

    expect(await nft.ownerOf(1)).to.equal(creator.address);
    expect(await nft.tokenURI(1)).to.equal(uri);
    expect(await nft.creatorOf(1)).to.equal(creator.address);
    expect(await nft.totalMinted()).to.equal(1);
  });

  it("returns accurate ERC-2981 royalty info", async function () {
    const { nft, creator } = await deployFixture();
    await nft.connect(creator).mintNFT("ipfs://QmArt", 750); // 7.5%

    const salePrice = ethers.parseEther("2");
    const [receiver, royaltyAmount] = await nft.royaltyInfo(1, salePrice);

    expect(receiver).to.equal(creator.address);
    expect(royaltyAmount).to.equal(ethers.parseEther("0.15"));
  });

  it("rejects empty tokenURI or royalty above 10% cap", async function () {
    const { nft, creator } = await deployFixture();

    await expect(nft.connect(creator).mintNFT("", 500)).to.be.revertedWith(
      "Token URI cannot be empty"
    );

    await expect(
      nft.connect(creator).mintNFT("ipfs://QmTooHigh", 1001)
    ).to.be.revertedWith("Royalty exceeds 10% cap");
  });

  it("reverts creatorOf for non-existent token", async function () {
    const { nft } = await deployFixture();
    await expect(nft.creatorOf(999)).to.be.revertedWith("Token does not exist");
  });
});
