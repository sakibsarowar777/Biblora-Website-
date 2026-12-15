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
