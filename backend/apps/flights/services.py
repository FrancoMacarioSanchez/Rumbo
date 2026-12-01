"""Sincronización de vuelos: completa el evento del itinerario y avisa al grupo de cambios de puerta, cinta, horario o estado."""
import logging
from datetime import timedelta
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import Throttled

from apps.trips.services import log as trip_log

from . import aerodatabox
from .models import FlightLookup

logger = logging.getLogger("apps.flights")

STATUS_ES = {
    "Unknown": "Sin datos",
    "Expected": "Programado",
    "EnRoute": "En vuelo",
    "CheckIn": "Check-in abierto",
    "Boarding": "Embarcando",
    "GateClosed": "Puerta cerrada",
    "Departed": "Despegó",
    "Delayed": "Demorado",
    "Approaching": "Aterrizando",
    "Arrived": "Aterrizó",
    "Canceled": "Cancelado",
    "Diverted": "Desviado",
    "CanceledUncertain": "Posiblemente cancelado",
}

WATCHED = [
    ("dep_terminal", "la terminal de salida"),
    ("dep_gate", "la puerta de embarque"),
    ("dep_checkin", "el mostrador de check-in"),
    ("arr_terminal", "la terminal de llegada"),
    ("arr_baggage", "la cinta de equipaje"),
]


def _fmt(dt, tz):
    if not dt:
        return "—"
    try:
        return dt.astimezone(ZoneInfo(tz)).strftime("%H:%M") if tz else timezone.localtime(dt).strftime("%H:%M")
    except Exception:  # noqa: BLE001
        return dt.strftime("%H:%M")


def _owner(flight):
    return flight.event.trip.owner


def _record(flight, reason, ok, billable=False):
    FlightLookup.objects.create(
        charged_to=_owner(flight),
        trip_id=flight.event.trip_id,
        flight_number=flight.flight_number,
        flight_date=flight.flight_date,
        reason=reason,
        ok=ok,
        billable=billable,
    )


def sync_flight(flight, user=None, reason="auto"):
    """Consulta el vuelo y actualiza todo. Nunca levanta excepción: deja el error en `sync_error`."""
    if not aerodatabox.enabled():
        flight.sync_error = "Seguimiento en vivo no configurado: cargá los horarios a mano."
        flight.save(update_fields=["sync_error"])
        return False

    first_time = flight.last_synced_at is None
    owner = _owner(flight)
    if first_time:
        limit = owner.limite("vuelos_mes")
        if limit is not None and owner.vuelos_usados_mes() >= limit:
            flight.tracking = False
            flight.sync_error = (
                f"El plan del organizador llegó a {limit} vuelos con seguimiento este mes. "
                "Podés cargar los datos a mano."
            )
            flight.save(update_fields=["tracking", "sync_error"])
            return False

    try:
        legs = aerodatabox.fetch(flight.flight_number, flight.flight_date)
        data = aerodatabox.parse(aerodatabox.pick_leg(legs, flight.flight_date, flight.dep_iata))
    except aerodatabox.FlightApiError as exc:
        flight.sync_error = str(exc)[:300]
        flight.save(update_fields=["sync_error"])
        _record(flight, reason, ok=False)
        return False

    with transaction.atomic():
        changes = _apply(flight, data, legs)
        _record(flight, reason, ok=True, billable=first_time)
    trip = flight.event.trip
    if not first_time:
        for text in changes:
            trip_log(trip, None, f"✈️ {flight.flight_number}: {text}", icon="plane", important=True, target=f"event:{flight.event_id}")
    return True


