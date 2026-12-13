import os
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from app import create_app

app = create_app(os.getenv("ENCORE_DB", "encore.db"))
if Path("dist/index.html").is_file():
    app.mount("/", StaticFiles(directory="dist", html=True))
