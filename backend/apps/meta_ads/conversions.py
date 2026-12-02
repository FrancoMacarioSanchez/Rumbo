"""Medición de campañas de Meta (Facebook / Instagram): Pixel en el navegador + Conversions API desde el servidor.

Cada conversión se manda dos veces con el MISMO event_id: una desde acá (Conversions API, no la frenan los
bloqueadores) y otra desde el Pixel del navegador. Meta las deduplica y se queda con una.

Solo se mide a quien aceptó las cookies de publicidad (cookie `rumbo_cookies=todas`). Sin consentimiento, sin
META_PIXEL_ID o con DEBUG=1 no sale nada hacia Meta. El email y el id de cuenta viajan hasheados (SHA-256).
"""
import hashlib
import logging
import threading
import time
import uuid

import requests
from django.conf import settings

log = logging.getLogger("apps.meta_ads")

CONSENT_COOKIE = "rumbo_cookies"
SESSION_KEY = "meta_pendientes"
# Eventos estándar de Meta; el resto se manda como evento personalizado (trackCustom)
STANDARD = {"CompleteRegistration", "Lead", "Purchase", "Subscribe", "StartTrial", "ViewContent", "Contact"}


def _sha256(value):
    value = (value or "").strip().lower()
    return hashlib.sha256(value.encode()).hexdigest() if value else None


def hashed_external_id(user):
    return _sha256(f"rumbo-{user.pk}") if user and user.pk else None


def enabled():
    return bool(settings.META_PIXEL_ID) and not settings.DEBUG


def has_consent(request):
    return request is not None and request.COOKIES.get(CONSENT_COOKIE) == "todas"


def _client_ip(request):
    fwd = request.META.get("HTTP_X_FORWARDED_FOR", "")
    return (fwd.split(",")[0].strip() if fwd else "") or request.META.get("HTTP_X_REAL_IP") or request.META.get("REMOTE_ADDR")


def _excluded(user):
    # Cuentas internas (robot de AdSense, viajes de ejemplo) no cuentan como conversiones
    return (getattr(user, "email", "") or "").lower().endswith("@rumbo.local")


def track(request, event_name, custom_data=None, user=None, source_path="/app/"):
    """Registra una conversión: la manda por Conversions API y la deja pendiente para el Pixel del navegador."""
    user = user or getattr(request, "user", None)
    if not enabled() or not has_consent(request) or (user and _excluded(user)):
        return None
    event_id = uuid.uuid4().hex
    custom_data = custom_data or {}

    pending = request.session.get(SESSION_KEY, [])[-9:]
    pending.append({"name": event_name, "id": event_id, "data": custom_data, "standard": event_name in STANDARD})
    request.session[SESSION_KEY] = pending

    if settings.META_CAPI_TOKEN:
        user_data = {
            "client_ip_address": _client_ip(request),
            "client_user_agent": request.META.get("HTTP_USER_AGENT", "")[:500],
        }
        if user and user.is_authenticated:
            user_data["em"] = [_sha256(user.email)]
            user_data["external_id"] = [hashed_external_id(user)]
            if user.first_name:
                user_data["fn"] = [_sha256(user.first_name)]
            if user.last_name:
                user_data["ln"] = [_sha256(user.last_name)]
        for cookie, key in (("_fbp", "fbp"), ("_fbc", "fbc")):
            if request.COOKIES.get(cookie):
                user_data[key] = request.COOKIES[cookie]
        event = {
            "event_name": event_name,
            "event_time": int(time.time()),
            "event_id": event_id,
            "action_source": "website",
            "event_source_url": settings.PUBLIC_URL + source_path,
            "user_data": {k: v for k, v in user_data.items() if v},
            "custom_data": custom_data,
        }
        threading.Thread(target=_send, args=(event,), daemon=True).start()
    return event_id


def _send(event):
    url = f"https://graph.facebook.com/{settings.META_GRAPH_VERSION}/{settings.META_PIXEL_ID}/events"
    payload = {"data": [event], "access_token": settings.META_CAPI_TOKEN}
    if settings.META_TEST_EVENT_CODE:
        payload["test_event_code"] = settings.META_TEST_EVENT_CODE
    try:
        r = requests.post(url, json=payload, timeout=8)
        if r.status_code >= 400:
            log.warning("Conversions API %s: %s", r.status_code, r.text[:300])
    except requests.RequestException as e:
        log.warning("Conversions API sin respuesta: %s", e)


def pop_pending(request):
    return request.session.pop(SESSION_KEY, [])
