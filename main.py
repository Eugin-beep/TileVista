from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Generator
import json
import secrets
import sqlite3

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, EmailStr, Field


BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "tilevista.db"


def init_db():
    """Create the database tables if they do not already exist."""
    conn = sqlite3.connect(DB_PATH)

    try:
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
        conn.commit()
    finally:
        conn.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown lifecycle."""
    init_db()
    yield


app = FastAPI(
    title="TileVista API",
    version="1.0.0",
    lifespan=lifespan,
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db() -> Generator[sqlite3.Connection, None, None]:
    """Provide a database connection and close it after the request."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row

    try:
        yield conn
    finally:
        conn.close()


# -----------------------------
# Pydantic Models
# -----------------------------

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


# -----------------------------
# Routes
# -----------------------------

app.mount("/assets", StaticFiles(directory=BASE_DIR / "assets"), name="assets")


@app.get("/", include_in_schema=False)
def frontend():
    """Serve the TileVista frontend."""
    return FileResponse(BASE_DIR / "index.html")


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "TileVista API",
    }


@app.post("/api/contact-inquiries")
def create_contact_inquiry(
    payload: ContactInquiry,
    conn: sqlite3.Connection = Depends(get_db),
):
    inquiry_id = "INQ-" + secrets.token_hex(4).upper()
    created_at = datetime.now(timezone.utc).isoformat()

    conn.execute(
        """
        INSERT INTO contact_inquiries
        (inquiry_id, name, email, phone, message, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            inquiry_id,
            payload.name,
            str(payload.email),
            payload.phone,
            payload.message,
            created_at,
        ),
    )

    conn.commit()

    return {
        "success": True,
        "inquiry_id": inquiry_id,
        "created_at": created_at,
    }


@app.post("/api/sample-requests")
def create_sample_request(
    payload: SampleRequest,
    conn: sqlite3.Connection = Depends(get_db),
):
    request_id = "TV-" + secrets.token_hex(4).upper()
    created_at = datetime.now(timezone.utc).isoformat()

    samples = [
        item.model_dump()
        for item in payload.samples
    ]

    conn.execute(
        """
        INSERT INTO sample_requests
        (request_id, customer_name, shipping_address,
         project_id, samples_json, created_at)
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