"""Mühit dəyişənləri. Render-də: Dashboard -> Environment."""
import os

APP_VERSION = "2.2.0"

DATABASE_URL: str = os.getenv("DATABASE_URL", "")

JWT_SECRET: str = os.getenv("JWT_SECRET", "dev-only-secret-change-me-in-production-32+")
JWT_ALGORITHM = "HS256"
TOKEN_TTL_HOURS: int = int(os.getenv("TOKEN_TTL_HOURS", "12"))

CORS_ORIGINS: list[str] = [
    o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()
]
