"""Point d'entrée Vercel : Vercel sert toute application ASGI nommée `app` dans api/*.py."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.main import app  # noqa: E402,F401
