import base64
import hashlib
import hmac
import json
import os
import time

from fastapi.testclient import TestClient

from auth import verify_token

SECRET = os.environ["VISION_SHARED_SECRET"]


def make_token(sub="user-1", exp=None, secret=SECRET):
    exp = int(time.time()) + 600 if exp is None else exp
    body = base64.urlsafe_b64encode(json.dumps({"sub": sub, "exp": exp}).encode()).rstrip(b"=").decode()
    sig = hmac.new(secret.encode(), body.encode(), hashlib.sha256).digest()
    return f"{body}.{base64.urlsafe_b64encode(sig).rstrip(b'=').decode()}"


def test_valid_token_is_accepted():
    payload = verify_token(make_token(), SECRET)
    assert payload is not None and payload["sub"] == "user-1"


def test_expired_token_is_rejected():
    assert verify_token(make_token(exp=int(time.time()) - 1), SECRET) is None


def test_wrong_secret_is_rejected():
    assert verify_token(make_token(secret="another-secret-" + "y" * 32), SECRET) is None


def test_tampered_payload_is_rejected():
    body, sig = make_token().split(".")
    forged = base64.urlsafe_b64encode(json.dumps({"sub": "admin", "exp": 9999999999}).encode()).rstrip(b"=").decode()
    assert verify_token(f"{forged}.{sig}", SECRET) is None


def test_garbage_is_rejected():
    for bad in ["", "abc", "a.b.c", "!!!.???"]:
        assert verify_token(bad, SECRET) is None


def test_matches_typescript_format():
    # Token produced by src/lib/vision-token.ts with secret "s"*32, sub "u", exp 2000000000.
    from tests.fixtures import TS_TOKEN
    assert verify_token(TS_TOKEN, "s" * 32, now=1_900_000_000) == {"sub": "u", "exp": 2000000000}


def test_endpoints_require_token():
    from app import app
    client = TestClient(app)
    assert client.get("/health").status_code == 200
    for path in ["/cameras", "/events", "/detections/cam1", "/stream/cam1"]:
        assert client.get(path).status_code == 401, path
    assert client.get("/cameras", headers={"Authorization": f"Bearer {make_token()}"}).status_code == 200
    assert client.get(f"/events?token={make_token()}").status_code == 200
    assert client.get("/detections/nope", headers={"Authorization": f"Bearer {make_token()}"}).status_code == 404


def test_cors_is_not_wildcard():
    from app import app
    client = TestClient(app)
    r = client.get("/health", headers={"Origin": "https://evil.example"})
    assert r.headers.get("access-control-allow-origin") != "*"
    assert r.headers.get("access-control-allow-origin") != "https://evil.example"
