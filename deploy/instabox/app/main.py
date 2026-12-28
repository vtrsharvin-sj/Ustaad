from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.api.routes.ustaad import router
from app.api.routes.ustaad_ratelimit import SlidingWindowLimiter

app = FastAPI(title="Ustaad Tutor API", docs_url=None, redoc_url=None, openapi_url=None)
# The public demo has a shared limit because all visitors use one provider account.
budget = SlidingWindowLimiter(limit=60, window=3600)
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

app.add_middleware(CORSMiddleware, allow_origins=["https://vtrsharvin-sj.github.io"], allow_methods=["GET","POST","OPTIONS"], allow_headers=["Content-Type"], allow_credentials=False)
app.include_router(router, prefix="/api/ustaad")
