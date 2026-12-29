"""
ustaad.py - Ustaad AI routes inside Velxio
Sarvam products used:
  - sarvam-105b-conversations  : LLM for teaching, explanations, quiz evaluation
  - bulbul:v4-flash            : TTS (Bulbul) - speaks lessons in Tamil/Hindi/English
  - saaras:v4                  : STT (Saaras) - transcribes student voice input
  - mayura:v1                  : Translation (Mayura) - translates lesson content
  - sarvam-prism               : Decisions (Prism) - scores quiz answers pass/fail

Rules for every route here:
  - The Sarvam key is read from the server environment only and is never returned or logged.
  - Request bodies are validated with Pydantic (length limits, language whitelist); invalid
    input gives 422, never 500.
  - Upstream failures are mapped to typed JSON errors
    ``{"error": ..., "code": ..., "retryable": bool}``. Upstream bodies and headers are never
    forwarded.
  - Personal data: the chat prompt contains only the lesson/circuit context the client sends
    (board, parts, wires, truncated sketch, compile error, lesson title, step type, and
    optional circuit mistakes / previous answers). No name, IP, account or device identifier
    is sent to Sarvam. Nothing is stored server-side.
  - Lessons, circuit checks and deterministic quizzes do not call any of these routes.
"""
import os, base64, logging, time
from typing import Any, Literal, Optional

import httpx
from fastapi import APIRouter, UploadFile, File, Form
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.api.routes.ustaad_ratelimit import RateLimitedRoute

logger = logging.getLogger(__name__)
router = APIRouter()
# AI routes (rate limited per client IP, Requirement 22.4). /health stays on `router` and is exempt.
ai = APIRouter(route_class=RateLimitedRoute)

SARVAM   = "https://api.sarvam.ai"
KEY      = os.getenv("SARVAM_API_KEY", "")
SPEAKERS = {"ta-IN":"meera_ta_conversational","hi-IN":"ishita_hi_conversational","en-IN":"simran_en_customer"}

Lang = Literal["en-IN", "hi-IN", "ta-IN"]

UPSTREAM_TIMEOUT = 30
MAX_AUDIO_BYTES = 5 * 1024 * 1024
ALLOWED_AUDIO_TYPES = {
    "audio/webm": "webm", "audio/ogg": "ogg", "audio/wav": "wav", "audio/x-wav": "wav",
    "audio/wave": "wav", "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/mp4": "mp4",
}

# Tests may set this to an httpx.MockTransport so no real network call is made.
_TRANSPORT: Optional[httpx.AsyncBaseTransport] = None


def hdr(): return {"api-subscription-key": KEY}


# ── Credits status (no paid call) ───────────────────────────────────────────
# /health never calls Sarvam. When a real upstream call answers 402 we remember it for CREDITS_TTL seconds so
# /health can report {ai_available: false, reason: "insufficient_credits"}. Any later upstream success clears it.
CREDITS_TTL = 300.0
_credits_exhausted_at: Optional[float] = None
_clock = time.monotonic  # tests replace this


def _note_credits_exhausted() -> None:
    global _credits_exhausted_at
    _credits_exhausted_at = _clock()


def _note_upstream_ok() -> None:
    global _credits_exhausted_at
    _credits_exhausted_at = None


def _credits_exhausted() -> bool:
    return _credits_exhausted_at is not None and (_clock() - _credits_exhausted_at) < CREDITS_TTL


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=UPSTREAM_TIMEOUT, transport=_TRANSPORT)


# ── Error mapping ───────────────────────────────────────────────────────────
def _err(status: int, error: str, code: str, retryable: bool, extra: Optional[dict] = None,
         headers: Optional[dict] = None) -> JSONResponse:
    body = {"error": error, "code": code, "retryable": retryable}
    if extra:
        body.update(extra)
    return JSONResponse(body, status_code=status, headers=headers)


def _not_configured(extra: Optional[dict] = None) -> JSONResponse:
    return _err(503, "provider_unavailable", "not_configured", False, extra)


