import json
from pathlib import Path
from typing import Dict, List, Optional, Tuple
import numpy as np

from app.detectors.hash_detector import phash_distance
from app.detectors.vector_detector import cosine_similarity


class AssetIndexStore:
    """Stores perceptual hashes and visual embeddings on disk for fast similarity lookup."""

    def __init__(self, data_dir: Path) -> None:
        self.data_dir = data_dir
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.meta_path = self.data_dir / "assets.json"
        self.vectors_path = self.data_dir / "vectors.npz"
        self.hashes_path = self.data_dir / "file_hashes.json"

        self.records: List[Dict[str, str]] = []
        self.vectors: Dict[str, np.ndarray] = {}
        self.file_hashes: Dict[str, str] = {}
        self._load()

    def _load(self) -> None:
        if self.meta_path.exists():
            self.records = json.loads(self.meta_path.read_text(encoding="utf-8"))
        if self.vectors_path.exists():
            data = np.load(self.vectors_path)
            self.vectors = {k: data[k] for k in data.files}
        if self.hashes_path.exists():
            self.file_hashes = json.loads(
                self.hashes_path.read_text(encoding="utf-8")
            )

    def _save(self) -> None:
        self.meta_path.write_text(
            json.dumps(self.records, indent=2), encoding="utf-8"
        )
        self.hashes_path.write_text(
            json.dumps(self.file_hashes, indent=2), encoding="utf-8"
        )
        if self.vectors:
            np.savez_compressed(self.vectors_path, **self.vectors)

    def add_file_hash(self, asset_id: str, sha256: str) -> None:
        self.file_hashes[sha256] = asset_id
        self._save()

    def find_file_hash(self, sha256: str) -> Optional[str]:
        return self.file_hashes.get(sha256)

    def add(self, asset_id: str, phash: str, embedding: np.ndarray) -> None:
        # Replace if asset_id already exists
        self.records = [r for r in self.records if r["asset_id"] != asset_id]
        self.records.append({"asset_id": asset_id, "phash": phash})
        self.vectors[asset_id] = embedding
        self._save()

    def count(self) -> int:
        return len(self.records)

    def find_best_match(
        self, phash: str, embedding: np.ndarray
    ) -> Tuple[Optional[str], Optional[int], float]:
        """
        Return (best_asset_id, best_phash_distance, best_cosine_similarity).
        """
        if not self.records:
            return None, None, 0.0

        best_id: Optional[str] = None
        best_dist: Optional[int] = None
        best_sim: float = 0.0

        for rec in self.records:
            aid = rec["asset_id"]
            dist = phash_distance(phash, rec["phash"])
            vec = self.vectors.get(aid)
            sim = cosine_similarity(embedding, vec) if vec is not None else 0.0

            # Rank by similarity, breaking ties with smaller pHash distance
            if best_id is None or (sim > best_sim) or (
                sim == best_sim and best_dist is not None and dist < best_dist
            ):
                best_id = aid
                best_dist = dist
                best_sim = sim

            # Also ensure an exact/near-exact pHash match is never overshadowed
            if best_dist is not None and dist < best_dist and dist <= 6 and sim >= 0.85:
                best_id = aid
                best_dist = dist
                best_sim = max(best_sim, sim)

        return best_id, best_dist, round(best_sim, 4)
