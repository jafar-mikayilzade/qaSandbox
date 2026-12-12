"""JWT token və icazə yoxlamaları."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .config import JWT_ALGORITHM, JWT_SECRET, TOKEN_TTL_HOURS

bearer_scheme = HTTPBearer(
    auto_error=False,
    description="POST /api/auth/login cavabındakı access_token dəyəri.",
)

_UNAUTH_HEADERS = {"WWW-Authenticate": "Bearer"}


@dataclass(frozen=True)
class Principal:
    id: int
    username: str
    role: str


def create_token(user: dict) -> tuple[str, int]:
    ttl = TOKEN_TTL_HOURS * 3600
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user["id"]),
        "username": user["username"],
        "role": user["role"],
        "iat": now,
        "exp": now + timedelta(seconds=ttl),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM), ttl


def current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> Principal:
    if creds is None:
        raise HTTPException(401, "Token tələb olunur (Authorization: Bearer <token>)", headers=_UNAUTH_HEADERS)
    try:
        data = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return Principal(id=int(data["sub"]), username=data["username"], role=data["role"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(401, "Token etibarsızdır və ya vaxtı bitib", headers=_UNAUTH_HEADERS)


def ensure_self_or_admin(me: Principal, user_id: int) -> None:
    """İstifadəçi yalnız öz məlumatına toxuna bilər; admin hamısına."""
    if me.role != "admin" and me.id != user_id:
        raise HTTPException(403, "Bu əməliyyat üçün icazəniz yoxdur")
