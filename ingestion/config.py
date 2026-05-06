import os
from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class Config:
    database_url: str
    base_url: str
    window_minutes: int
    page_limit: int
    # Permanent token (preferred) — request from Tata support
    smartflo_api_key: Optional[str]
    # Short-lived token credentials — used if api_key is not set
    smartflo_email: Optional[str]
    smartflo_password: Optional[str]


def load() -> Config:
    cfg = Config(
        database_url=_require("DATABASE_URL"),
        base_url=os.environ.get(
            "SMARTFLO_BASE_URL",
            "https://api-smartflo.tatateleservices.com",
        ),
        window_minutes=int(os.environ.get("WINDOW_MINUTES", "10")),
        page_limit=int(os.environ.get("PAGE_LIMIT", "100")),
        smartflo_api_key=os.environ.get("SMARTFLO_API_KEY"),
        smartflo_email=os.environ.get("SMARTFLO_EMAIL"),
        smartflo_password=os.environ.get("SMARTFLO_PASSWORD"),
    )

    has_key = bool(cfg.smartflo_api_key)
    has_creds = bool(cfg.smartflo_email and cfg.smartflo_password)

    if not has_key and not has_creds:
        raise RuntimeError(
            "Set either SMARTFLO_API_KEY (permanent token) "
            "or both SMARTFLO_EMAIL + SMARTFLO_PASSWORD"
        )

    return cfg


def _require(key: str) -> str:
    value = os.environ.get(key)
    if not value:
        raise RuntimeError(f"Missing required environment variable: {key}")
    return value
