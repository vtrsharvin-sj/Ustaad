"""
ustaad.py — Ustaad AI teacher routes inside Velxio's backend.

Mounts at /api/ustaad. Proxies Sarvam AI calls so the API key
stays server-side. All routes are stateless.

Set SARVAM_API_KEY in backend/.env to enable voice + AI features.
"""
import os
import base64
import logging
from typing import Optional

import httpx
from fastapi import APIRouter, Request, UploadFile, File, Form
from fastapi.responses import JSONResponse, Response

logger = logging.getLogger(__name__)
router = APIRouter()

SARVAM_BASE = "https://api.sarvam.ai"
SARVAM_KEY  = os.getenv("SARVAM_API_KEY", "")

SPEAKER_MAP = {
    "ta-IN": "meera_ta_conversational",
    "hi-IN": "ishita_hi_conversational",
    "en-IN": "simran_en_customer",
}

def _hdr() -> dict:
    return {"api-subscription-key": SARVAM_KEY}


# ── Health ────────────────────────────────────────────────────────────────

@router.get("/health")
async def ustaad_health():
    return {"ustaad": "ok", "sarvam_key_set": bool(SARVAM_KEY)}


# ── Chat (quiz eval, doubt answers, error explanation) ───────────────────

@router.post("/chat")
async def ustaad_chat(request: Request):
    """
    Send a message to Sarvam LLM with circuit + sketch context.

    Body: {
      message: str,
      lang: str,                     // e.g. "en-IN"
      context?: {
        board?: str,                  // e.g. "Arduino Uno"
        components?: list[str],       // e.g. ["LED", "Resistor 220Ω"]
        wires?: list[str],            // human-readable wire list
        sketch?: str,                 // current sketch code (truncated)
        compile_error?: str           // raw compile error if any
      }
    }
    """
    if not SARVAM_KEY:
        return JSONResponse({"reply": "AI unavailable — SARVAM_API_KEY not set on the server.", "error": True})

    body = await request.json()
    message: str = body.get("message", "")
    lang: str    = body.get("lang", "en-IN")
    ctx: dict    = body.get("context", {})

    board      = ctx.get("board", "Arduino Uno")
    components = ctx.get("components", [])
    wires      = ctx.get("wires", [])
    sketch     = (ctx.get("sketch", "") or "")[:600]
    comp_err   = ctx.get("compile_error", "")

    # Build system prompt
    parts = [
        f"You are Ustaad, a friendly electronics and Arduino teacher for complete beginners.",
        f"The learner is using the Velxio circuit simulator with a {board}.",
    ]
    if components:
        parts.append(f"Circuit components on canvas: {', '.join(components[:20])}.")
    if wires:
        parts.append(f"Connections: {'; '.join(wires[:15])}.")
    if sketch:
        parts.append(f"Current sketch:\n```cpp\n{sketch}\n```")
    if comp_err:
        parts.append(f"Compile error: {comp_err}")
    parts += [
        f"Always reply in the learner's language (language code: {lang}).",
        "Keep answers short, clear, and encouraging. One idea per sentence.",
        "If you are unsure, say so and suggest they re-read the documentation.",
    ]

    payload = {
        "model": "sarvam-105b-conversations",
        "messages": [
            {"role": "system", "content": " ".join(parts)},
            {"role": "user",   "content": message},
        ],
    }

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                f"{SARVAM_BASE}/v2/chat/completions",
                headers=_hdr(),
                json=payload,
            )
        resp.raise_for_status()
        reply = resp.json()["choices"][0]["message"]["content"]
        return {"reply": reply}
    except Exception as exc:
        logger.warning("Sarvam LLM error: %s", exc)
        return JSONResponse({"reply": "AI is currently unavailable. Please try again.", "error": True})


# ── STT (speech → text) ───────────────────────────────────────────────────

@router.post("/stt")
async def ustaad_stt(audio: UploadFile = File(...), lang: str = Form("en-IN")):
    """Proxy audio to Sarvam saaras:v4. Returns {transcript}."""
    if not SARVAM_KEY:
        return JSONResponse({"transcript": "", "error": True, "detail": "SARVAM_API_KEY not set"})

    audio_bytes = await audio.read()
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                f"{SARVAM_BASE}/speech-to-text",
                headers=_hdr(),
                files={"file": (audio.filename or "audio.wav", audio_bytes, "audio/wav")},
                data={"model": "saaras:v4", "mode": "transcribe"},
            )
        resp.raise_for_status()
        return {"transcript": resp.json().get("transcript", "")}
    except Exception as exc:
        logger.warning("Sarvam STT error: %s", exc)
        return JSONResponse({"transcript": "", "error": True, "detail": str(exc)})


# ── TTS (text → speech) ───────────────────────────────────────────────────

@router.post("/tts")
async def ustaad_tts(request: Request):
    """Proxy text to Sarvam bulbul:v4-flash. Returns WAV audio bytes."""
    if not SARVAM_KEY:
        return JSONResponse({"error": "SARVAM_API_KEY not set"}, status_code=503)

    body = await request.json()
    text: str = body.get("text", "")[:500]
    lang: str = body.get("lang", "en-IN")
    speaker   = SPEAKER_MAP.get(lang, "simran_en_customer")

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                f"{SARVAM_BASE}/text-to-speech",
                headers=_hdr(),
                json={"inputs": [text], "language_code": lang,
                      "model": "bulbul:v4-flash", "speaker": speaker},
            )
        resp.raise_for_status()
        audio_b64 = resp.json().get("audios", [""])[0]
        return Response(content=base64.b64decode(audio_b64), media_type="audio/wav")
    except Exception as exc:
        logger.warning("Sarvam TTS error: %s", exc)
        return JSONResponse({"error": str(exc)}, status_code=503)
