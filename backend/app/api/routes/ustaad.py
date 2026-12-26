"""
ustaad.py - Ustaad AI routes inside Velxio
Sarvam products used:
  - sarvam-105b-conversations  : LLM for teaching, explanations, quiz evaluation
  - bulbul:v4-flash            : TTS (Bulbul) - speaks lessons in Tamil/Hindi/English
  - saaras:v4                  : STT (Saaras) - transcribes student voice input
  - mayura:v1                  : Translation (Mayura) - translates lesson content
  - sarvam-prism               : Decisions (Prism) - scores quiz answers pass/fail
"""
import os, base64, logging
import httpx
from fastapi import APIRouter, Request, UploadFile, File, Form
from fastapi.responses import JSONResponse, Response

logger = logging.getLogger(__name__)
router = APIRouter()

SARVAM   = "https://api.sarvam.ai"
KEY      = os.getenv("SARVAM_API_KEY", "")
SPEAKERS = {"ta-IN":"meera_ta_conversational","hi-IN":"ishita_hi_conversational","en-IN":"simran_en_customer"}

def hdr(): return {"api-subscription-key": KEY}

# ── Health ─────────────────────────────────────────────────────────────────
@router.get("/health")
async def health():
    return {"ustaad":"ok","sarvam_key_set":bool(KEY),
            "products":["sarvam-105b-conversations","bulbul:v4-flash","saaras:v4","mayura:v1","sarvam-prism"]}

# ── Chat (sarvam-105b-conversations) ──────────────────────────────────────
@router.post("/chat")
async def chat(request: Request):
    if not KEY:
        return JSONResponse({"reply":"SARVAM_API_KEY not set on backend.","error":True})
    body = await request.json()
    message  = body.get("message","")
    lang     = body.get("lang","en-IN")
    ctx      = body.get("context",{})
    step_type = ctx.get("step_type","")

    system = (
        f"You are Ustaad, a friendly electronics and Arduino teacher for complete beginners. "
        f"Board on canvas: {ctx.get('board','Arduino Uno')}. "
        f"Components: {', '.join(ctx.get('components',[])[:10]) or 'none'}. "
        f"Wires: {', '.join(ctx.get('wires',[])[:10]) or 'none'}. "
        f"Sketch (truncated): {(ctx.get('sketch','') or '')[:300] or 'empty'}. "
        f"Compile error: {ctx.get('compile_error','none')}. "
        f"Lesson: {ctx.get('lesson_title','')}. Step type: {step_type}. "
        f"Always reply in the learner's language ({lang}). "
        f"Be warm, encouraging, and very clear. Keep replies under 5 sentences."
    )
    try:
        async with httpx.AsyncClient(timeout=30) as c:
            r = await c.post(f"{SARVAM}/v2/chat/completions", headers=hdr(),
                json={"model":"sarvam-105b-conversations",
                      "messages":[{"role":"system","content":system},{"role":"user","content":message}]})
        r.raise_for_status()
        return {"reply": r.json()["choices"][0]["message"]["content"]}
    except Exception as e:
        logger.warning("LLM error: %s", e)
        return JSONResponse({"reply":"AI unavailable. Try again.","error":True})

# ── STT (saaras:v4) ────────────────────────────────────────────────────────
@router.post("/stt")
async def stt(audio: UploadFile = File(...), lang: str = Form("en-IN")):
    if not KEY: return JSONResponse({"transcript":"","error":True})
    data = await audio.read()
    try:
        async with httpx.AsyncClient(timeout=30) as c:
            r = await c.post(f"{SARVAM}/speech-to-text", headers=hdr(),
                files={"file":(audio.filename or "a.wav",data,"audio/wav")},
                data={"model":"saaras:v4","mode":"transcribe"})
        r.raise_for_status()
        return {"transcript": r.json().get("transcript","")}
    except Exception as e:
        return JSONResponse({"transcript":"","error":True,"detail":str(e)})

# ── TTS (bulbul:v4-flash) ─────────────────────────────────────────────────
@router.post("/tts")
async def tts(request: Request):
    if not KEY: return JSONResponse({"error":"no key"},status_code=503)
    body = await request.json()
    text = body.get("text","")[:500]
    lang = body.get("lang","en-IN")
    spk  = SPEAKERS.get(lang,"simran_en_customer")
    try:
        async with httpx.AsyncClient(timeout=30) as c:
            r = await c.post(f"{SARVAM}/text-to-speech", headers=hdr(),
                json={"inputs":[text],"language_code":lang,"model":"bulbul:v4-flash","speaker":spk})
        r.raise_for_status()
        return Response(content=base64.b64decode(r.json()["audios"][0]), media_type="audio/wav")
    except Exception as e:
        return JSONResponse({"error":str(e)},status_code=503)

# ── Translate (mayura:v1) ─────────────────────────────────────────────────
@router.post("/translate")
async def translate(request: Request):
    """Translate lesson content to Tamil or Hindi using Mayura."""
    if not KEY: return JSONResponse({"translated":"","error":True})
    body = await request.json()
    text        = body.get("text","")[:1000]
    target_lang = body.get("target_lang","hi-IN")
    try:
        async with httpx.AsyncClient(timeout=30) as c:
            r = await c.post(f"{SARVAM}/translate", headers=hdr(),
                json={"input":text,"source_language_code":"en-IN",
                      "target_language_code":target_lang,"model":"mayura:v1","mode":"formal"})
        r.raise_for_status()
        return {"translated": r.json().get("translated_text",text)}
    except Exception as e:
        return JSONResponse({"translated":text,"error":str(e)})

# ── Quiz scoring (Sarvam Prism, Decisions API) ────────────────────────────
# Docs: https://docs.sarvam.ai/api-reference/decisions/systemone
def _keyword_score(answer: str, expected: list) -> dict:
    a = answer.lower()
    matched = sum(1 for kw in expected if str(kw).lower() in a)
    return {"correct": matched > 0, "score": float(matched) / max(len(expected), 1), "fallback": True}

@router.post("/score-quiz")
async def score_quiz(request: Request):
    """Ask Sarvam Prism whether the learner's quiz answer is correct (yes/no probability)."""
    body = await request.json()
    question = str(body.get("question", ""))[:1500]
    answer   = str(body.get("answer", ""))[:500]
    expected = body.get("expected_keywords", []) or []
    if not answer.strip():
        return {"correct": False, "score": 0.0}
    if not KEY:
        return _keyword_score(answer, expected)
    state = {
        "quiz_question": question,
        "learner_answer": answer,
        "key_concepts_of_a_correct_answer": expected,
    }
    try:
        async with httpx.AsyncClient(timeout=30) as c:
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
        logger.warning("Prism error, using keyword fallback: %s", e)
        return _keyword_score(answer, expected)
