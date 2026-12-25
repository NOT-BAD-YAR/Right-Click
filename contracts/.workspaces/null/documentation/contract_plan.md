# Smart Contract Plan & Blockchain Architecture

This document defines the smart contracts required for our NFT Marketplace, what each contract does, how they interact, and how we will build and test them locally using Hardhat before moving to the backend, AI duplicate detection, and frontend.

---

## 1. Overview: What Smart Contracts Do We Need?

To keep the blockchain layer clean, secure, and easy to maintain, we will split the on-chain logic into **two core custom smart contracts** built on top of audited **OpenZeppelin** standards:

| Contract | File | Standard / Base | Primary Responsibility |
| :--- | :--- | :--- | :--- |
| **1. MarketplaceNFT** | `contracts/MarketplaceNFT.sol` | `ERC721URIStorage`, `ERC2981`, `Ownable` | Creates (mints) unique NFTs, stores metadata links (`tokenURI`), tracks creators, and enforces creator royalty rules. |
| **2. Marketplace** | `contracts/Marketplace.sol` | `ReentrancyGuard`, `Ownable` | Handles fixed-price sales, timed auctions, escrow of funds/NFTs, platform fees, royalty payouts, and secondary resales. |

> **Why two contracts instead of one?**
> - **Separation of concerns:** `MarketplaceNFT` is purely about *token ownership and metadata*, while `Marketplace` is purely about *trading (buying, selling, bidding)*.
> - **Upgradeability & flexibility:** If you ever upgrade marketplace rules or fees in the future, users' existing NFTs remain safe in `MarketplaceNFT`.
> - **Industry standard:** Platforms like OpenSea, Rarible, and Foundation separate the token contract from the exchange/marketplace contract.

---

## 2. How All the Dots Connect (Blockchain Diagram)

### A. System & Contract Connection Diagram

```mermaid
flowchart LR
    Creator["Creator Wallet (MetaMask)"]
    Buyer["Buyer / Bidder Wallet"]
    IPFS["IPFS Storage (Off-chain File & Metadata)"]
    AI["AI Duplicate Check (Off-chain, Future)"]

    subgraph Blockchain["Blockchain Layer (Hardhat Local / EVM)"]
        NFT["MarketplaceNFT.sol (ERC-721 + ERC-2981)"]
        MKT["Marketplace.sol (Sales, Auctions, Escrow)"]
        Events["On-Chain Events (Minted, Listed, Sold, Bid, Transfer)"]
    end

    Indexer["Ownership History & Backend Indexer (Future)"]

    Creator -- "1. Upload & check originality" --> AI
    AI -- "2. Pin asset & JSON" --> IPFS
    Creator -- "3. mintNFT(tokenURI, royaltyBps)" --> NFT
    Creator -- "4. approve(Marketplace, tokenId)" --> NFT
    Creator -- "5. listFixedPrice / createAuction" --> MKT
    Buyer -- "6. buyItem / placeBid (ETH)" --> MKT
    MKT -- "7. safeTransferFrom(seller -> buyer)" --> NFT
    MKT -- "8. Pay Seller + Royalty + Platform Fee" --> Creator
    NFT -- "Emits Transfer" --> Events
    MKT -- "Emits Listed / Sold / BidPlaced" --> Events
    Events -- "9. Track Provenance Timeline" --> Indexer
```

### B. End-to-End Lifecycle Sequence (Mint → Buy → Resell)

```mermaid
sequenceDiagram
    actor Creator
    actor Buyer
    actor NextBuyer as "Second Buyer (Resale)"
    participant NFT as "MarketplaceNFT.sol"
    participant MKT as "Marketplace.sol"

    Note over Creator,MKT: 1. Minting & Ownership
    Creator->>NFT: mintNFT(tokenURI, royaltyFee)
    NFT-->>Creator: Mints tokenId #1 (Owner = Creator)

    Note over Creator,MKT: 2. Fixed-Price Listing & Primary Sale
    Creator->>NFT: approve(Marketplace, tokenId #1)
    Creator->>MKT: listItem(NFT, tokenId #1, price)
    Buyer->>MKT: buyItem(listingId) + ETH
    MKT->>NFT: safeTransferFrom(Creator -> Buyer, tokenId #1)
    MKT-->>Creator: Sends sale amount minus platform fee

    Note over Buyer,MKT: 3. Secondary Resale & Royalties
    Buyer->>NFT: approve(Marketplace, tokenId #1)
    Buyer->>MKT: listItem(NFT, tokenId #1, newPrice)
    NextBuyer->>MKT: buyItem(listingId) + ETH
    MKT->>NFT: safeTransferFrom(Buyer -> NextBuyer, tokenId #1)
    MKT-->>Creator: Sends Creator Royalty (%)
    MKT-->>Buyer: Sends resale profit minus fees
```

