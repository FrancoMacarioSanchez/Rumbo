"""Sirve la PWA compilada (frontend → backend/pwa_dist) bajo /app/ con fallback a index.html."""
import mimetypes
from pathlib import Path

from django.conf import settings
from django.http import FileResponse, Http404, HttpResponse
from django.views.decorators.csrf import ensure_csrf_cookie

mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("text/javascript", ".js")

NOT_BUILT = """<!doctype html><meta charset=utf-8><title>PWA sin compilar</title>
<body style="font-family:system-ui;padding:40px;max-width:640px">
<h1>Falta compilar la PWA</h1>
<p>Corré <code>cd frontend &amp;&amp; npm install &amp;&amp; npm run build</code>,
o usá <code>npm run dev</code> y entrá a <a href="http://localhost:5173/app/">localhost:5173/app/</a>.</p>"""


@ensure_csrf_cookie
def pwa_view(request, path=""):
    root = Path(settings.PWA_DIST).resolve()
    if path:
        candidate = (root / path).resolve()
        if root in candidate.parents and candidate.is_file():
            resp = FileResponse(open(candidate, "rb"), content_type=mimetypes.guess_type(str(candidate))[0])
            if "/assets/" in f"/{path}":
                resp["Cache-Control"] = "public, max-age=31536000, immutable"
            elif candidate.name == "sw.js":
                resp["Cache-Control"] = "no-cache"
                resp["Service-Worker-Allowed"] = "/app/"
            return resp
        if "." in path.rsplit("/", 1)[-1]:
            raise Http404()
    index = root / "index.html"
    if not index.is_file():
        return HttpResponse(NOT_BUILT)
    resp = FileResponse(open(index, "rb"), content_type="text/html; charset=utf-8")
    resp["Cache-Control"] = "no-cache"
    return resp
