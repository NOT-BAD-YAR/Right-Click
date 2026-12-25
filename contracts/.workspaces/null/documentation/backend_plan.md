# Phase 3 Plan: Backend API & Ownership History Indexer (`backend/`)

This document explains what the **Backend (`backend/`)** does, **why** we need it alongside the blockchain and AI service, and **how** it works step-by-step before we write any code.

---

## 1. What Phase 3 Will Do

The backend is the **central coordinator** connecting your **Frontend**, **AI Duplicate Detection (`ai-service/`)**, **Storage (IPFS / Local)**, and **Smart Contracts (`contracts/`)**.

Specifically, it handles three core jobs:
1. **Pre-Mint Upload Pipeline:**
   - Receives a creator's uploaded file (art, photo, music, video, 3D model, certificate, etc.) and details (name, description, category).
   - Sends image assets to **`ai-service` (`/check-duplicate`)** to verify originality.
   - If unique, stores the media file and generates the ERC-721 metadata JSON (`tokenURI`) via **IPFS** (or local dev storage when testing without an IPFS key).
   - After minting, notifies `ai-service` (`/index-asset`) so the new artwork is protected against future copies.
2. **Blockchain Event Indexer (Ownership History Tracker):**
   - Connects to your local Hardhat node (`http://127.0.0.1:8545`) using `ethers.js` and the ABIs/addresses in `shared/`.
   - Listens in real time (and syncs past blocks on startup) for every event emitted by `MarketplaceNFT` and `Marketplace`.
   - Saves every mint, listing, bid, sale, resale, and transfer into a database.
3. **Fast REST API for the Frontend:**
   - Serves **Explore & Filter** queries (by category, media type, price, active listings/auctions).
   - Serves the complete **Ownership History Timeline** for any `tokenId`.
   - Serves **User Portfolios** (created NFTs, owned NFTs, active listings/bids) by wallet address.

---

## 2. Why We Use a Backend (Why Not Just Frontend ↔ Blockchain?)

| Problem Without Backend | How the Backend Solves It |
| :--- | :--- |
| **Slow blockchain queries:** Scanning thousands of blocks from a browser to show "All NFTs for sale" or "Ownership History" is very slow. | The **Indexer** caches on-chain events in a database so pages load in **< 20 ms**. |
| **No search or filtering on-chain:** Solidity cannot search by category, title, or price range. | SQL queries filter by `category`, `mediaType`, `status`, `price`, and `owner` instantly. |
| **API keys can't live in the browser:** IPFS pinning keys (e.g., Pinata) would be exposed if placed in frontend code. | The backend keeps secrets safely in `.env` on the server. |
| **Orchestrating AI + Storage:** The browser shouldn't manage multi-step AI checks + IPFS pinning + indexing alone. | One clean `/api/upload` endpoint coordinates AI check + storage + metadata creation. |

> **Local-First Database Choice:**
> We will use **Prisma ORM with SQLite** for local development so you don't need to install Docker or a separate database server—everything runs in a single local file (`dev.db`), and can switch to **PostgreSQL** later by changing one line in `schema.prisma`.

---

## 3. How It Works (Diagrams)

### A. System Architecture Diagram

```mermaid
flowchart LR
    FE["Frontend (Next.js / Browser)"]
    BE["Backend API & Indexer (Node.js + Express + TS)"]
    AI["AI Service (FastAPI :8000)"]
    Storage["IPFS / Local Media Storage"]
    DB["Database (SQLite / PostgreSQL via Prisma)"]
    Chain["Blockchain (Hardhat :8545 - MarketplaceNFT & Marketplace)"]

    FE -- "1. Upload asset + metadata" --> BE
    BE -- "2. Check duplicate" --> AI
    BE -- "3. Store file & tokenURI JSON" --> Storage
    FE -- "4. Wallet signs mint / list / buy / bid" --> Chain
    Chain -- "5. Emits on-chain events" --> BE
    BE -- "6. Saves Assets, Listings & Ownership History" --> DB
    FE -- "7. Fast Explore, Search & Provenance API" --> BE
```

### B. Pre-Mint + Ownership History Flow

