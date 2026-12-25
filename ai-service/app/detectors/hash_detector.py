import imagehash
from PIL import Image


def compute_phash(image: Image.Image) -> str:
    """Compute a 64-bit perceptual hash hex string for an image."""
    rgb = image.convert("RGB")
    return str(imagehash.phash(rgb))


def phash_distance(hash_a: str, hash_b: str) -> int:
    """Return Hamming distance between two perceptual hash hex strings."""
    return imagehash.hex_to_hash(hash_a) - imagehash.hex_to_hash(hash_b)
