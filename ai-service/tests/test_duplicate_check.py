import io
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageEnhance

from app.main import app, store
from app.store.index_store import AssetIndexStore


def _make_artwork_a() -> Image.Image:
    """Create a distinctive geometric artwork (blue/gold gradient + shapes)."""
    img = Image.new("RGB", (256, 256), (20, 40, 120))
    draw = ImageDraw.Draw(img)
    draw.ellipse([40, 40, 216, 216], fill=(240, 180, 40))
    draw.rectangle([90, 90, 166, 166], fill=(20, 40, 120))
    draw.line([(0, 0), (256, 256)], fill=(255, 255, 255), width=6)
    return img


def _make_artwork_b() -> Image.Image:
    """Create a completely different artwork (red/green stripes + triangles)."""
    img = Image.new("RGB", (256, 256), (180, 20, 30))
    draw = ImageDraw.Draw(img)
    for y in range(0, 256, 32):
        draw.rectangle([0, y, 256, y + 14], fill=(20, 170, 60))
    draw.polygon([(128, 20), (20, 230), (236, 230)], fill=(15, 15, 15))
    return img


def _to_bytes(img: Image.Image, fmt: str = "PNG") -> bytes:
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


@pytest.fixture(autouse=True)
def isolated_store(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    fresh = AssetIndexStore(tmp_path / "ai_data")
    monkeypatch.setattr("app.main.store", fresh)
    yield fresh


def test_health_and_unique_flow():
    client = TestClient(app)

    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "indexed_assets": 0}

    # Index Artwork A
    art_a = _make_artwork_a()
    idx_res = client.post(
        "/index-asset",
        data={"asset_id": "nft_1"},
        files={"file": ("art_a.png", _to_bytes(art_a), "image/png")},
    )
    assert idx_res.status_code == 200
    assert idx_res.json()["total_indexed"] == 1

    # Check unrelated Artwork B -> should be unique
    art_b = _make_artwork_b()
    chk_res = client.post(
        "/check-duplicate",
        files={"file": ("art_b.png", _to_bytes(art_b), "image/png")},
    )
    assert chk_res.status_code == 200
    data = chk_res.json()
    assert data["is_duplicate"] is False
    assert data["status"] == "unique"


def test_detects_resized_jpg_duplicate():
    client = TestClient(app)
    art_a = _make_artwork_a()

    client.post(
        "/index-asset",
        data={"asset_id": "nft_1"},
        files={"file": ("art_a.png", _to_bytes(art_a, "PNG"), "image/png")},
    )

    # Resize & convert to compressed JPEG
    resized_jpg = art_a.resize((128, 128))
    chk_res = client.post(
        "/check-duplicate",
        files={"file": ("copy.jpg", _to_bytes(resized_jpg, "JPEG"), "image/jpeg")},
    )
    assert chk_res.status_code == 200
    data = chk_res.json()
    assert data["is_duplicate"] is True
    assert data["status"] == "duplicate"
    assert data["matched_asset_id"] == "nft_1"


def test_detects_brightness_edited_copy():
    client = TestClient(app)
    art_a = _make_artwork_a()

    client.post(
        "/index-asset",
        data={"asset_id": "nft_1"},
        files={"file": ("art_a.png", _to_bytes(art_a), "image/png")},
    )

    # Brightness + contrast tweak
    edited = ImageEnhance.Brightness(art_a).enhance(1.35)
    chk_res = client.post(
        "/check-duplicate",
        files={"file": ("edited.png", _to_bytes(edited), "image/png")},
    )
    assert chk_res.status_code == 200
    data = chk_res.json()
    assert data["is_duplicate"] is True
    assert data["matched_asset_id"] == "nft_1"


def test_rejects_invalid_file():
    client = TestClient(app)
    res = client.post(
        "/check-duplicate",
        files={"file": ("not_an_image.txt", b"hello world", "text/plain")},
    )
    assert res.status_code == 400
