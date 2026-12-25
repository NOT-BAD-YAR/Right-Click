# Decentralized NFT Marketplace with AI Duplicate Detection

A full-stack Web3 marketplace where creators can upload unique digital or tokenized physical creations, verify originality using AI-based duplicate detection, mint them into NFTs, sell via fixed-price listings or timed auctions, and track complete on-chain ownership history across primary sales and secondary resales.

---

## 1. Project Goal & Core Workflow

1. **Wallet Connection:** Creators and buyers authenticate using a crypto wallet (e.g., MetaMask, WalletConnect) — no traditional account passwords required.
2. **Asset Upload:** Creators upload supported creations:
   - Digital artwork & photography
   - Music & audio tracks
   - Videos
   - 3D models
   - Digital collectibles & gaming assets
   - Digital certificates & tokenized physical products
3. **AI Duplicate Detection (Pre-Mint Guard):** Before minting, the AI service analyzes the uploaded asset (visual embeddings, perceptual hashing, audio/media fingerprints) against existing platform assets to flag duplicates, crops, color-edits, or stolen works.
4. **Decentralized Storage & Minting:** Approved files and metadata are pinned to decentralized storage (IPFS), and a smart contract mints the creation into an NFT (ERC-721 for 1-of-1s or ERC-1155 for editions).
5. **Listing (Fixed Price or Auction):** The creator sets a fixed "Buy Now" price or starts a timed auction.
6. **Purchase & Settlement:** Buyers pay with cryptocurrency; the smart contract atomically transfers funds (including platform fees and creator royalties) and transfers NFT ownership to the buyer.
7. **Resale & Ownership History (Provenance):** Any owner can relist their NFT on the marketplace. Every mint, transfer, bid, and sale is indexed to display a transparent, verifiable ownership history timeline.

---

## 2. Recommended Project File Structure

```text
btw_first/
├── README.md                          # Project overview, architecture, and setup guide
├── .gitignore                         # Ignore node_modules, .env, build artifacts, caches
├── .env.example                       # Template for required environment variables
├── docker-compose.yml                 # Local services (PostgreSQL, Vector DB, etc.)
│
├── contracts/                         # Blockchain layer (Hardhat / Solidity)
│   ├── contracts/
│   │   ├── MarketplaceNFT.sol         # ERC-721/1155 NFT contract + ERC-2981 royalties
│   │   ├── Marketplace.sol            # Fixed-price sales, auctions, escrow, resales
│   │   └── interfaces/                # Contract interfaces
│   ├── scripts/
│   │   ├── deploy.ts                  # Deployment scripts (local, testnet, mainnet)
│   │   └── export-abi.ts              # Exports ABIs & addresses to /shared
│   ├── test/
│   │   ├── MarketplaceNFT.test.ts     # Minting, royalties, metadata tests
│   │   └── Marketplace.test.ts        # Listing, buying, bidding, resale, edge-case tests
│   ├── hardhat.config.ts
│   └── package.json
│
├── backend/                           # Off-chain API & Blockchain Event Indexer (Node.js/TS)
│   ├── src/
│   │   ├── config/                    # Env, DB, IPFS, and RPC provider configuration
│   │   ├── controllers/               # Route handlers (assets, listings, users, history)
│   │   ├── routes/                    # REST API route definitions
│   │   ├── services/
│   │   │   ├── ipfs.service.ts        # Pinning files & metadata JSON to IPFS
│   │   │   ├── aiCheck.service.ts     # Client calling the AI duplicate detection service
│   │   │   └── indexer.service.ts     # Listens to on-chain events & updates provenance DB
│   │   ├── models/                    # Database schema / ORM (e.g., Prisma)
│   │   └── index.ts                   # Server entrypoint
│   ├── prisma/
│   │   └── schema.prisma              # Tables: Assets, Listings, Auctions, OwnershipHistory
│   ├── tests/
│   └── package.json
│
├── ai-service/                        # AI Duplicate Artwork Detection (Python / FastAPI)
│   ├── app/
│   │   ├── main.py                    # FastAPI entrypoint (/check-duplicate, /index-asset)
│   │   ├── detectors/
│   │   │   ├── image_detector.py      # Perceptual hash (pHash) + CLIP/CNN embeddings
│   │   │   ├── audio_detector.py      # Audio fingerprinting for music/sound assets
│   │   │   └── media_detector.py      # Video frame sampling & 3D thumbnail checks
│   │   ├── vector_store/
│   │   │   └── similarity.py          # Vector similarity search (FAISS / pgvector)
│   │   └── schemas.py                 # Request/response models (similarity score, match ID)
│   ├── tests/
│   └── requirements.txt
│
├── frontend/                          # Web3 User Interface (Next.js + TypeScript)
│   ├── src/
│   │   ├── app/                       # App router pages
│   │   │   ├── page.tsx               # Home / Featured drops & trending collections
│   │   │   ├── explore/               # Browse & filter by category, price, sale type
│   │   │   ├── create/                # Upload -> AI Check -> IPFS -> Mint flow
│   │   │   ├── asset/[id]/            # Asset viewer, Buy/Bid, & Ownership History timeline
│   │   │   └── profile/[address]/     # Wallet-based creator/collector portfolio & resales
│   │   ├── components/
│   │   │   ├── wallet/                # Connect Wallet button & network switcher
│   │   │   ├── media/                 # Renderers for Image, Audio, Video, 3D (.glb)
│   │   │   ├── marketplace/           # Listing card, Auction countdown, Bid modal
│   │   │   └── provenance/            # Ownership history timeline component
│   │   ├── hooks/                     # Custom Web3 hooks (useMint, useBuy, useAuction)
│   │   ├── lib/                       # wagmi/viem config, API client, formatters
│   │   └── styles/
│   └── package.json
│
├── shared/                            # Shared contracts & types across workspaces
│   ├── abis/                          # Auto-exported contract ABIs
│   ├── addresses/                     # Deployed contract addresses per chainId
│   └── types/                         # Shared TypeScript interfaces (Asset, Listing, History)
│
└── docs/                              # Architecture & planning documents
    ├── architecture.md                # System data flow & sequence diagrams
    ├── smart-contract-spec.md         # Roles, fees, royalties, security considerations
    └── api-spec.md                    # Backend & AI service endpoints
```