---

## 3. Detailed Breakdown of Each Smart Contract

### Contract 1: `MarketplaceNFT.sol` (NFT Creation & Ownership)

This contract represents the **unique digital/tokenized items** created on your platform (digital art, photography, music, videos, 3D models, certificates, tokenized physical products).

#### Inherited OpenZeppelin Modules
- **`ERC721URIStorage`**: Standard unique NFT implementation where every `tokenId` points to an IPFS `tokenURI` (JSON containing name, description, asset type, media URL, and attributes).
- **`ERC2981`**: Standard on-chain royalty interface so creators automatically earn a percentage (e.g., 5% = `500` basis points) on secondary resales.
- **`Ownable`**: Administrative controls if needed (e.g., pausing or setting base limits).

#### Key State Data
- `_tokenIds` (counter): Auto-incrementing unique ID for every minted NFT (`1, 2, 3, ...`).
- `creators[tokenId]`: Mapping that permanently records the original creator address for provenance.

#### Key Functions
1. `mintNFT(string memory tokenURI, uint96 royaltyBps) -> uint256`
   - Mints a new NFT to `msg.sender` (the creator).
   - Stores `tokenURI` (IPFS metadata link).
   - Sets the creator's royalty percentage via `_setTokenRoyalty(newItemId, msg.sender, royaltyBps)` (capped at a safe maximum, e.g., 10% / `1000` bps).
   - Records `creators[newItemId] = msg.sender`.
   - Emits `NFTMinted(tokenId, creator, tokenURI, royaltyBps)`.

#### Why This Covers Milestone 01
- Anyone with a connected wallet can mint a unique asset.
- On-chain ownership is guaranteed by ERC-721 (`ownerOf(tokenId)`).
- Every transfer automatically emits the standard `Transfer(from, to, tokenId)` event, forming the backbone of **Ownership History Tracking**.

---

### Contract 2: `Marketplace.sol` (Sales, Auctions, Escrow & Resales)

This contract is the **trading engine** of your application. It supports both **Fixed-Price Sales** and **Timed Auctions**, as well as **Secondary Resales**.

#### Inherited OpenZeppelin Modules
- **`ReentrancyGuard`**: Prevents reentrancy attacks when transferring ETH during purchases, bid refunds, and auction settlements.
- **`Ownable`**: Allows the platform owner to update the platform fee (within a safe cap) or withdraw accumulated platform fees.

#### Key State Data
- `platformFeeBps`: Platform commission in basis points (e.g., `250` = 2.5%).
- `listings[listingId]`: Struct storing `nftContract`, `tokenId`, `seller`, `price`, `active`.
- `auctions[auctionId]`: Struct storing `nftContract`, `tokenId`, `seller`, `minPrice`, `highestBidder`, `highestBid`, `endTime`, `settled`.
- `pendingReturns[user]`: Withdraw pattern mapping so outbid users can safely claim refunds (or receive safe refunds without blocking future bids).

#### Key Functions

**A. Fixed-Price Listings & Resales**
1. `listItem(address nftContract, uint256 tokenId, uint256 price)`
   - Verifies caller owns the NFT and has approved the Marketplace contract.
   - Transfers the NFT into Marketplace escrow (or verifies approval) and creates an active listing.
   - Emits `ItemListed(listingId, nftContract, tokenId, seller, price)`.
2. `buyItem(uint256 listingId) payable`
   - Verifies listing is active and `msg.value == price`.
   - Calculates **Platform Fee** + **ERC-2981 Creator Royalty** (if applicable on resale) + **Seller Payout**.
   - Transfers NFT to buyer and distributes ETH.
   - Emits `ItemSold(listingId, nftContract, tokenId, seller, buyer, price)`.
