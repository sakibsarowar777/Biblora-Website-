import asyncio
import base64
import json
import os
import secrets
import fitz
import httpx
from contextlib import asynccontextmanager
from typing import Any
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field

MODEL_BASE_URL = os.getenv("MODEL_BASE_URL", "http://model:8000/v1").rstrip("/")
MODEL_NAME = os.getenv("MODEL_NAME", "Biblora-Index-Translate-2B")
ENGINE_API_KEY = os.getenv("BIBLORA_ENGINE_API_KEY", "")
MAX_TEXT_CHARS = int(os.getenv("MAX_TEXT_CHARS", "24000"))
MAX_PDF_BYTES = int(os.getenv("MAX_PDF_BYTES", str(50 * 1024 * 1024)))
MODEL_GATE = asyncio.Semaphore(max(1, int(os.getenv("MODEL_CONCURRENCY", "1"))))

@asynccontextmanager
async def lifespan(_: FastAPI):
    if not ENGINE_API_KEY:
        raise RuntimeError("Set BIBLORA_ENGINE_API_KEY before starting the engine.")
    yield

app = FastAPI(title="Biblora Translation Engine", version="1.0.0", lifespan=lifespan)

class TranslationRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TEXT_CHARS)
    target_language: str = Field(min_length=2, max_length=80)
    source_language: str | None = Field(default=None, max_length=80)
    glossary: dict[str, str] | None = None
    instruction: str | None = Field(default=None, max_length=1000)

def require_engine_key(authorization: str | None = Header(default=None)) -> None:
    supplied = authorization.removeprefix("Bearer ").strip() if authorization else ""
    if not ENGINE_API_KEY or not supplied or not secrets.compare_digest(supplied, ENGINE_API_KEY):
        raise HTTPException(status_code=401, detail="Unauthorized.")

def clean_output(value: str) -> str:
    output = value.strip()
    if "</think>" in output:
        output = output.split("</think>", 1)[1].strip()
    return output.removeprefix("<think>").strip()

async def ask_model(messages: list[dict[str, Any]], max_tokens: int = 4096) -> str:
    payload = {
        "model": MODEL_NAME,
        "messages": messages,
        "temperature": 0,
        "max_tokens": max(256, min(max_tokens, 4096)),
        "stream": False,
    }
    try:
        async with MODEL_GATE:
            async with httpx.AsyncClient(timeout=httpx.Timeout(240.0, connect=10.0), trust_env=False) as client:
                response = await client.post(f"{MODEL_BASE_URL}/chat/completions", json=payload)
        response.raise_for_status()
        output = response.json()["choices"][0]["message"]["content"]
        if not isinstance(output, str) or not output.strip():
            raise ValueError("Empty model result")
        return clean_output(output)
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=503, detail="Local translation model is unavailable or returned an invalid result.") from exc

@app.get("/health")
async def health() -> dict[str, str]:
    try:
        async with httpx.AsyncClient(timeout=5.0, trust_env=False) as client:
            response = await client.get(f"{MODEL_BASE_URL}/models")
            response.raise_for_status()
        status = "ready"
    except httpx.HTTPError:
        status = "offline"
    return {"service": "biblora-translation-engine", "status": status, "model": MODEL_NAME, "mode": "self-hosted"}

@app.post("/v1/translate", dependencies=[Depends(require_engine_key)])
async def translate_text(body: TranslationRequest) -> dict[str, Any]:
    text = body.text.strip()
    source = body.source_language or "the detected source language"
    prompt = (
        f"Translate the following text from {source} into {body.target_language}. "
        "Preserve meaning, names, numbers, citations, equations, placeholders, paragraph breaks, lists and formatting. "
        "Do not summarize, add facts, or omit text. Return only the translation."
    )
    if body.glossary:
        pairs = [f"{key} -> {value}" for key, value in body.glossary.items() if key.strip() and value.strip()]
        if pairs:
            prompt += "\nUse these exact glossary mappings:\n" + "\n".join(pairs[:100])
    if body.instruction:
        prompt += "\nAdditional instruction: " + body.instruction.strip()
    output = await ask_model(
        [{"role": "user", "content": f"{prompt}\n\nSOURCE TEXT:\n{text}"}],
        min(4096, int(len(text) * 2.2) + 256),
    )
    return {"translated_text": output, "source_text": text, "model": MODEL_NAME, "engine": "biblora-local"}

def parse_result(output: str) -> dict[str, str]:
    cleaned = output.strip()
    fence = chr(96) * 3
    if cleaned.startswith(fence):
        cleaned = cleaned.split("\n", 1)[-1]
        if cleaned.endswith(fence):
            cleaned = cleaned[:-3].strip()
    start, end = cleaned.find("{"), cleaned.rfind("}")
    try:
        data = json.loads(cleaned[start:end + 1])
        source, translated = data["source_text"], data["translated_text"]
        if not isinstance(source, str) or not isinstance(translated, str) or not source.strip() or not translated.strip():
            raise ValueError("Incomplete extraction")
        return {"source_text": source.strip(), "translated_text": translated.strip()}
    except (json.JSONDecodeError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(status_code=502, detail="Visual scanner could not extract a complete page.") from exc

@app.post("/v1/translate-pdf-page", dependencies=[Depends(require_engine_key)])
async def translate_pdf_page(
    file: UploadFile = File(...),
    page_number: int = Form(..., ge=1),
    target_language: str = Form(..., min_length=2, max_length=80),
    source_language: str | None = Form(default=None, max_length=80),
) -> dict[str, Any]:
    if file.content_type not in {"application/pdf", "application/octet-stream"}:
        raise HTTPException(status_code=415, detail="Only PDF files are accepted.")
    pdf_bytes = await file.read(MAX_PDF_BYTES + 1)
    if not pdf_bytes or len(pdf_bytes) > MAX_PDF_BYTES:
        raise HTTPException(status_code=413, detail="PDF is empty or exceeds the 50 MB limit.")
    try:
        document = fitz.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:
        raise HTTPException(status_code=422, detail="The PDF could not be opened.") from exc
    try:
        if page_number > document.page_count:
            raise HTTPException(status_code=400, detail="Page is beyond the end of the PDF.")
        page = document.load_page(page_number - 1)
        scale = min(2.0, 4096 / max(page.rect.width, page.rect.height))
        pixmap = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
        image_data = base64.b64encode(pixmap.tobytes("png")).decode("ascii")
    finally:
        document.close()

    source = source_language or "the detected source language"
    prompt = (
        f"Read this scanned PDF page. Extract all visible text from {source} and translate it into {target_language}. "
        "Preserve reading order, headings, paragraphs, table rows, numbers, names, citations and equations. "
        "Do not summarize or omit visible text. Return only valid JSON with exactly two string fields: "
        '{"source_text":"complete extracted original text","translated_text":"complete translation"}. '
        "Do not add Markdown fences or commentary."
    )
    output = await ask_model([{
        "role": "user",
        "content": [
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{image_data}"}},
        ],
    }], 4096)
    return {**parse_result(output), "page_number": page_number, "model": MODEL_NAME, "engine": "biblora-local-vision"}
