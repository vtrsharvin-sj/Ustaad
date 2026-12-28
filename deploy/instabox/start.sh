#!/bin/sh
set -eu
cd "$(dirname "$0")"
set -a
. .secrets/env
set +a
exec .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8765
