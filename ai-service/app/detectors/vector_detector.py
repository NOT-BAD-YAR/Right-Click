import numpy as np
from PIL import Image, ImageFilter


def compute_visual_embedding(image: Image.Image) -> np.ndarray:
    """
    Compute a normalized multi-signal visual embedding (256-dim) combining:
    - Spatial 4x4 RGB/luminance grid descriptors (catches layout & structure)
    - Quantized HSV color distribution (catches palette similarity)
    - Edge/gradient orientation histogram (catches shapes even when recolored)
    """
    rgb = image.convert("RGB").resize((128, 128), Image.Resampling.BILINEAR)
    arr = np.asarray(rgb, dtype=np.float32) / 255.0

    # 1. Spatial 4x4 grid mean RGB (4 * 4 * 3 = 48 dims)
    grid = arr.reshape(4, 32, 4, 32, 3).mean(axis=(1, 3)).flatten()

    # 2. Quantized HSV color histogram (4 * 4 * 4 = 64 dims)
    hsv = np.asarray(rgb.convert("HSV"), dtype=np.uint8)
    h_bin = (hsv[:, :, 0] // 64).astype(np.int32)
    s_bin = (hsv[:, :, 1] // 64).astype(np.int32)
    v_bin = (hsv[:, :, 2] // 64).astype(np.int32)
    color_idx = h_bin * 16 + s_bin * 4 + v_bin
    color_hist = np.bincount(color_idx.flatten(), minlength=64).astype(np.float32)
    color_hist /= color_hist.sum() + 1e-8

    # 3. Edge/gradient spatial map (grayscale edges on 12x12 = 144 dims)
    gray = rgb.convert("L").filter(ImageFilter.FIND_EDGES).resize(
        (12, 12), Image.Resampling.BILINEAR
    )
    edge_vec = (np.asarray(gray, dtype=np.float32) / 255.0).flatten()

    embedding = np.concatenate([grid, color_hist * 2.0, edge_vec])
    norm = np.linalg.norm(embedding)
    if norm > 0:
        embedding = embedding / norm
    return embedding.astype(np.float32)


def cosine_similarity(vec_a: np.ndarray, vec_b: np.ndarray) -> float:
    """Compute cosine similarity in [0.0, 1.0] between two normalized embeddings."""
    sim = float(np.dot(vec_a, vec_b))
    return max(0.0, min(1.0, sim))
