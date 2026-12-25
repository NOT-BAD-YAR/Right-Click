import hashlib
import io
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

from app.config import settings
from app.detectors.hash_detector import compute_phash
from app.detectors.vector_detector import compute_visual_embedding
from app.schemas import (
    DuplicateCheckResponse,
    HealthResponse,
    IndexAssetResponse,
)
from app.store.index_store import AssetIndexStore

app = FastAPI(
    title="BTW AI Duplicate Detection Service",
    description="Pre-mint originality guard using Perceptual Hashing + Visual Embeddings.",
    version="1.0.0",
)

store = AssetIndexStore(settings.data_dir)


def _read_image(raw_bytes: bytes) -> Image.Image:
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img.load()
        return img
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(
            status_code=400, detail="Invalid or unsupported image file"
        ) from exc


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok", indexed_assets=store.count())


@app.post("/check-duplicate", response_model=DuplicateCheckResponse)
async def check_duplicate(
    file: UploadFile = File(...),
) -> DuplicateCheckResponse:
    raw = await file.read()
    img = _read_image(raw)

    phash = compute_phash(img)
    embedding = compute_visual_embedding(img)

    matched_id, phash_dist, similarity = store.find_best_match(phash, embedding)

    if matched_id is None:
        return DuplicateCheckResponse(
            is_duplicate=False,
            status="unique",
            similarity=0.0,
            phash_distance=None,
            matched_asset_id=None,
            reason="No existing assets indexed yet.",
        )

    # Layer 1: Perceptual Hash exact/near-exact match
    if phash_dist is not None and phash_dist <= settings.phash_max_distance:
        return DuplicateCheckResponse(
            is_duplicate=True,
            status="duplicate",
            similarity=max(similarity, 0.98),
            phash_distance=phash_dist,
            matched_asset_id=matched_id,
            reason=f"Perceptual hash match (distance={phash_dist}) with '{matched_id}'.",
        )

    # Layer 2: Visual Embedding cosine similarity
    if similarity >= settings.duplicate_similarity_threshold:
        return DuplicateCheckResponse(
            is_duplicate=True,
            status="duplicate",
            similarity=similarity,
            phash_distance=phash_dist,
            matched_asset_id=matched_id,
            reason=f"High visual similarity ({similarity:.2%}) to '{matched_id}'.",
        )

    if similarity >= settings.warning_similarity_threshold:
        return DuplicateCheckResponse(
            is_duplicate=False,
            status="warning",
            similarity=similarity,
            phash_distance=phash_dist,
            matched_asset_id=matched_id,
            reason=f"Moderate visual similarity ({similarity:.2%}) to '{matched_id}'. Review recommended.",
        )

    return DuplicateCheckResponse(
        is_duplicate=False,
        status="unique",
        similarity=similarity,
        phash_distance=phash_dist,
        matched_asset_id=None,
        reason="Asset appears unique.",
    )


@app.post("/index-asset", response_model=IndexAssetResponse)
async def index_asset(
    asset_id: str = Form(...),
    file: UploadFile = File(...),
) -> IndexAssetResponse:
    if not asset_id.strip():
        raise HTTPException(status_code=400, detail="asset_id cannot be empty")

    raw = await file.read()
    img = _read_image(raw)

    phash = compute_phash(img)
    embedding = compute_visual_embedding(img)
    store.add(asset_id.strip(), phash, embedding)

    return IndexAssetResponse(
        indexed=True,
        asset_id=asset_id.strip(),
        total_indexed=store.count(),
    )


@app.post("/check-file-hash", response_model=DuplicateCheckResponse)
async def check_file_hash(file: UploadFile = File(...)) -> DuplicateCheckResponse:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    digest = hashlib.sha256(raw).hexdigest()
    matched = store.find_file_hash(digest)
    if matched:
        return DuplicateCheckResponse(
            is_duplicate=True,
            status="duplicate",
            similarity=1.0,
            phash_distance=0,
            matched_asset_id=matched,
            reason=f"Exact file hash match with '{matched}'.",
        )
    return DuplicateCheckResponse(
        is_duplicate=False,
        status="unique",
        similarity=0.0,
        phash_distance=None,
        matched_asset_id=None,
        reason="File hash is unique.",
    )


@app.post("/index-file-hash")
async def index_file_hash(
    asset_id: str = Form(...),
    file: UploadFile = File(...),
):
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    digest = hashlib.sha256(raw).hexdigest()
    store.add_file_hash(asset_id.strip(), digest)
    return {"indexed": True, "asset_id": asset_id.strip(), "sha256": digest}
