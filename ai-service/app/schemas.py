from typing import Literal, Optional
from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: str
    indexed_assets: int


class DuplicateCheckResponse(BaseModel):
    is_duplicate: bool
    status: Literal["unique", "warning", "duplicate"]
    similarity: float
    phash_distance: Optional[int] = None
    matched_asset_id: Optional[str] = None
    reason: str


class IndexAssetResponse(BaseModel):
    indexed: bool
    asset_id: str
    total_indexed: int