def _map_status(status: int, upstream_retry_after: Optional[str], extra: Optional[dict]) -> JSONResponse:
    if status == 402:
        _note_credits_exhausted()
        return _err(503, "provider_unavailable", "insufficient_credits", False, extra)
    if status in (401, 403):
        return _err(503, "provider_unavailable", "auth", False, extra)
    if status == 429:
        ra = upstream_retry_after if (upstream_retry_after or "").isdigit() else "30"
        return _err(429, "provider_rate_limited", "rate_limited", True, extra, {"Retry-After": ra})
    if 400 <= status < 500:
        return _err(502, "provider_unavailable", "upstream_rejected", False, extra)
    return _err(503, "provider_unavailable", "upstream_error", True, extra)


def _map_exception(exc: Exception, extra: Optional[dict] = None) -> JSONResponse:
    """Map any upstream failure to a safe typed response. Never includes upstream text."""
    if isinstance(exc, httpx.HTTPStatusError):
        status = exc.response.status_code
        logger.warning("Sarvam upstream status %s", status)
        return _map_status(status, exc.response.headers.get("retry-after"), extra)
    if isinstance(exc, httpx.TimeoutException):
        logger.warning("Sarvam upstream timeout")
        return _err(504, "timeout", "timeout", True, extra)
    if isinstance(exc, httpx.TransportError):
        logger.warning("Sarvam upstream network error: %s", type(exc).__name__)
        return _err(503, "provider_unavailable", "network", True, extra)
    logger.warning("Sarvam upstream unexpected error: %s", type(exc).__name__)
    return _err(503, "provider_unavailable", "upstream_error", True, extra)


# ── Request models ──────────────────────────────────────────────────────────
class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


def _clip_list(v: Any, n: int = 20, item: int = 120) -> Any:
    if v is None:
        return []
    if isinstance(v, (list, tuple)):
        return [str(x)[:item] for x in v[:n] if isinstance(x, (str, int, float))]
    return v  # wrong type: let pydantic reject with 422


class ChatContext(BaseModel):
    """Lesson/circuit context. Lists and long strings are truncated, not rejected."""
    model_config = ConfigDict(extra="forbid")
    board: str = Field("Arduino Uno", max_length=60)
    components: list[str] = Field(default_factory=list)
    wires: list[str] = Field(default_factory=list)
    sketch: str = Field("", max_length=20000)
    compile_error: str = Field("none", max_length=1000)
    lesson_title: str = Field("", max_length=200)
    step_type: str = Field("", max_length=30)
    current_step: str = Field("", max_length=600)
    running: Optional[bool] = None
    mistakes: list[str] = Field(default_factory=list)
    previous_answers: list[str] = Field(default_factory=list)
    # Added with the context-aware tutor (task 11.12). All optional and clipped, never rejected.
    course: str = Field("", max_length=80)
    module: str = Field("", max_length=120)
    step_heading: str = Field("", max_length=160)
    step_objective: str = Field("", max_length=500)
    lang: str = Field("", max_length=10)
    request_kind: str = Field("", max_length=30)
    selected_code: str = Field("", max_length=1000)

    @field_validator("course", "module", "step_heading", "step_objective", "lang", "request_kind", "selected_code", mode="before")
    @classmethod
    def _clip_new(cls, v, info):
        limits = {"course": 80, "module": 120, "step_heading": 160, "step_objective": 500, "lang": 10, "request_kind": 30, "selected_code": 1000}
        return v[: limits[info.field_name]] if isinstance(v, str) else v

    @field_validator("components", "wires", "mistakes", "previous_answers", mode="before")
    @classmethod
    def _lists(cls, v):
        return _clip_list(v)

    @field_validator("sketch", "compile_error", mode="before")
    @classmethod
    def _clip_text(cls, v):
        return v[:20000] if isinstance(v, str) else v

    @field_validator("compile_error", mode="after")
    @classmethod
    def _clip_err(cls, v):
        return v[:1000]


