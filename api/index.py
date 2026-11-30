"""Vercel Python function. Static frontend files are served by the CDN."""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))

import app  # noqa: E402
from stateless import StatelessHandler  # noqa: E402

app.SHOPS.update(app.load_shops(None))
app.REZOLVE = app.RezolveClient.from_env()
app.CORS_ORIGINS = {o.strip().rstrip("/") for o in os.environ.get("SHELFSENSE_CORS_ORIGINS", "").split(",") if o.strip()}


class handler(StatelessHandler):
    pass
