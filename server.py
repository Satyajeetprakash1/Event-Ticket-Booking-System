import os
from pathlib import Path
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app import create_app

app = create_app(os.getenv("ENCORE_DB", "encore.db"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("ENCORE_FRONTEND", "https://event-ticket-booking-system-five-omega.vercel.app").rstrip("/")],
    allow_methods=["GET","POST","PUT","DELETE"],
    allow_headers=["Content-Type","Authorization","Idempotency-Key"],
)

@app.get("/api/health")
def health():
    return {"status":"ok"}


if Path("dist/index.html").is_file():
    app.mount("/", StaticFiles(directory="dist", html=True))