class ChatRequest(_Strict):
    message: str = Field(min_length=1, max_length=2000)
    lang: Lang = "en-IN"
    context: ChatContext = Field(default_factory=ChatContext)


class TtsRequest(_Strict):
    text: str = Field(min_length=1, max_length=500)
    lang: Lang = "en-IN"


class TranslateRequest(_Strict):
    text: str = Field(min_length=1, max_length=1500)
    target_lang: Lang = "hi-IN"


class ScoreQuizRequest(_Strict):
    question: str = Field("", max_length=1500)
    answer: str = Field("", max_length=500)
    expected_keywords: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("expected_keywords", mode="after")
    @classmethod
    def _kw_len(cls, v):
        if any(len(k) > 40 for k in v):
            raise ValueError("keyword too long")
        return v


# ── Health ─────────────────────────────────────────────────────────────────
@router.get("/health")
async def health():
    """Availability without any paid call. `reason` is present only when ai_available is false."""
    if not KEY:
        available, reason = False, "not_configured"
    elif _credits_exhausted():
        available, reason = False, "insufficient_credits"
    else:
        available, reason = True, None
    out: dict = {"ustaad": "ok", "ai_available": available,
                 "products": ["sarvam-105b-conversations", "bulbul:v4-flash", "saaras:v4", "mayura:v1", "sarvam-prism", "embeddinggemma-2"]}
    if reason:
        out["reason"] = reason
    return out


# ── Chat (sarvam-105b-conversations) ──────────────────────────────────────
_TEACHING_RULES = (
    "Teaching rules: teach the concept first, then point at where to look. "
    "When something is wrong, explain WHY it happens, not only what to change. "
    "Do not give the complete solution or the full finished code unless the learner explicitly chose to see the "
    "solution. Give one small idea at a time. "
    "You cannot change the learner's code, wires or simulator, and you must never say or imply that you did. "
    "Describe wiring in words only (part and pin names), never as an instruction that something was connected. "
    "Reply in the learner's language. Keep code, function names, variable names, pin names (5V, GND, A0, 13) and "
    "part names exactly as written, untranslated, and put code in code blocks. "
    "Be warm and concise: a short structured reply (a sentence or two, then at most 3 short bullet points), "
    "under 120 words. "
    "Only when the learner asks you to fix or rewrite their sketch, you may add ONE fenced block that starts with "
    "```suggestion and contains the complete replacement sketch; the learner decides whether to apply it. "
    "Never include a suggestion block for wiring."
)


def _chat_system_prompt(ctx: "ChatContext", lang: str) -> str:
    parts = [
        "You are Ustaad, a friendly electronics and Arduino teacher for complete beginners.",
        _TEACHING_RULES,
    ]
    if ctx.course or ctx.module:
        parts.append(f"Course: {ctx.course}. {ctx.module}.")
    parts.append(f"Topic: {ctx.lesson_title}. Step type: {ctx.step_type}.")
    if ctx.step_heading or ctx.step_objective:
        parts.append(f"Current step: {ctx.step_heading}. What the learner is doing: {ctx.step_objective}.")
    elif ctx.current_step:
        parts.append(f"Current step: {ctx.current_step[:600]}.")
    parts.append(f"Board on canvas: {ctx.board}.")
    parts.append(f"Components: {', '.join(ctx.components[:20]) or 'none'}.")
    parts.append(f"Wires: {', '.join(ctx.wires[:24]) or 'none'}.")
    parts.append(f"Sketch (truncated): {ctx.sketch[:1500] or 'empty'}.")
    parts.append(f"Compile error: {ctx.compile_error}.")
    if ctx.running is not None:
        parts.append(f"Simulation running: {ctx.running}.")
    if ctx.mistakes:
        parts.append(f"Circuit problems found by the checker: {'; '.join(ctx.mistakes[:8])}.")
    if ctx.previous_answers:
        parts.append(f"Learner's earlier answers in this topic: {'; '.join(ctx.previous_answers[:5])}.")
    if ctx.selected_code:
        parts.append(f"Code the learner selected and is asking about: {ctx.selected_code[:1000]}")
    if ctx.request_kind:
        parts.append(f"The learner's request type: {ctx.request_kind}.")
    parts.append(f"Always reply in the learner's language ({lang}).")
    return " ".join(parts)


