import os
from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class Config:
    database_url: str
    productive_threshold: int
    skip_auth: bool
    # Firebase credentials — provide one of these (path takes priority)
    firebase_credentials_path: Optional[str]   # path to service account JSON file
    firebase_credentials_json: Optional[str]   # raw JSON string (for K8s secrets)


def load() -> Config:
    return Config(
        database_url=_require("DATABASE_URL"),
        productive_threshold=int(os.environ.get("PRODUCTIVE_THRESHOLD", "60")),
        skip_auth=os.environ.get("SKIP_AUTH", "false").lower() == "true",
        firebase_credentials_path=os.environ.get("FIREBASE_CREDENTIALS_PATH"),
        firebase_credentials_json=os.environ.get("FIREBASE_CREDENTIALS_JSON"),
    )


def _require(key: str) -> str:
    value = os.environ.get(key)
    if not value:
        raise RuntimeError(f"Missing required environment variable: {key}")
    return value
