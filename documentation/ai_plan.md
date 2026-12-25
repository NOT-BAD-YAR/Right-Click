# Phase 2 Plan: AI Duplicate Artwork Detection (`ai-service/`)

This document explains what the **AI Duplicate Detection** service does, **why** it is placed here as a separate pre-mint layer, and **how** it works step-by-step before we write any code.

---

## 1. What Phase 2 Will Do

Phase 2 adds an **AI Originality Guard** to your NFT Marketplace. Whenever a creator uploads an artwork or digital creation, this service checks whether the same (or visually copied/edited) artwork already exists on your platform.

Specifically, it will:
1. **Check Uploaded Files Before Minting:** Compare a newly uploaded image against all previously minted artworks on your marketplace.
2. **Detect Both Exact & Edited Copies:** Catch not only identical files, but also **resized**, **compressed (PNG → JPG)**, **recolored**, **cropped**, or **slightly filtered** copies.
3. **Return a Clear Decision:** Reply with a similarity score (`0%` to `100%`), whether it is a duplicate (`is_duplicate: true/false`), and which existing NFT it matched.
4. **Index Newly Minted Artworks:** Once a unique creation is minted, store its fingerprint so future uploads are checked against it too.

---

## 2. Why We Put It Here (Design Reasoning)

### A. Why Run AI Check *Before* Minting?
- **Blockchains are permanent:** Once an NFT is minted on-chain, it cannot be erased. Stopping duplicates **before** the mint transaction protects creators and keeps your marketplace trustworthy.
- **Saves gas:** Creators don't waste gas minting an item that would be rejected or hidden later.

### B. Why a Separate Python Service (`ai-service/`) Instead of Putting It in Solidity or Node.js?
- **Why not in Smart Contracts (Solidity)?** Blockchains are deterministic ledgers—they cannot read image pixels, run neural networks, or search thousands of vectors. Doing so on-chain would be impossible or cost thousands of dollars in gas.
- **Why Python (`FastAPI`) instead of Node.js?** Python is the native ecosystem for Computer Vision and AI (`Pillow`, `imagehash`, `CLIP` / `ONNX`, `FAISS`). Keeping AI in its own microservice means your `backend/` (Node.js) and `contracts/` (Solidity) stay lightweight, and the AI service can scale independently.

---

## 3. How It Works (Step-by-Step)

### A. End-to-End Flow Diagram

```mermaid
flowchart TD
    Upload["Creator Uploads Artwork"]
    API["ai-service (FastAPI): /check-duplicate"]
    L1["Layer 1: Perceptual Hash (pHash)"]
    L2["Layer 2: AI Visual Embedding (CLIP / CNN)"]
    DB["Fingerprint & Vector Store (FAISS + Metadata)"]
    Decision{"Similarity Score?"}
    Block["BLOCKED: Duplicate / Copy Detected"]
    Allow["APPROVED: Unique Creation"]
    Mint["Pin to IPFS & Mint NFT on MarketplaceNFT.sol"]
    Index["/index-asset: Save Fingerprint for Future Checks"]

    Upload --> API
    API --> L1
    L1 -- "Exact / Near-exact hash match" --> Block
    L1 -- "No exact match" --> L2
    L2 --> DB
    DB --> Decision
    Decision -- "High similarity (>= 92%)" --> Block
    Decision -- "Unique (< 92%)" --> Allow
    Allow --> Mint
    Mint --> Index
    Index --> DB
```

### B. The Two-Layer Detection Pipeline

Using **two layers** gives us both **speed** and **intelligence**:

| Layer | Technology | What It Catches | Speed |
| :--- | :--- | :--- | :--- |
| **Layer 1: Perceptual Hash** | `pHash` / `dHash` (`imagehash`) | Exact duplicates, resized images, PNG ↔ JPG conversions, minor brightness/compression changes | ~5 ms |
| **Layer 2: AI Visual Embedding** | Pre-trained Vision Model (`CLIP` / `ResNet`) + `FAISS` vector search | Cropped artworks, color-shifted/filtered copies, rotated or watermarked versions | ~30–100 ms |

#### Why Two Layers?
- A normal **file hash (SHA-256)** breaks if someone changes even **1 pixel** or saves a PNG as a JPG.
- **Perceptual Hashing (pHash)** looks at the *visual structure* of the image, so resizing or re-saving still produces almost the same hash.
- **AI Embeddings** go even deeper: a vision model converts the artwork into a mathematical vector (e.g., 512 numbers representing shapes, objects, style, and composition). Even if someone crops or recolors the art, its vector remains very close to the original in `FAISS`.

### C. Similarity Thresholds
- **92% – 100% similarity (or pHash distance ≤ 5):** Treated as a **Duplicate (`is_duplicate = true`)** → Minting is blocked, and the user is shown the matching asset.
- **82% – 91% similarity:** Treated as **Suspicious / Near-Similar (`status = "warning"`)** → Flagged for review or warning.
- **Below 82%:** Treated as **Unique (`is_duplicate = false`)** → Approved for IPFS upload and minting.

*(These thresholds are configurable in `.env` so we can tune them easily.)*

---

## 4. Planned File Structure for `ai-service/`

```text
ai-service/
├── app/
│   ├── main.py                  # FastAPI app (/health, /check-duplicate, /index-asset)
│   ├── config.py                # Thresholds, model name, storage paths
│   ├── schemas.py               # Pydantic request/response models
│   ├── detectors/
│   │   ├── hash_detector.py     # Layer 1: Perceptual hashing (pHash)
│   │   └── vector_detector.py   # Layer 2: AI visual embeddings
│   └── store/
│       └── index_store.py       # FAISS vector index + JSON/SQLite hash store
├── tests/
│   └── test_duplicate_check.py  # Automated tests (original vs. resized/cropped/edited)
├── requirements.txt             # fastapi, uvicorn, pillow, imagehash, faiss-cpu, etc.
└── .env.example
```

---

## 5. Planned API Endpoints

| Endpoint | Method | Input | Output |
| :--- | :--- | :--- | :--- |
| `/health` | `GET` | — | `{ "status": "ok", "indexed_assets": 12 }` |
| `/check-duplicate` | `POST` | Image file (`multipart/form-data`) | `{ "is_duplicate": true/false, "status": "unique\|warning\|duplicate", "similarity": 0.96, "matched_asset_id": "nft_1" }` |
| `/index-asset` | `POST` | Image file + `asset_id` | `{ "indexed": true, "asset_id": "nft_1" }` |

> **Future Extension (Beyond v1):**
> The same `detectors/` pattern lets us plug in **audio fingerprinting** (for Music NFTs) and **video frame sampling** (for Video NFTs) later without changing the API contract.

---

## 6. How We Will Test Phase 2 Locally

Once built, you will be able to test it directly from your browser using FastAPI's built-in visual Swagger UI (`http://127.0.0.1:8000/docs`) and automated `pytest` tests:
1. Index an original artwork (`asset_id = "art_1"`).
2. Upload an **unrelated image** → returns `is_duplicate: false`.
3. Upload a **resized or JPG-compressed copy** of `art_1` → caught by Layer 1 (`is_duplicate: true`).
4. Upload a **cropped or color-edited copy** of `art_1` → caught by Layer 2 (`is_duplicate: true`).