---

## 3. Why This Structure Works Well

1. **Clear Separation of Concerns:**
   - **On-chain trust (`contracts/`):** Money, ownership, royalties, and auctions live purely in audited Solidity contracts.
   - **Fast user experience (`backend/`):** Querying blockchain logs directly for every page load is slow. The backend indexes on-chain events into a database so Explore, Search, and Ownership History load instantaneously.
   - **Specialized AI runtime (`ai-service/`):** AI/ML libraries (PyTorch, OpenCV, CLIP, FAISS) belong in Python, completely decoupled from Node.js/Next.js so they can scale independently.
   - **Modern Web3 UI (`frontend/`):** Next.js handles routing and media rendering (images, audio, video, 3D models) while interacting directly with user wallets for signing transactions.

2. **Single Source of Truth (`shared/`):**
   - Whenever smart contracts are updated and compiled, `export-abi.ts` updates `shared/abis/` and `shared/addresses/`. Both `frontend/` and `backend/` import from `shared/`, eliminating ABI or type mismatch bugs.

3. **Multi-Asset & Extensible Design:**
   - `frontend/src/components/media/` isolates how each asset type (3D `.glb`, audio, video, image, certificates) is previewed.
   - `ai-service/app/detectors/` isolates detection logic per media type, so you can start with image duplicate detection in v1 and add audio/video/3D detectors later without rewriting the rest of the app.

4. **Security & Auditability:**
   - Keeping `contracts/` isolated with its own `test/` suite makes it easy to write thorough unit tests, run security analyzers, and audit before deploying to a testnet or mainnet.

---

## 4. Suggested Build Phases (Once Ready to Code)

- **Phase 1 — Smart Contracts:** Build & test `MarketplaceNFT.sol` and `Marketplace.sol` (minting, fixed-price, auctions, royalties, resale).
- **Phase 2 — AI Duplicate Detection:** Build the FastAPI service with image perceptual hashing + vector embeddings.
- **Phase 3 — Backend & Indexer:** Build IPFS upload, AI check orchestration, and on-chain event indexing for Ownership History.
- **Phase 4 — Frontend:** Build wallet connection, Create/Mint flow, Explore, Auction/Buy UI, and Provenance timeline.
