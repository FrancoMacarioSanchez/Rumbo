"""Métricas diarias por cuenta (lo que el Hub muestra y factura)."""
from django.db.models import Sum

from apps.flights.models import FlightLookup
from apps.trips.models import Document, Event, Expense, Trip, TripMember


def daily(user, day):
    trips = Trip.objects.filter(owner=user)
    lookups = FlightLookup.objects.filter(charged_to=user, created_at__date=day)
    storage = Document.objects.filter(trip__owner=user).aggregate(s=Sum("size"))["s"] or 0
    return {
        # nivel
        "viajes_activos": trips.filter(archived=False).count(),
        "viajes_total": trips.count(),
        "integrantes": TripMember.objects.filter(trip__owner=user, active=True).count(),
        "almacenamiento_mb": round(storage / (1024 * 1024), 2),
        # contadores del día
        "viajes_creados": trips.filter(created_at__date=day).count(),
        "eventos_creados": Event.objects.filter(trip__owner=user, created_at__date=day).count(),
        "gastos_cargados": Expense.objects.filter(trip__owner=user, created_at__date=day).count(),
        "vuelos_seguidos": lookups.filter(billable=True).count(),
        "consultas_vuelos": lookups.count(),
    }
