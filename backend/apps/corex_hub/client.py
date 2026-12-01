"""Rumbo → Hub (POST /api/v1/...): estados y métricas. Sin HUB_URL o HUB_INGEST_TOKEN no hace nada."""
import logging
from urllib.parse import urlparse

import requests
from django.conf import settings

log = logging.getLogger("apps.corex_hub")


def enabled():
    return bool(settings.HUB_URL and settings.HUB_INGEST_TOKEN)


def _request(method, path, payload=None):
    if not enabled():
        return None
    try:
        r = requests.request(
            method,
            f"{settings.HUB_URL}/api/v1/{path}",
            json=payload,
            headers={"Authorization": f"Bearer {settings.HUB_INGEST_TOKEN}"},
            timeout=15,
        )
    except requests.RequestException as exc:
        log.warning("Hub %s: %s", path, exc)
        return None
    if r.status_code >= 400:
        log.warning("Hub %s → %s %s", path, r.status_code, r.text[:300])
        return None
    try:
        return r.json()
    except ValueError:
        return {}


def dominio():
    return urlparse(settings.PUBLIC_URL).netloc or settings.PUBLIC_URL


def tenant_payload(user):
    return {
        "id": user.hub_ref,
        "schema_name": user.hub_ref,
        "nombre": f"{user.display_name} · {user.email}"[:150],
        "email": user.email,
        "dominio": dominio(),
        "estado": user.estado,
        "plan": user.plan.nombre if user.plan else None,
        "creado": user.date_joined.isoformat(),
    }


def ping():
    return _request("GET", "ping/")


def send_estado(user, alta=False):
    """Avisa el estado de la cuenta. Con alta=True el Hub la registra si todavía no la conocía."""
    payload = {"tenant": user.hub_ref, "estado": user.estado, "dominio": dominio(), "id": user.hub_ref, "motivo": user.motivo_estado}
    if alta:
        payload.update(alta=True, nombre=f"{user.display_name} · {user.email}"[:150])
    return _request("POST", "tenants/estado/", payload)


def send_metricas(items):
    """items = [{"tenant", "fecha", "metricas"}] (hasta 500 por llamada). Devuelve la respuesta del Hub o None."""
    return _request("POST", "metricas/", {"items": items})