def _apply(flight, d, legs):
    dep, arr = d["dep"], d["arr"]
    old = {k: getattr(flight, k) for k, _ in WATCHED}
    old_status = flight.status
    old_dep_est = flight.dep_estimated or flight.dep_scheduled

    flight.status = d["status"]
    flight.airline_name = d["airline_name"] or flight.airline_name
    flight.airline_iata = d["airline_iata"] or flight.airline_iata
    flight.aircraft = d["aircraft"] or flight.aircraft
    for side, src in (("dep", dep), ("arr", arr)):
        for key in ("iata", "name", "city", "tz", "lat", "lng", "terminal", "gate", "scheduled", "estimated", "actual"):
            val = src.get(key)
            # Un dato vacío no pisa uno que ya teníamos (la API a veces tiene huecos momentáneos)
            if val not in (None, ""):
                setattr(flight, f"{side}_{key}", val)
    if dep.get("checkin"):
        flight.dep_checkin = dep["checkin"]
    if arr.get("baggage"):
        flight.arr_baggage = arr["baggage"]
    flight.raw = {"legs": legs}
    flight.sync_error = ""
    flight.last_synced_at = timezone.now()
    flight.save()

    # Evento del itinerario
    e = flight.event
    e.title = f"{flight.flight_number} · {flight.dep_iata or '?'} → {flight.arr_iata or '?'}"
    if flight.dep_scheduled:
        e.start = flight.dep_scheduled
    if flight.arr_scheduled:
        e.end = flight.arr_scheduled
    e.timezone = flight.dep_tz or e.timezone
    e.provider = flight.airline_name or e.provider
    e.location_name = f"{flight.dep_name} ({flight.dep_iata})".strip() if flight.dep_name else e.location_name
    e.lat, e.lng = flight.dep_lat, flight.dep_lng
    e.end_location_name = f"{flight.arr_name} ({flight.arr_iata})".strip() if flight.arr_name else e.end_location_name
    e.end_lat, e.end_lng = flight.arr_lat, flight.arr_lng
    e.save()

    changes = []
    for key, label in WATCHED:
        new = getattr(flight, key)
        if new and new != old[key]:
            changes.append(f"cambió {label}: {old[key]} → {new}" if old[key] else f"ya está asignada {label}: {new}")
    if old_status and flight.status != old_status:
        changes.append(f"estado {STATUS_ES.get(flight.status, flight.status)}")
    new_est = flight.dep_estimated or flight.dep_scheduled
    if old_dep_est and new_est and abs((new_est - old_dep_est).total_seconds()) >= 10 * 60:
        changes.append(f"nueva hora de salida {_fmt(new_est, flight.dep_tz)} (antes {_fmt(old_dep_est, flight.dep_tz)})")
    return changes


def manual_refresh(flight, user):
    wait = settings.FLIGHT_MANUAL_REFRESH_MINUTES
    now = timezone.now()
    if flight.last_manual_refresh_at and flight.last_manual_refresh_at > now - timedelta(minutes=wait):
        left = (flight.last_manual_refresh_at + timedelta(minutes=wait) - now).total_seconds()
        raise Throttled(wait=left, detail="Este vuelo se actualizó hace muy poco.")
    flight.last_manual_refresh_at = now
    flight.save(update_fields=["last_manual_refresh_at"])
    return sync_flight(flight, user=user, reason="manual")


def refresh_interval(flight, now=None):
    """Cada cuánto conviene consultar, según lo cerca que esté el vuelo (cuida el cupo de la API)."""
    now = now or timezone.now()
    dep = flight.dep_estimated or flight.dep_scheduled or flight.event.start
    arr = flight.arr_estimated or flight.arr_scheduled or (dep + timedelta(hours=3))
    if flight.status in ("EnRoute", "Departed", "Boarding", "GateClosed", "Approaching"):
        return timedelta(minutes=10)
    if now > arr + timedelta(hours=1):
        return None  # ya llegó: no consultar más
    hours = (dep - now).total_seconds() / 3600
    if hours > 72:
        return timedelta(hours=24)
    if hours > 24:
        return timedelta(hours=8)
    if hours > 6:
        return timedelta(hours=2)
    if hours > 2:
        return timedelta(minutes=30)
    return timedelta(minutes=10)


def due_flights(now=None):
    from apps.trips.models import FlightInfo

    now = now or timezone.now()
    today = timezone.localdate()
    qs = (
        FlightInfo.objects.filter(tracking=True, flight_date__gte=today - timedelta(days=1), flight_date__lte=today + timedelta(days=7))
        .exclude(status__in=list(FlightInfo.FINAL_STATUSES))
        .select_related("event__trip__owner")
    )
    for f in qs:
        if f.event.trip.archived:
            continue
        interval = refresh_interval(f, now)
        if interval is None:
            continue
        if f.last_synced_at is None or f.last_synced_at + interval <= now:
            yield f
