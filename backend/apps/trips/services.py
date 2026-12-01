from rest_framework.exceptions import PermissionDenied, ValidationError

from .models import Activity, Trip, TripMember


class LimitReached(ValidationError):
    def __init__(self, msg):
        super().__init__({"detail": msg, "code": "plan_limit"})


def log(trip, user, text, icon="info", important=False, target=""):
    Activity.objects.create(trip=trip, user=user, text=text[:300], icon=icon, important=important, target=target)


def membership(trip, user):
    if not user or not user.is_authenticated:
        return None
    return TripMember.objects.filter(trip=trip, user=user, active=True).select_related("user").first()


def require_edit(member):
    if not member or not member.can_edit:
        raise PermissionDenied("Tenés acceso de solo lectura a este viaje.")


def check_can_create_trip(user):
    limit = user.limite("viajes_activos")
    if limit is not None and Trip.objects.filter(owner=user, archived=False).count() >= limit:
        raise LimitReached(
            f"Tu plan permite {limit} viajes activos. Archivá uno terminado o mejorá tu plan para crear más."
        )


def check_can_add_member(trip):
    limit = trip.owner.limite("miembros_por_viaje")
    if limit is not None and trip.members.filter(active=True).count() >= limit:
        raise LimitReached(f"Este viaje llegó al máximo de {limit} integrantes del plan del organizador.")


def storage_used_mb(user):
    from django.db.models import Sum

    from .models import Document

    total = Document.objects.filter(trip__owner=user).aggregate(s=Sum("size"))["s"] or 0
    return total / (1024 * 1024)


def check_storage(trip, extra_bytes):
    limit = trip.owner.limite("almacenamiento_mb")
    if limit is not None and storage_used_mb(trip.owner) + extra_bytes / (1024 * 1024) > limit:
        raise LimitReached(f"Se llenó el espacio de archivos del plan del organizador ({limit} MB).")
