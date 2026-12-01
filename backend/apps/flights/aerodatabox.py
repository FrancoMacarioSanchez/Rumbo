"""Cliente mínimo de AeroDataBox (vía RapidAPI).

Endpoint usado: GET /flights/number/{numero}/{fecha-local}?dateLocalRole=Departure
Devuelve una lista (un vuelo puede tener varios tramos). De cada tramo sacamos aeropuertos, horarios
programados / estimados / reales, terminal, puerta, mostrador de check-in y cinta de equipaje.
"""
import logging
from datetime import datetime

import requests
from django.conf import settings

log = logging.getLogger("apps.flights")


class FlightApiError(Exception):
    pass


class FlightNotFound(FlightApiError):
    pass


def enabled():
    return bool(settings.AERODATABOX_KEY)


def fetch(number, date):
    if not enabled():
        raise FlightApiError("El seguimiento en vivo no está configurado (falta AERODATABOX_KEY).")
    url = f"{settings.AERODATABOX_BASE_URL}/flights/number/{number}/{date.isoformat()}"
    headers = {
        "Accept": "application/json",
        "X-RapidAPI-Key": settings.AERODATABOX_KEY,
        "X-RapidAPI-Host": settings.AERODATABOX_HOST,
    }
    try:
        r = requests.get(
            url,
            params={"withAircraftImage": "false", "withLocation": "false", "dateLocalRole": "Departure"},
            headers=headers,
            timeout=12,
        )
    except requests.RequestException as exc:
        raise FlightApiError(f"No se pudo consultar el vuelo ({exc.__class__.__name__}).") from exc
    if r.status_code in (204, 404):
        raise FlightNotFound("No encontramos ese vuelo en esa fecha. Revisá el número y el día de salida.")
    if r.status_code == 429:
        raise FlightApiError("Se alcanzó el límite de consultas de vuelos. Probá en unos minutos.")
    if r.status_code >= 400:
        log.warning("AeroDataBox %s: %s", r.status_code, r.text[:300])
        raise FlightApiError(f"El servicio de vuelos respondió {r.status_code}.")
    data = r.json() if r.content else []
    if isinstance(data, dict):
        data = [data]
    if not data:
        raise FlightNotFound("No encontramos ese vuelo en esa fecha. Revisá el número y el día de salida.")
    return data


def _dt(value):
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.strip().replace(" ", "T").replace("Z", "+00:00"))
    except ValueError:
        return None


def _time(node, key):
    """Soporta los dos formatos de AeroDataBox: {"scheduledTime": {"utc": …}} y {"scheduledTimeUtc": …}."""
    v = node.get(key)
    if isinstance(v, dict):
        return _dt(v.get("utc")) or _dt(v.get("local"))
    return _dt(node.get(f"{key}Utc")) or _dt(node.get(f"{key}Local"))


def _local_date(node):
    v = node.get("scheduledTime")
    s = v.get("local") if isinstance(v, dict) else node.get("scheduledTimeLocal")
    return s[:10] if s else None


def _side(node):
    ap = node.get("airport") or {}
    loc = ap.get("location") or {}
    return {
        "iata": (ap.get("iata") or ap.get("icao") or "")[:4],
        "name": (ap.get("shortName") or ap.get("name") or "")[:120],
        "city": (ap.get("municipalityName") or "")[:80],
        "tz": ap.get("timeZone") or "",
        "lat": loc.get("lat"),
        "lng": loc.get("lon"),
        "terminal": str(node.get("terminal") or "")[:12],
        "gate": str(node.get("gate") or "")[:12],
        "checkin": str(node.get("checkInDesk") or "")[:40],
        "baggage": str(node.get("baggageBelt") or "")[:12],
        "scheduled": _time(node, "scheduledTime"),
        "estimated": _time(node, "revisedTime") or _time(node, "predictedTime"),
        "actual": _time(node, "runwayTime"),
    }


def pick_leg(legs, date, dep_iata=""):
    if dep_iata:
        for leg in legs:
            if ((leg.get("departure") or {}).get("airport") or {}).get("iata") == dep_iata:
                return leg
    for leg in legs:
        if _local_date(leg.get("departure") or {}) == date.isoformat():
            return leg
    return legs[0]


def parse(leg):
    dep = _side(leg.get("departure") or {})
    arr = _side(leg.get("arrival") or {})
    airline = leg.get("airline") or {}
    aircraft = leg.get("aircraft") or {}
    return {
        "number": (leg.get("number") or "").replace(" ", ""),
        "status": leg.get("status") or "Unknown",
        "airline_name": (airline.get("name") or "")[:100],
        "airline_iata": (airline.get("iata") or "")[:3],
        "aircraft": (aircraft.get("model") or "")[:80],
        "dep": dep,
        "arr": arr,
    }
