"""Token check for the vision service.

The web app issues short-lived tokens to authority accounts
(src/lib/vision-token.ts). Format:

    base64url(JSON {"sub": <user id>, "exp": <unix seconds>}) "." base64url(HMAC-SHA256(body))

signed with VISION_SHARED_SECRET. Keep this file and the TypeScript side in sync.
"""

import base64
import hashlib
import hmac
import json
import os
import time

from fastapi import HTTPException, Request

SECRET = os.getenv("VISION_SHARED_SECRET", "")
# Escape hatch for purely local experiments. Never set this on a deployed service.
AUTH_DISABLED = os.getenv("VISION_AUTH_DISABLED", "0") == "1"

if not AUTH_DISABLED and len(SECRET) < 32:
    raise RuntimeError(
        "VISION_SHARED_SECRET must be set (at least 32 characters) and match the web app. "
        "Generate one with: openssl rand -hex 32  "
        "(or set VISION_AUTH_DISABLED=1 for local-only testing)."
    )


def _b64decode(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def verify_token(token: str, secret: str, now: float | None = None) -> dict | None:
    """Return the payload if the token is authentic and unexpired, else None."""
    try:
        body, sig = token.split(".")
        expected = hmac.new(secret.encode(), body.encode(), hashlib.sha256).digest()
        if not hmac.compare_digest(expected, _b64decode(sig)):
            return None
        payload = json.loads(_b64decode(body))
    except (ValueError, json.JSONDecodeError):
        return None
    if not isinstance(payload.get("sub"), str) or not isinstance(payload.get("exp"), (int, float)):
        return None
    if payload["exp"] <= (time.time() if now is None else now):
        return None
    return payload


def require_token(request: Request) -> dict:
    """FastAPI dependency: accepts `Authorization: Bearer <token>` or `?token=`
    (the MJPEG <img> tag cannot send headers)."""
    if AUTH_DISABLED:
        return {"sub": "local-dev"}
    header = request.headers.get("authorization", "")
    token = header[7:] if header.lower().startswith("bearer ") else request.query_params.get("token", "")
    payload = verify_token(token, SECRET) if token else None
    if payload is None:
        raise HTTPException(status_code=401, detail="Missing or invalid token")
    return payload
