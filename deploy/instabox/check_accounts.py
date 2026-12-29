"""Isolated storage smoke check. Run from deploy/instabox with the API environment."""
import json
import os
import tempfile
from pathlib import Path

from app.accounts import SnapshotWrite, connect, read_account, write_account
from contextlib import closing
from fastapi import HTTPException


def check():
    with tempfile.TemporaryDirectory() as directory:
        os.environ["USTAAD_ACCOUNT_DB"] = str(Path(directory) / "smoke.sqlite")
        snapshot = {"progress": {"schema": 2, "events": [{"k": "lesson", "key": "l1"}]},
                    "projects": [], "workspaces": [], "prefs": {}}
        payload = json.dumps(snapshot)
        with closing(connect()) as db, db:
            db.executemany("INSERT INTO accounts VALUES (?,?,?,?)",
                           ((f"test-{i}", 1, payload, 20) for i in range(10000)))
        for user in ("test-0", "test-5000", "test-9999"):
            assert read_account(user, 1) == {"revision": 1, "unchanged": True}
            assert read_account(user)["snapshot"] == snapshot
        change = SnapshotWrite(revision=1, snapshot=snapshot)
        assert write_account(change, "test-5000")["revision"] == 2
        assert read_account("test-5000", 1)["revision"] == 2
        assert read_account("test-0")["revision"] == 1
        try:
            write_account(change, "test-5000")
        except HTTPException as err:
            assert err.status_code == 409
        else:
            raise AssertionError("Stale write accepted")
        print("Passed: 10,000 synthetic rows, conditional reads, isolated write and stale revision rejection")


if __name__ == "__main__":
    check()
