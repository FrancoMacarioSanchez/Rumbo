"""
Planes de Rumbo publicados en el Hub de CoreX (Hub → Planes). La landing los muestra:
  - el plan gratis lleva a /app/login (se crea la cuenta con Google, sin pasar por el Hub);
  - los planes pagos llevan al registro + pago (débito automático) del Hub. Cuando Mercado Pago confirma,
    el Hub llama a POST /corex/v1/tenants/ y la cuenta (por email) pasa al plan pagado.

    GET {HUB_URL}/api/v1/planes/{COREX_SERVICE}/   (público, sin token)
"""
import logging
from decimal import Decimal

import requests
from django.conf import settings
from django.core.cache import cache

log = logging.getLogger(__name__)
CLAVE = "rumbo:planes-hub"


def _precio(valor):
    d = Decimal(str(valor or 0))
    return "$ " + f"{d:,.0f}".replace(",", ".")


def planes_hub():
    if not settings.HUB_URL:
        return None
    datos = cache.get(CLAVE)
    if datos is None:
        url = f"{settings.HUB_URL}/api/v1/planes/{settings.COREX_SERVICE}/"
        try:
            r = requests.get(url, timeout=4)
            r.raise_for_status()
            datos = r.json().get("planes", [])
            cache.set(CLAVE, datos, 300)
        except (requests.RequestException, ValueError) as e:
            log.warning("No se pudieron traer los planes del Hub (%s): %s", url, e)
            cache.set(CLAVE, [], 60)
            datos = []
    if not datos:
        return None
    from apps.accounts.models import Plan

    locales = {p.nombre.lower(): p for p in Plan.objects.all()}
    planes = []
    for p in datos:
        mensual, anual = Decimal(str(p.get("precio_mensual") or 0)), Decimal(str(p.get("precio_anual") or 0))
        local = locales.get((p.get("nombre") or "").lower())
        ahorro = round((mensual * 12 - anual) * 100 / (mensual * 12)) if mensual > 0 and 0 < anual < mensual * 12 else None
        planes.append({
            "nombre": p.get("nombre", ""), "gratis": bool(p.get("gratis")), "lineas": p.get("lineas") or [],
            "descripcion": local.descripcion if local else "",
            "con_anuncios": bool(local and local.con_anuncios),
            "precio": _precio(mensual), "precio_anual": _precio(anual) if anual > 0 else "", "ahorro": ahorro,
            "url": "/app/login" if p.get("gratis") else p.get("url_mensual") or "",
            "url_anual": p.get("url_anual") or "",
        })
    return planes
