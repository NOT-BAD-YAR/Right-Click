# Phase 4 Plan: Web3 Frontend UI (`frontend/`)

This document explains what the **Web3 Frontend (`frontend/`)** will do, **why** we design it this way for maximum user convenience and visual appeal, and **how** it connects to your Smart Contracts, AI Service, and Backend before we write any code.

---

## 1. What Phase 4 Will Do

The frontend is the **visual web application** (`Next.js` + `TypeScript` + `Tailwind CSS`) where creators and buyers interact with everything you built in Phases 1–3 through a sleek, intuitive interface:

1. **Effortless Wallet Connection:**
   - One-click **Connect MetaMask** button in the top navbar.
   - Shows your connected address, ETH balance, and network badge (`Hardhat Local 31337`).
   - **Auto Network Helper:** If MetaMask is on Ethereum Mainnet or another network, a single **"Switch to Hardhat Local"** button switches (or adds) `chainId: 31337` automatically.
2. **Create & Mint Studio (`/create`):**
   - Drag-and-drop file upload supporting Digital Art, Photography, Music, Videos, 3D Models, Collectibles, Gaming Assets, Digital Certificates, and Tokenized Physical Products.
   - **Live AI Originality Feedback:** Shows a clear visual badge from `ai-service` (`Unique — Ready to Mint`, `Warning`, or `Blocked — Duplicate Detected`).
   - **Step-by-Step Minting:** Calls `MarketplaceNFT.mintNFT(tokenURI, royaltyBps)` in MetaMask with clear progress indicators.
3. **Explore & Search Marketplace (`/explore`):**
   - Clean, responsive NFT card grid with live prices, creator/owner badges, and auction countdowns.
   - Instant filtering by **Category**, **Search text**, and **Sale Status** (All, Buy Now, Live Auction).
4. **Asset Detail, Trading & Ownership History (`/asset/[tokenId]`):**
   - **Multi-Media Previewer:** Displays images, plays audio/video, and renders metadata attributes cleanly.
   - **Smart Action Panel (Context-Aware):**
     - If **listed for fixed price** → Buyer sees **"Buy Now"**; Seller sees **"Cancel Listing"**.
     - If **in live auction** → Buyers see **Current Highest Bid + Countdown + "Place Bid"**; Outbid users see **"Withdraw Refund"**; After timer ends, anyone sees **"Settle Auction"**.
     - If **you own it & it's not listed** → You see **"List for Fixed Price"** or **"Start Timed Auction"** (automatically handles `approve` + `listItem`/`createAuction`!).
   - **Visual Ownership History Timeline:** Displays the full provenance chain (`Minted` → `Listed` → `Sold` → `Resold`) from your backend indexer.
5. **Wallet Profile & Owner Admin (`/profile`):**
   - Tabs for **Owned NFTs**, **Created NFTs**, and **Active Listings** for easy reselling.
   - If the connected wallet is the **Platform Owner** (`0xf39Fd6...2266`), displays a clean **"Withdraw Platform Fees"** card!

---

## 2. Why We Build It This Way (Convenience + Cool Design)

- **Modern Dark-Glass Aesthetic:** Deep obsidian background (`#0B0F19`), glassmorphic cards, subtle neon violet/cyan gradients, smooth hover animations, and crisp typography so it looks like a real flagship Web3 marketplace.
- **No Confusing Web3 Jargon:** Instead of raw hex errors or silent failures, buttons show clear states (`"1/2 Approving Marketplace..."` → `"2/2 Listing NFT..."` → `"Done!"`) and friendly toast notifications.
- **Zero External API Keys Needed for Wallet:** Using `ethers.js v6` (`BrowserProvider(window.ethereum)`) directly with MetaMask means no WalletConnect Project ID is required—it works immediately with your local Hardhat node.
- **Always in Sync (`shared/`):** Imports the exact contract ABIs and `31337.json` addresses from `shared/`.

---

## 3. How Everything Connects (Frontend Flow Diagram)

```mermaid
flowchart TD
    User["User + MetaMask Wallet"]
    Nav["Navbar: Connect Wallet + Network Switcher"]

    subgraph Pages["Next.js App Router Pages"]
        Home["/ Home (Hero + Featured Drops)"]
        Explore["/explore (Filters + Search Grid)"]
        Create["/create (Upload -> AI Check -> Mint)"]
        Detail["/asset/[id] (Buy / Bid / Resell + Ownership History)"]
        Profile["/profile (Owned / Created / Withdraw Fees)"]
    end

    BE["Backend API (:4000)"]
    AI["AI Service (:8000)"]
    Chain["Hardhat Blockchain (:8545)"]

    User --> Nav
    Nav --> Pages
    Create -- "1. POST /api/upload" --> BE
    BE -- "2. Duplicate check" --> AI
    Create -- "3. mintNFT(tokenURI, royaltyBps)" --> Chain
    Explore -- "GET /api/assets & /listings & /auctions" --> BE
    Detail -- "GET /api/assets/:id & /history" --> BE
    Detail -- "approve / buyItem / placeBid / listItem" --> Chain
    Profile -- "GET /api/profile/:address" --> BE
```

---

## 4. Planned File Structure for `frontend/`

```text
frontend/
├── src/
│   ├── app/
│   │   ├── layout.tsx               # Dark theme shell, Navbar, Toast provider, WalletProvider
│   │   ├── page.tsx                 # Home: Hero banner, stats, featured NFTs
│   │   ├── explore/page.tsx         # Explore: Search, category & sale-type filters
│   │   ├── create/page.tsx          # Create: Drag-drop upload, AI check, Mint NFT
│   │   ├── asset/[id]/page.tsx      # Detail: Media viewer, Buy/Bid/Resell, Ownership History
│   │   └── profile/page.tsx         # Profile: Owned, Created, Listings, Owner Fee Withdrawal
│   ├── components/
│   │   ├── Navbar.tsx               # Navigation links, wallet status, network switcher
│   │   ├── NFTCard.tsx              # Sleek card with media preview, price/bid badge
│   │   ├── MediaRenderer.tsx        # Renders image, audio, video, or fallback preview
│   │   └── OwnershipTimeline.tsx    # Visual provenance timeline component
│   ├── context/
│   │   └── WalletContext.tsx        # MetaMask connect, account/chain listeners, auto-switch 31337
│   └── lib/
│       ├── api.ts                   # Typed client for Backend (:4000) endpoints
│       └── contracts.ts             # Loads ABIs & addresses from /shared for ethers.js
├── package.json
├── tailwind.config.ts
└── .env.example                     # NEXT_PUBLIC_API_URL, NEXT_PUBLIC_CHAIN_ID
```

---

## 5. How We Will Test Phase 4 Locally

1. Keep **Hardhat (`:8545`)**, **AI Service (`:8000`)**, and **Backend (`:4000`)** running.
2. Start **Frontend (`:3000`)** with `npm run dev`.
3. Open **http://localhost:3000** in your browser:
   - Connect MetaMask (click **"Switch to Hardhat Local"** if prompted).
   - Upload a new image on `/create` → verify AI check passes → confirm Mint in MetaMask.
   - Try uploading the **same image** again → verify the UI blocks it with the AI Duplicate warning!
   - List the NFT for sale on `/asset/[id]`, switch to a second MetaMask account, **Buy** it, and watch the **Ownership History Timeline** update live (`MINTED` → `LISTED` → `SOLD`)!
