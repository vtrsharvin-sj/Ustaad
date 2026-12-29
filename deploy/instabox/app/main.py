import os
from fastapi import FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.api.routes.ustaad import router
from app.api.routes.ustaad_ratelimit import SlidingWindowLimiter
from app.accounts import router as account_router

app = FastAPI(title="Ustaad Tutor API", docs_url=None, redoc_url=None, openapi_url=None)
# The public demo has a shared limit because all visitors use one provider account.
app.add_middleware(GZipMiddleware, minimum_size=1500, compresslevel=4)
budget = SlidingWindowLimiter(limit=int(os.getenv("USTAAD_AI_PER_HOUR", "60")), window=3600)
@app.middleware("http")
async def protect_provider(request: Request, call_next):
    if request.url.path.startswith("/api/ustaad/") and request.url.path != "/api/ustaad/health" and request.method == "POST":
        allowed, retry = budget.allow("shared")
        if not allowed:
            return JSONResponse({"error":"Demo limit reached","code":"too_many_requests","retryable":True}, status_code=429, headers={"Retry-After":str(retry)})
    length = request.headers.get("content-length")
    if length and (not length.isdigit() or int(length) > 8_000_000):
        return JSONResponse({"error":"Request too large"}, status_code=413)
    return await call_next(request)

app.add_middleware(CORSMiddleware, allow_origins=["https://vtrsharvin-sj.github.io","https://sharvin.dev","https://www.sharvin.dev","http://localhost:5173","http://127.0.0.1:5173"], allow_methods=["GET","POST","PUT","OPTIONS"], allow_headers=["Content-Type","Authorization"], allow_credentials=False)
app.include_router(router, prefix="/api/ustaad")
app.include_router(account_router)

# Compile only approved AVR targets in an unprivileged, networkless container.
import asyncio, json, re, subprocess, uuid
from pydantic import BaseModel, Field, model_validator

class SketchFile(BaseModel):
    name: str = Field(max_length=80, pattern=r"^[A-Za-z0-9_-]+\.(ino|h|hpp|c|cpp)$")
    content: str = Field(max_length=32000)

class CompileRequest(BaseModel):
    board: str
    files: list[SketchFile] = Field(min_length=1, max_length=8)
    @model_validator(mode="after")
    def validate_files(self):
        if sum(f.name.endswith(".ino") for f in self.files) != 1:
            raise ValueError("Exactly one Arduino sketch is required")
        if len({f.name for f in self.files}) != len(self.files):
            raise ValueError("Duplicate filenames")
        return self

compile_budget = SlidingWindowLimiter(limit=int(os.getenv("USTAAD_AVR_PER_HOUR", "20")), window=3600)
compile_lock = asyncio.Lock()

@app.post("/api/compile/avr")
async def compile_avr(data: CompileRequest):
    if data.board not in {"arduino:avr:uno","arduino:avr:nano:cpu=atmega328","arduino:avr:mega"}:
        return JSONResponse({"success":False,"error":"Unsupported board","stdout":"","stderr":""}, status_code=422)
    allowed, retry = (False, 2) if compile_lock.locked() else compile_budget.allow("shared")
    if not allowed:
        return JSONResponse({"success":False,"error":"Compiler busy. Try again later.","stdout":"","stderr":""}, status_code=429, headers={"Retry-After":str(max(1,retry))})
    name = "ustaad-build-" + uuid.uuid4().hex
    async with compile_lock:
        def run():
            try:
                proc = subprocess.run([
                    "docker","run","--rm","-i","--name",name,"--network","none","--read-only",
                    "--cap-drop","ALL","--security-opt","no-new-privileges","--pids-limit","64",
                    "--memory","768m","--cpus","1","--ulimit","fsize=16777216:16777216",
                    "--tmpfs","/tmp:rw,exec,nosuid,nodev,size=96m,mode=1777",
                    "--tmpfs","/work:rw,exec,nosuid,nodev,size=192m,mode=1777",
                    "ustaad-avr:1"], input=data.model_dump_json(), text=True,
                    capture_output=True, timeout=105)
                if proc.returncode != 0:
                    raise RuntimeError("Compiler container failed")
                return json.loads(proc.stdout)
            finally:
                subprocess.run(["docker","rm","-f",name], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=15)
        try:
            return await asyncio.to_thread(run)
        except (OSError, subprocess.SubprocessError, ValueError, RuntimeError):
            return JSONResponse({"success":False,"error":"Compiler unavailable or timed out","stdout":"","stderr":""}, status_code=503)

esp_budget = SlidingWindowLimiter(limit=int(os.getenv("USTAAD_ESP_PER_HOUR", "6")), window=3600)
@app.post("/api/compile/esp32")
async def compile_esp32(data: CompileRequest):
    if data.board != "esp32:esp32:esp32":
        return JSONResponse({"success":False,"error":"Unsupported ESP32 board"}, status_code=422)
    allowed, retry = (False, 2) if compile_lock.locked() else esp_budget.allow("shared")
    if not allowed:
        return JSONResponse({"success":False,"error":"Compiler busy. Try again later."}, status_code=429, headers={"Retry-After":str(max(1,retry))})
    name = "ustaad-esp-" + uuid.uuid4().hex
    async with compile_lock:
        def run():
            try:
                proc = subprocess.run([
                    "docker","run","--rm","-i","--name",name,"--network","none","--read-only",
                    "--cap-drop","ALL","--security-opt","no-new-privileges","--pids-limit","128",
                    "--memory","2g","--cpus","2","--ulimit","fsize=134217728:134217728",
                    "--tmpfs","/tmp:rw,exec,nosuid,nodev,size=512m,mode=1777",
                    "--tmpfs","/work:rw,exec,nosuid,nodev,size=1024m,mode=1777",
                    "-v","/data/workspace/ustaad-esp32-toolchain:/opt/arduino:ro",
                    "-v","/data/workspace/ustaad-esp32-image/esp32-compiler.py:/compiler.py:ro",
                    "ustaad-avr:1"], input=data.model_dump_json(), text=True, capture_output=True, timeout=310)
                if proc.returncode != 0:
                    raise RuntimeError("Compiler container failed")
                return json.loads(proc.stdout)
            finally:
                subprocess.run(["docker","rm","-f",name], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=15)
        try:
            return await asyncio.to_thread(run)
        except (OSError, subprocess.SubprocessError, ValueError, RuntimeError):
            return JSONResponse({"success":False,"error":"ESP32 compiler unavailable or timed out"}, status_code=503)
