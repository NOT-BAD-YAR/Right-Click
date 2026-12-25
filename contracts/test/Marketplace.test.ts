import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("Marketplace", function () {
  const PLATFORM_FEE_BPS = 250; // 2.5%
  const ROYALTY_BPS = 500; // 5%

  async function deployFixture() {
    const [owner, creator, buyer, secondBuyer, bidder2] =
      await ethers.getSigners();

    const MarketplaceNFT = await ethers.getContractFactory("MarketplaceNFT");
    const nft = await MarketplaceNFT.deploy();
    await nft.waitForDeployment();

    const Marketplace = await ethers.getContractFactory("Marketplace");
    const marketplace = await Marketplace.deploy(PLATFORM_FEE_BPS);
    await marketplace.waitForDeployment();

    const nftAddress = await nft.getAddress();
    const marketplaceAddress = await marketplace.getAddress();

    // Creator mints tokenId #1 with 5% royalty
    await nft.connect(creator).mintNFT("ipfs://QmUniqueArt", ROYALTY_BPS);

    return {
      nft,
      marketplace,
      nftAddress,
      marketplaceAddress,
      owner,
      creator,
      buyer,
      secondBuyer,
      bidder2,
    };
  }

  describe("Fixed-Price Listings & Secondary Resales", function () {
    it("lists, buys (primary sale without self-royalty), and resells (with creator royalty)", async function () {
      const {
        nft,
        marketplace,
        nftAddress,
        marketplaceAddress,
        creator,
        buyer,
        secondBuyer,
      } = await deployFixture();

      const price1 = ethers.parseEther("1");
      await nft.connect(creator).approve(marketplaceAddress, 1);

      await expect(marketplace.connect(creator).listItem(nftAddress, 1, price1))
        .to.emit(marketplace, "ItemListed")
        .withArgs(1, nftAddress, 1, creator.address, price1);

      // NFT is in escrow
      expect(await nft.ownerOf(1)).to.equal(marketplaceAddress);

      const creatorBalBefore = await ethers.provider.getBalance(creator.address);

      // Buyer purchases token #1
      await expect(
        marketplace.connect(buyer).buyItem(1, { value: price1 })
      )
        .to.emit(marketplace, "ItemSold")
        .withArgs(1, nftAddress, 1, creator.address, buyer.address, price1);

      expect(await nft.ownerOf(1)).to.equal(buyer.address);

      // Primary sale: creator receives 97.5% (100% - 2.5% platform fee)
      const creatorBalAfter = await ethers.provider.getBalance(creator.address);
      expect(creatorBalAfter - creatorBalBefore).to.equal(
        ethers.parseEther("0.975")
      );
      expect(await marketplace.accumulatedFees()).to.equal(
        ethers.parseEther("0.025")
      );

      // Secondary Resale by buyer -> secondBuyer at 2 ETH
      const price2 = ethers.parseEther("2");
      await nft.connect(buyer).approve(marketplaceAddress, 1);
      await marketplace.connect(buyer).listItem(nftAddress, 1, price2);

      const creatorResaleBefore = await ethers.provider.getBalance(
        creator.address
      );
      const buyerResaleBefore = await ethers.provider.getBalance(buyer.address);

      await marketplace.connect(secondBuyer).buyItem(2, { value: price2 });

      expect(await nft.ownerOf(1)).to.equal(secondBuyer.address);

      // Creator gets 5% royalty = 0.1 ETH
      const creatorResaleAfter = await ethers.provider.getBalance(
        creator.address
      );
      expect(creatorResaleAfter - creatorResaleBefore).to.equal(
        ethers.parseEther("0.1")
      );

      // Seller (buyer) gets 2 - 2.5% (0.05) - 5% (0.1) = 1.85 ETH
      const buyerResaleAfter = await ethers.provider.getBalance(buyer.address);
      expect(buyerResaleAfter - buyerResaleBefore).to.equal(
        ethers.parseEther("1.85")
      );
    });

    it("allows seller to cancel an active listing and blocks unauthorized cancels", async function () {
      const {
        nft,
        marketplace,
        nftAddress,
        marketplaceAddress,
        creator,
        buyer,
      } = await deployFixture();

      await nft.connect(creator).approve(marketplaceAddress, 1);
      await marketplace
        .connect(creator)
        .listItem(nftAddress, 1, ethers.parseEther("1"));

      await expect(
        marketplace.connect(buyer).cancelListing(1)
      ).to.be.revertedWith("Only seller can cancel");

      await expect(marketplace.connect(creator).cancelListing(1))
        .to.emit(marketplace, "ListingCanceled")
        .withArgs(1);

      expect(await nft.ownerOf(1)).to.equal(creator.address);
    });

    it("reverts if buyer sends incorrect ETH or seller tries to buy own item", async function () {
      const {
        nft,
        marketplace,
        nftAddress,
        marketplaceAddress,
        creator,
        buyer,
      } = await deployFixture();

      const price = ethers.parseEther("1");
      await nft.connect(creator).approve(marketplaceAddress, 1);
      await marketplace.connect(creator).listItem(nftAddress, 1, price);

      await expect(
        marketplace.connect(buyer).buyItem(1, { value: ethers.parseEther("0.5") })
      ).to.be.revertedWith("Incorrect payment amount");

      await expect(
        marketplace.connect(creator).buyItem(1, { value: price })
      ).to.be.revertedWith("Seller cannot buy own item");
    });
  });

  describe("Timed Auctions", function () {
    it("creates an auction, accepts higher bids, refunds outbid user, and settles", async function () {
      const {
        nft,
        marketplace,
        nftAddress,
        marketplaceAddress,
        creator,
        buyer,
        bidder2,
      } = await deployFixture();

      const minPrice = ethers.parseEther("1");
      const duration = 3600; // 1 hour

      await nft.connect(creator).approve(marketplaceAddress, 1);
      await expect(
        marketplace
          .connect(creator)
          .createAuction(nftAddress, 1, minPrice, duration)
      ).to.emit(marketplace, "AuctionCreated");

      // First bid: buyer bids 1 ETH
      await expect(
        marketplace.connect(buyer).placeBid(1, { value: minPrice })
      )
        .to.emit(marketplace, "BidPlaced")
        .withArgs(1, buyer.address, minPrice);

      // Second bid: bidder2 bids 1.5 ETH -> buyer is outbid
      const higherBid = ethers.parseEther("1.5");
      await marketplace.connect(bidder2).placeBid(1, { value: higherBid });

      expect(await marketplace.pendingReturns(buyer.address)).to.equal(
        minPrice
      );

      // Outbid buyer withdraws refund
      await expect(marketplace.connect(buyer).withdrawBidRefund())
        .to.emit(marketplace, "BidRefundWithdrawn")
        .withArgs(buyer.address, minPrice);
      expect(await marketplace.pendingReturns(buyer.address)).to.equal(0);

      // Cannot end auction early
      await expect(marketplace.endAuction(1)).to.be.revertedWith(
        "Auction still active"
      );

      // Fast-forward past endTime
      await time.increase(duration + 1);

      // Settle auction
      await expect(marketplace.endAuction(1))
        .to.emit(marketplace, "AuctionEnded")
        .withArgs(1, bidder2.address, higherBid);

      expect(await nft.ownerOf(1)).to.equal(bidder2.address);
    });

    it("returns NFT to seller when auction ends with no bids", async function () {
      const { nft, marketplace, nftAddress, marketplaceAddress, creator } =
        await deployFixture();

      await nft.connect(creator).approve(marketplaceAddress, 1);
      await marketplace
        .connect(creator)
        .createAuction(nftAddress, 1, ethers.parseEther("1"), 120);

      await time.increase(121);

      await expect(marketplace.endAuction(1))
        .to.emit(marketplace, "AuctionEnded")
        .withArgs(1, ethers.ZeroAddress, 0);

      expect(await nft.ownerOf(1)).to.equal(creator.address);
    });
  });

  describe("Platform Fee Management", function () {
    it("allows owner to withdraw accumulated platform fees", async function () {
      const {
        nft,
        marketplace,
        nftAddress,
        marketplaceAddress,
        owner,
        creator,
        buyer,
      } = await deployFixture();

      const price = ethers.parseEther("1");
      await nft.connect(creator).approve(marketplaceAddress, 1);
      await marketplace.connect(creator).listItem(nftAddress, 1, price);
      await marketplace.connect(buyer).buyItem(1, { value: price });

      const expectedFee = ethers.parseEther("0.025");
      await expect(marketplace.connect(owner).withdrawPlatformFees(owner.address))
        .to.emit(marketplace, "FeesWithdrawn")
        .withArgs(owner.address, expectedFee);

      expect(await marketplace.accumulatedFees()).to.equal(0);
    });
  });
});
