import re
from datetime import date

from rest_framework.decorators import api_view, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from . import aerodatabox
from .models import FlightLookup


class PreviewThrottle(UserRateThrottle):
    rate = "20/hour"


@api_view(["GET"])
@throttle_classes([PreviewThrottle])
def preview(request):
    """Vista previa antes de agregar el vuelo: ruta y horarios. No cuenta para el límite del plan."""
    number = re.sub(r"[\s-]", "", request.query_params.get("number", "")).upper()
    try:
        d = date.fromisoformat(request.query_params.get("date", ""))
    except ValueError:
        return Response({"detail": "Fecha inválida"}, status=400)
    if not re.fullmatch(r"[A-Z0-9]{2,3}\d{1,5}[A-Z]?", number):
        return Response({"detail": "Número de vuelo inválido"}, status=400)
    if not aerodatabox.enabled():
        return Response({"enabled": False})
    try:
        legs = aerodatabox.fetch(number, d)
    except aerodatabox.FlightNotFound as exc:
        FlightLookup.objects.create(charged_to=request.user, flight_number=number, flight_date=d, reason="preview", ok=False)
        return Response({"enabled": True, "found": False, "detail": str(exc)})
    except aerodatabox.FlightApiError as exc:
        return Response({"enabled": True, "found": False, "detail": str(exc)}, status=502)
    FlightLookup.objects.create(charged_to=request.user, flight_number=number, flight_date=d, reason="preview", ok=True)
    out = []
    for leg in legs:
        p = aerodatabox.parse(leg)
        out.append(
            {
                "number": p["number"],
                "status": p["status"],
                "airline": p["airline_name"],
                "dep": {k: p["dep"][k] for k in ("iata", "name", "city", "tz", "scheduled", "terminal")},
                "arr": {k: p["arr"][k] for k in ("iata", "name", "city", "tz", "scheduled", "terminal")},
            }
        )
    return Response({"enabled": True, "found": True, "legs": out})


@api_view(["GET"])
def status(request):
    return Response({"enabled": aerodatabox.enabled()})
