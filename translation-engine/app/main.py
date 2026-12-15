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