```mermaid
sequenceDiagram
    actor Creator
    participant BE as "Backend (/api/upload)"
    participant AI as "AI Service (:8000)"
    participant Storage as "IPFS / Local Storage"
    participant Chain as "Blockchain (Hardhat)"
    participant Indexer as "Backend Indexer"
    participant DB as "Prisma DB"

    Creator->>BE: POST /api/upload (file + title + category)
    BE->>AI: POST /check-duplicate
    alt Duplicate Found
        AI-->>BE: is_duplicate = true
        BE-->>Creator: 409 Conflict (Upload blocked)
    else Unique Artwork
        AI-->>BE: is_duplicate = false
        BE->>Storage: Save file + metadata.json
        BE-->>Creator: Returns { tokenURI, mediaUrl }
        Creator->>Chain: mintNFT(tokenURI, royaltyBps)
        Chain-->>Indexer: Emits NFTMinted & Transfer
        Indexer->>DB: Creates Asset + OwnershipEvent (MINTED)
        Indexer->>AI: POST /index-asset (registers artwork)
    end
```

---

## 4. Database Schema (Prisma Models)

1. **`Asset`** — Represents each minted NFT:
   - `id`, `tokenId`, `contractAddress`, `creator`, `currentOwner`, `tokenURI`, `name`, `description`, `category`, `mediaType`, `mediaUrl`, `royaltyBps`, `mintedAt`
2. **`Listing`** — Fixed-price listings & resales:
   - `id`, `listingId`, `tokenId`, `seller`, `priceWei`, `status` (`ACTIVE` | `SOLD` | `CANCELED`), `createdAt`, `soldAt`
3. **`Auction`** — Timed auctions:
   - `id`, `auctionId`, `tokenId`, `seller`, `minPriceWei`, `highestBidder`, `highestBidWei`, `endTime`, `settled`
4. **`OwnershipEvent`** — Complete provenance timeline for every NFT:
   - `id`, `tokenId`, `eventType` (`MINTED` | `LISTED` | `SOLD` | `CANCELED` | `AUCTION_CREATED` | `BID_PLACED` | `AUCTION_ENDED` | `TRANSFER`), `fromAddress`, `toAddress`, `priceWei`, `txHash`, `blockNumber`, `timestamp`

---

## 5. Planned File Structure for `backend/`

```text
backend/
├── src/
│   ├── config/
│   │   └── env.ts                   # Port, RPC URL, AI Service URL, IPFS/local storage mode
│   ├── lib/
│   │   ├── prisma.ts                # Prisma database client
│   │   └── contracts.ts             # Loads ABIs & addresses from /shared
│   ├── services/
│   │   ├── aiCheck.service.ts       # Calls ai-service (/check-duplicate, /index-asset)
│   │   ├── storage.service.ts       # Saves files & metadata JSON (local or IPFS/Pinata)
│   │   └── indexer.service.ts       # Syncs & listens to on-chain events -> DB
│   ├── routes/
│   │   ├── upload.routes.ts         # POST /api/upload
│   │   ├── assets.routes.ts         # GET /api/assets, /api/assets/:tokenId, /history
│   │   ├── marketplace.routes.ts    # GET /api/listings, /api/auctions
│   │   └── profile.routes.ts        # GET /api/profile/:address
│   └── index.ts                     # Express app entrypoint + starts indexer
├── prisma/
│   └── schema.prisma                # Database schema
├── tests/
│   └── api.test.ts                  # Automated API & pipeline tests
├── package.json
├── tsconfig.json
└── .env.example
```

---

## 6. Planned REST API Endpoints

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/health` | `GET` | Server, DB, and blockchain connection status |
| `/api/upload` | `POST` | Runs AI duplicate check → stores file + metadata → returns `tokenURI` |
| `/api/assets` | `GET` | List/filter all minted NFTs (`category`, `mediaType`, `search`, `owner`) |
| `/api/assets/:tokenId` | `GET` | Full details of one NFT (metadata, active listing/auction) |
| `/api/assets/:tokenId/history` | `GET` | Chronological **Ownership History Timeline** (`MINTED` → `LISTED` → `SOLD` → `RESOLD`) |
| `/api/listings` | `GET` | Active fixed-price listings |
| `/api/auctions` | `GET` | Active timed auctions |
| `/api/profile/:address` | `GET` | Wallet's created NFTs, owned NFTs, and sales history |

---

## 7. How We Will Test Phase 3 Locally

1. Start **Hardhat** (`npm run node` + `deploy:local`), **AI Service** (`uvicorn`), and **Backend** (`npm run dev`).
2. Test `POST /api/upload` (verifying duplicate blocking via `ai-service` and `tokenURI` generation for unique files).
3. Mint/list/buy an NFT on Hardhat and verify `GET /api/assets/1/history` automatically reflects the full on-chain provenance timeline!