3. `cancelListing(uint256 listingId)`
   - Allows only the seller to cancel an active listing and return/unlock their NFT.
   - Emits `ListingCanceled(listingId)`.

**B. Timed Auctions**
1. `createAuction(address nftContract, uint256 tokenId, uint256 minPrice, uint256 durationSeconds)`
   - Escrows the NFT and starts a countdown (`endTime = block.timestamp + durationSeconds`).
   - Emits `AuctionCreated(auctionId, nftContract, tokenId, seller, minPrice, endTime)`.
2. `placeBid(uint256 auctionId) payable`
   - Verifies auction is still open (`block.timestamp < endTime`).
   - Verifies `msg.value` is at least `minPrice` and strictly higher than `highestBid`.
   - Credits the previous `highestBidder` in `pendingReturns` so they can withdraw their outbid ETH safely.
   - Updates `highestBidder` and `highestBid`.
   - Emits `BidPlaced(auctionId, bidder, amount)`.
3. `withdrawBidRefund()`
   - Lets outbid users safely withdraw their refunded ETH (`pendingReturns[msg.sender]`).
4. `endAuction(uint256 auctionId)`
   - Callable after `block.timestamp >= endTime`.
   - If there was a winning bid: transfers NFT to `highestBidder` and distributes funds (seller + royalty + platform fee).
   - If no bids were placed: returns the NFT back to the seller.
   - Emits `AuctionEnded(auctionId, winner, finalPrice)`.

> **How Resale Works:**
> Once a buyer receives an NFT (via `buyItem` or `endAuction`), they are the new `ownerOf(tokenId)`. They simply call `approve()` on `MarketplaceNFT` and then `listItem()` or `createAuction()` on `Marketplace`—using the exact same functions!

---

## 4. How Ownership History Tracking Works On-Chain

We do **not** store a growing array of past owners inside Solidity (that would make gas costs expensive). Instead, we use **indexed on-chain events**:

| Event | Emitted By | What It Records |
| :--- | :--- | :--- |
| `Transfer(from, to, tokenId)` | `MarketplaceNFT` | Every mint (`from = 0x0`) and every ownership change |
| `NFTMinted(tokenId, creator, tokenURI, royaltyBps)` | `MarketplaceNFT` | Original creator and initial metadata |
| `ItemListed(listingId, nftContract, tokenId, seller, price)` | `Marketplace` | When an item is put up for sale or resale |
| `ItemSold(listingId, nftContract, tokenId, seller, buyer, price)` | `Marketplace` | Final sale price and buyer |
| `AuctionCreated`, `BidPlaced`, `AuctionEnded` | `Marketplace` | Full bidding and auction settlement history |

Later, our backend indexer will listen to these events and build a fast, searchable **Provenance / Ownership History Timeline** for every NFT.

---

## 5. How We Will Build & Test Step-by-Step (Milestones 01–04)

1. **01 — NFT Creation & Ownership (`MarketplaceNFT.sol`)**
   - Initialize Hardhat project inside `contracts/`.
   - Install OpenZeppelin contracts (`@openzeppelin/contracts`).
   - Implement `MarketplaceNFT.sol` with minting, `tokenURI`, creator tracking, and `ERC2981` royalties.
2. **02 — NFT Marketplace Smart Contract (`Marketplace.sol`)**
   - Implement fixed-price `listItem`, `buyItem`, `cancelListing`.
   - Implement timed auctions `createAuction`, `placeBid`, `withdrawBidRefund`, `endAuction`.
   - Integrate royalty payouts (`ERC2981`) and `ReentrancyGuard`.
3. **03 — Hardhat Local Development**
   - Configure `hardhat.config.ts` for local EVM development.
   - Write `scripts/deploy.ts` to deploy both contracts and verify they link properly on a local Hardhat node.
4. **04 — Smart Contract Testing**
   - Write comprehensive tests in `test/MarketplaceNFT.test.ts` and `test/Marketplace.test.ts` covering:
     - Minting & royalty calculation
     - Fixed-price listing, buying, canceling, and secondary resales
     - Auction creation, bidding, outbid refunds, time expiration (`evm_increaseTime`), and settlement
     - Security & failure cases (unauthorized cancel, wrong ETH amount, reentrancy protection, bidding after auction ends)
