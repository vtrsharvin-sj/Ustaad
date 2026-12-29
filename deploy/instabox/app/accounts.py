"""Authenticated learning snapshots. Identity is derived only from verified Clerk JWTs."""
from contextlib import closing
import json
import os
import sqlite3
from pathlib import Path

import jwt
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/account", tags=["account"])
ISSUER = os.environ.get("CLERK_ISSUER", "https://unbiased-ferret-8854.clerk.accounts.dev").rstrip("/")
PARTIES = set(os.environ.get("CLERK_AUTHORIZED_PARTIES", "https://sharvin.dev,https://www.sharvin.dev,https://vtrsharvin-sj.github.io,http://localhost:5173,http://127.0.0.1:5173").split(","))
jwks = jwt.PyJWKClient(ISSUER + "/.well-known/jwks.json", cache_keys=True, lifespan=300)


def current_user(authorization: str | None = Header(default=None)) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Sign in required")
    try:
        token = authorization[7:]
        key = jwks.get_signing_key_from_jwt(token).key
        claims = jwt.decode(token, key, algorithms=["RS256"], issuer=ISSUER,
                            options={"require": ["exp", "iat", "sub", "iss"], "verify_aud": False})
        if claims.get("azp") not in PARTIES or not isinstance(claims["sub"], str):
            raise ValueError("Invalid authorized party")
        return claims["sub"]
    except (jwt.PyJWTError, ValueError, OSError):
        raise HTTPException(401, "Invalid session") from None


def connect():
    path = Path(os.environ.get("USTAAD_ACCOUNT_DB", "data/accounts.sqlite3"))
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=15)
    db.execute("CREATE TABLE IF NOT EXISTS accounts (user_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, snapshot TEXT NOT NULL, points INTEGER NOT NULL)")
    return db


class SnapshotWrite(BaseModel):
    revision: int = Field(ge=0)
    snapshot: dict


def points_for(snapshot: dict) -> int:
    progress = snapshot.get("progress")
    if not isinstance(progress, dict) or progress.get("schema") != 2 or not isinstance(progress.get("events"), list):
        raise HTTPException(422, "Invalid progress")
    seen = set()
    points = 0
    for event in progress["events"]:
        if not isinstance(event, dict) or not isinstance(event.get("key"), str):
            raise HTTPException(422, "Invalid event")
        kind, key = event.get("k"), event["key"]
        if kind not in ("step", "quiz", "lesson") or len(key) > 100:
            raise HTTPException(422, "Invalid event")
        if (kind, key) in seen:
            continue
        seen.add((kind, key))
        points += (2 if event.get("assisted") is True else 5) if kind == "step" else 10 if kind == "quiz" else 20
    return points


@router.get("")
def read_account(user: str = Depends(current_user), known: int | None = None):
    with closing(connect()) as db, db:
        if known is not None:
            current = db.execute("SELECT revision FROM accounts WHERE user_id=?", (user,)).fetchone()
            if current and current[0] == known:
                return {"revision": known, "unchanged": True}
        row = db.execute("SELECT revision,snapshot,points FROM accounts WHERE user_id=?", (user,)).fetchone()
    return {"revision": row[0], "snapshot": json.loads(row[1]), "points": row[2]} if row else {"revision": 0, "snapshot": None, "points": 0}


@router.put("")
def write_account(data: SnapshotWrite, user: str = Depends(current_user)):
    encoded = json.dumps(data.snapshot, separators=(",", ":"), ensure_ascii=False)
    if len(encoded.encode("utf-8")) > 7_000_000:
        raise HTTPException(413, "Snapshot too large")
    points = points_for(data.snapshot)
    with closing(connect()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT revision FROM accounts WHERE user_id=?", (user,)).fetchone()
        revision = row[0] if row else 0
        if revision != data.revision:
            raise HTTPException(409, "Account changed on another device")
        revision += 1
        db.execute("INSERT INTO accounts VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,snapshot=excluded.snapshot,points=excluded.points",
                   (user, revision, encoded, points))
    return {"revision": revision, "points": points}