@ai.post("/chat")
async def chat(req: ChatRequest):
    if not KEY:
        return _not_configured({"reply": "The AI tutor is not available right now."})
    ctx = req.context
    system = _chat_system_prompt(ctx, req.lang)
    fail = {"reply": "AI unavailable. Try again."}
    try:
        async with _client() as c:
            r = await c.post(f"{SARVAM}/v2/chat/completions", headers=hdr(),
                json={"model": "sarvam-105b-conversations",
                      "messages": [{"role": "system", "content": system},
                                   {"role": "user", "content": req.message}]})
        r.raise_for_status()
        _note_upstream_ok()
        return {"reply": r.json()["choices"][0]["message"]["content"]}
    except Exception as e:
        return _map_exception(e, fail)


# ── STT (saaras:v4) ────────────────────────────────────────────────────────
@ai.post("/stt")
async def stt(audio: UploadFile = File(...), lang: Lang = Form("en-IN")):
    base_type = (audio.content_type or "").split(";")[0].strip().lower()
    if base_type not in ALLOWED_AUDIO_TYPES:
        return _err(415, "unsupported_media_type", "unsupported_audio", False, {"transcript": ""})
    data = await audio.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        return _err(413, "payload_too_large", "audio_too_large", False, {"transcript": ""})
    if not data:
        return _err(422, "invalid_request", "empty_audio", False, {"transcript": ""})
    if not KEY:
        return _not_configured({"transcript": ""})
    ext = ALLOWED_AUDIO_TYPES[base_type]
    safe = "".join(ch for ch in os.path.basename(audio.filename or "") if ch.isalnum() or ch in "._-")[:60]
    filename = safe if "." in safe else f"recording.{ext}"
    try:
        async with _client() as c:
            r = await c.post(f"{SARVAM}/speech-to-text", headers=hdr(),
                files={"file": (filename, data, base_type)},
                data={"model": "saaras:v4", "mode": "transcribe"})
        r.raise_for_status()
        _note_upstream_ok()
        return {"transcript": r.json().get("transcript", "")}
    except Exception as e:
        return _map_exception(e, {"transcript": ""})


# ── TTS (bulbul:v4-flash) ─────────────────────────────────────────────────
@ai.post("/tts")
async def tts(req: TtsRequest):
    if not KEY:
        return _not_configured()
    spk = SPEAKERS.get(req.lang, "simran_en_customer")
    try:
        async with _client() as c:
            r = await c.post(f"{SARVAM}/text-to-speech", headers=hdr(),
                json={"inputs": [req.text], "language_code": req.lang,
                      "model": "bulbul:v4-flash", "speaker": spk})
        r.raise_for_status()
        _note_upstream_ok()
        return Response(content=base64.b64decode(r.json()["audios"][0]), media_type="audio/wav")
    except Exception as e:
        return _map_exception(e)


# ── Translate (mayura:v1) ─────────────────────────────────────────────────
@ai.post("/translate")
async def translate(req: TranslateRequest):
    """Translate lesson content to Tamil or Hindi using Mayura."""
    fail = {"translated": req.text}
    if not KEY:
        return _not_configured(fail)
    try:
        async with _client() as c:
            r = await c.post(f"{SARVAM}/translate", headers=hdr(),
                json={"input": req.text, "source_language_code": "en-IN",
                      "target_language_code": req.target_lang, "model": "mayura:v1", "mode": "formal"})
        r.raise_for_status()
        _note_upstream_ok()
        return {"translated": r.json().get("translated_text", req.text)}
    except Exception as e:
        return _map_exception(e, fail)


