from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    phash_max_distance: int = 6
    duplicate_similarity_threshold: float = 0.92
    warning_similarity_threshold: float = 0.82
    data_dir: Path = Path("data")

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()
