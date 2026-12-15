from datetime import datetime, timezone
from pathlib import Path
import json
import sqlite3
import secrets
import re

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "tilevista.db"

app = FastAPI(title="TileVista API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Restrict this to your deployed frontend domain in production.
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS contact_inquiries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                inquiry_id TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                phone TEXT NOT NULL,
                message TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sample_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                request_id TEXT NOT NULL UNIQUE,
                customer_name TEXT NOT NULL,
                shipping_address TEXT NOT NULL,
                project_id TEXT,
                samples_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )


class ContactInquiry(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=30)
    message: str = Field(min_length=5, max_length=3000)


class SampleItem(BaseModel):
    id: int
    title: str = Field(min_length=1, max_length=200)
    quantity: int = Field(ge=1, le=20)


class SampleRequest(BaseModel):
    customer_name: str = Field(min_length=2, max_length=160)
    shipping_address: str = Field(min_length=5, max_length=500)
    project_id: str | None = Field(default=None, max_length=100)
    samples: list[SampleItem] = Field(min_length=1, max_length=20)


@app.on_event("startup")
def startup():
    init_db()


app.mount("/assets", StaticFiles(directory=BASE_DIR.parent / "assets"), name="assets")


@app.get("/", include_in_schema=False)
def frontend():
    return FileResponse(BASE_DIR.parent / "index.html")


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "TileVista API"}


@app.post("/api/contact-inquiries")
def create_contact_inquiry(payload: ContactInquiry):
    inquiry_id = "INQ-" + secrets.token_hex(4).upper()
    created_at = datetime.now(timezone.utc).isoformat()

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO contact_inquiries
            (inquiry_id, name, email, phone, message, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (inquiry_id, payload.name, str(payload.email), payload.phone, payload.message, created_at),
        )
        conn.commit()

    return {"success": True, "inquiry_id": inquiry_id, "created_at": created_at}


@app.post("/api/sample-requests")
def create_sample_request(payload: SampleRequest):
    request_id = "TV-" + secrets.token_hex(4).upper()
    created_at = datetime.now(timezone.utc).isoformat()
    samples = [item.model_dump() for item in payload.samples]

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO sample_requests
            (request_id, customer_name, shipping_address, project_id, samples_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                request_id,
                payload.customer_name,
                payload.shipping_address,
                payload.project_id,
                json.dumps(samples),
                created_at,
            ),
        )
        conn.commit()

    return {
        "success": True,
        "request_id": request_id,
        "created_at": created_at,
        "samples": samples,
    }