# ── Quiz scoring (Sarvam Prism, Decisions API) ────────────────────────────
# Docs: https://docs.sarvam.ai/api-reference/decisions/systemone
def _keyword_score(answer: str, expected: list) -> dict:
    a = answer.lower()
    matched = sum(1 for kw in expected if str(kw).lower() in a)
    return {"correct": matched > 0, "score": float(matched) / max(len(expected), 1), "fallback": True}


@ai.post("/score-quiz")
async def score_quiz(req: ScoreQuizRequest):
    """Ask Sarvam Prism whether the learner's quiz answer is correct (yes/no probability)."""
    if not req.answer.strip():
        return {"correct": False, "score": 0.0}
    if not KEY:
        return _keyword_score(req.answer, req.expected_keywords)
    state = {
        "quiz_question": req.question,
        "learner_answer": req.answer,
        "key_concepts_of_a_correct_answer": req.expected_keywords,
    }
    try:
        async with _client() as c:
            r = await c.post(f"{SARVAM}/v2/systemone", headers=hdr(), json={
                "model": "sarvam-prism",
                "state": state,
                "questions": {
                    "correct": {
                        "type": "noul",
                        "instructions": "Is the learner's answer a correct answer to the beginner electronics quiz question? "
                                        "Accept answers in English, Hindi or Tamil, informal wording and small spelling mistakes.",
                    }
                },
            })
        r.raise_for_status()
        p = float(r.json()["answers"]["correct"]["noul"])
        return {"correct": p >= 0.5, "score": p, "model": "sarvam-prism"}
    except Exception as e:
        logger.warning("Prism error, using keyword fallback: %s", type(e).__name__)
        return _keyword_score(req.answer, req.expected_keywords)


# Cache one public curriculum only. Queries and learner data never enter the cache.
_search_index = None


class SearchDocument(_Strict):
    id: str = Field(min_length=1, max_length=30, pattern=r"^l[0-9]+$")
    text: str = Field(min_length=1, max_length=700)


class TopicSearchRequest(_Strict):
    query: str = Field(min_length=2, max_length=200)
    documents: list[SearchDocument] = Field(min_length=1, max_length=50)


@ai.post("/topic-search")
async def topic_search(req: TopicSearchRequest):
    """Rank the supplied course topics using Token Factory embeddings."""
    if not KEY:
        return _not_configured()
    global _search_index
    try:
        inputs = ["task: search result | query: " + req.query] + [
            "title: " + d.id + " | text: " + d.text for d in req.documents
        ]
        catalog = tuple(inputs[1:])
        cached = _search_index
        reuse = cached is not None and cached[0] == catalog and _clock() < cached[1]
        if reuse:
            inputs = inputs[:1]
        async with _client() as c:
            r = await c.post(f"{SARVAM}/v2/embeddings", headers=hdr(),
                             json={"model": "embeddinggemma-2", "input": inputs})
        r.raise_for_status()
        rows = sorted(r.json()["data"], key=lambda x: x["index"])
        if len(rows) != len(inputs) or [x["index"] for x in rows] != list(range(len(inputs))):
            raise ValueError("Invalid embedding indices")
        vectors = [x["embedding"] for x in rows]
        if reuse:
            vectors.extend(cached[2])
        query = vectors[0]
        if not query or any(len(v) != len(query) for v in vectors):
            raise ValueError("Invalid embedding dimensions")
        scores = [sum(a * b for a, b in zip(query, v)) for v in vectors[1:]]
        ranked = sorted(zip(req.documents, scores), key=lambda pair: pair[1], reverse=True)
        if not reuse and len(catalog) == 50:
            _search_index = (catalog, _clock() + 3600, vectors[1:])
        _note_upstream_ok()
        return {"ids": [d.id for d, _ in ranked[:8]], "model": "embeddinggemma-2"}
    except Exception as e:
        return _map_exception(e)


# Must stay last: include_router copies the routes registered so far.
router.include_router(ai)
