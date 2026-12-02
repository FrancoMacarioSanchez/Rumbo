import logging
import mimetypes
from datetime import timedelta

import requests
from django.core.cache import cache
from django.db import transaction
from django.db.models import Prefetch, Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action, api_view, throttle_classes
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from apps.meta_ads.conversions import track as meta_track

from . import balances, services
from .models import (
    Activity,
    Checklist,
    ChecklistItem,
    Document,
    Event,
    Expense,
    FlightInfo,
    Idea,
    IdeaVote,
    InfoNote,
    Trip,
    TripMember,
    new_invite_code,
)
from .serializers import (
    ActivitySerializer,
    ChecklistItemSerializer,
    ChecklistSerializer,
    DocumentSerializer,
    EventSerializer,
    ExpenseSerializer,
    IdeaSerializer,
    InfoNoteSerializer,
    TripMemberSerializer,
    TripSerializer,
)

log = logging.getLogger("apps.trips")

def _fmt(amount):
    """1234567.5 → 1.234.567,50 (formato argentino)"""
    return f"{amount:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


KIND_ICON = {"flight": "plane", "lodging": "hotel", "transport": "car", "activity": "ticket", "food": "food", "other": "pin"}


def trips_for(user):
    return (
        Trip.objects.filter(members__user=user, members__active=True)
        .distinct()
        .select_related("owner__plan")
        .prefetch_related(Prefetch("members", queryset=TripMember.objects.select_related("user")))
    )


# ============================================================================ viajes
class TripViewSet(viewsets.ModelViewSet):
    serializer_class = TripSerializer

    def get_queryset(self):
        qs = trips_for(self.request.user)
        if self.action == "list" and self.request.query_params.get("archived") != "1":
            qs = qs.filter(archived=False)
        return qs

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["detail"] = self.action != "list"
        return ctx

    def _member(self, trip):
        m = services.membership(trip, self.request.user)
        if not m:
            raise NotFound()
        return m

    @transaction.atomic
    def perform_create(self, serializer):
        user = self.request.user
        services.check_can_create_trip(user)
        trip = serializer.save(owner=user)
        TripMember.objects.create(trip=trip, user=user, role=TripMember.Role.OWNER)
        Checklist.objects.create(trip=trip, title="Equipaje del grupo", kind="packing", emoji="🧳", order=0)
        Checklist.objects.create(trip=trip, title="Antes de salir", kind="todo", emoji="✅", order=1)
        services.log(trip, user, f"{user.display_name} creó el viaje", icon="sparkles")
        meta_track(self.request, "CrearViaje", {"content_name": "Viaje creado"})

    def perform_update(self, serializer):
        services.require_edit(self._member(serializer.instance))
        if "archived" in serializer.validated_data and not serializer.validated_data["archived"] and serializer.instance.archived:
            services.check_can_create_trip(serializer.instance.owner)
        serializer.save()

    def perform_destroy(self, trip):
        if trip.owner_id != self.request.user.id:
            raise PermissionDenied("Solo el organizador puede borrar el viaje.")
        trip.delete()

    @action(detail=True, methods=["post"])
    def regenerate_invite(self, request, pk=None):
        trip = self.get_object()
        services.require_edit(self._member(trip))
        trip.invite_code = new_invite_code()
        trip.invite_enabled = True
        trip.save(update_fields=["invite_code", "invite_enabled"])
        return Response(TripSerializer(trip, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def leave(self, request, pk=None):
        trip = self.get_object()
        m = self._member(trip)
        if m.role == TripMember.Role.OWNER:
            raise ValidationError({"detail": "Sos el organizador: transferí el viaje a otra persona antes de salir."})
        m.active = False
        m.save(update_fields=["active"])
        services.log(trip, request.user, f"{request.user.display_name} salió del viaje", icon="logout")
        return Response(status=204)

    @action(detail=True, methods=["get"])
    def overview(self, request, pk=None):
        """Lo que muestra la portada del viaje: próximo evento, vuelos que vienen, notas fijadas, novedades, saldo."""
        trip = self.get_object()
        me = self._member(trip)
        now = timezone.now()
        ctx = {"request": request, "trip": trip}
        upcoming = (
            trip.events.filter(start__gte=now - timedelta(hours=3))
            .select_related("flight", "created_by")
            .prefetch_related("participants", "documents")[:4]
        )
        flights = (
            trip.events.filter(kind="flight", start__gte=now - timedelta(hours=12))
            .select_related("flight", "created_by")
            .prefetch_related("participants", "documents")[:3]
        )
        my_balance = {}
        for cur, data in balances.compute(trip).items():
            v = data["balances"].get(me.id)
            if v:
                my_balance[cur] = str(v)
        return Response(
            {
                "upcoming": EventSerializer(upcoming, many=True, context=ctx).data,
                "flights": EventSerializer(flights, many=True, context=ctx).data,
                "pinned": InfoNoteSerializer(trip.notes.filter(pinned=True)[:4], many=True).data,
                "activity": ActivitySerializer(trip.activity.select_related("user")[:12], many=True).data,
                "top_ideas": IdeaSerializer(
                    sorted(
                        trip.ideas.filter(status="open").prefetch_related("votes__user"),
                        key=lambda i: -sum(v.value for v in i.votes.all()),
                    )[:3],
                    many=True,
                    context=ctx,
                ).data,
                "my_balance": my_balance,
            }
        )

    @action(detail=True, methods=["get"], url_path="map")
    def map_points(self, request, pk=None):
        trip = self.get_object()
        points, lines = [], []
        for e in trip.events.select_related("flight"):
            f = getattr(e, "flight", None)
            if f and f.dep_lat is not None and f.arr_lat is not None:
                points.append({"type": "airport", "lat": f.dep_lat, "lng": f.dep_lng, "label": f"{f.dep_iata} · {f.dep_city or f.dep_name}", "event": e.id, "kind": "flight"})
                points.append({"type": "airport", "lat": f.arr_lat, "lng": f.arr_lng, "label": f"{f.arr_iata} · {f.arr_city or f.arr_name}", "event": e.id, "kind": "flight"})
                lines.append({"kind": "flight", "from": [f.dep_lat, f.dep_lng], "to": [f.arr_lat, f.arr_lng], "label": e.title, "event": e.id})
                continue
            if e.lat is not None and e.lng is not None:
                points.append({"type": "event", "lat": e.lat, "lng": e.lng, "label": e.title, "sub": e.location_name, "event": e.id, "kind": e.kind, "start": e.start})
            if e.end_lat is not None and e.end_lng is not None:
                points.append({"type": "event", "lat": e.end_lat, "lng": e.end_lng, "label": e.end_location_name or e.title, "event": e.id, "kind": e.kind})
                if e.lat is not None:
                    lines.append({"kind": e.kind, "mode": e.transport_mode, "from": [e.lat, e.lng], "to": [e.end_lat, e.end_lng], "label": e.title, "event": e.id})
        for i in trip.ideas.exclude(status="discarded").filter(lat__isnull=False, event__isnull=True):
            points.append({"type": "idea", "lat": i.lat, "lng": i.lng, "label": i.title, "sub": i.location_name, "idea": i.id, "kind": i.category})
        center = [trip.dest_lat, trip.dest_lng] if trip.dest_lat is not None else None
        return Response({"points": points, "lines": lines, "center": center})


@api_view(["GET", "POST"])
def join_trip(request, code):
    trip = Trip.objects.filter(invite_code=code, invite_enabled=True, archived=False).select_related("owner").first()
    if not trip:
        raise NotFound("La invitación no existe o ya no está activa.")
    existing = TripMember.objects.filter(trip=trip, user=request.user).first()
    if request.method == "GET":
        return Response(
            {
                "id": trip.id,
                "name": trip.name,
                "emoji": trip.emoji,
                "cover": trip.cover,
                "destination": trip.destination,
                "start_date": trip.start_date,
                "end_date": trip.end_date,
                "owner": trip.owner.display_name,
                "members": trip.members.filter(active=True).count(),
                "already_member": bool(existing and existing.active),
            }
        )
    if existing and existing.active:
        return Response({"id": trip.id})
    services.check_can_add_member(trip)
    if existing:
        existing.active = True
        existing.role = trip.invite_role
        existing.save(update_fields=["active", "role"])
    else:
        TripMember.objects.create(trip=trip, user=request.user, role=trip.invite_role)
    services.log(trip, request.user, f"{request.user.display_name} se sumó al viaje 🎉", icon="users")
    meta_track(request, "UnirseViaje", {"content_name": "Se sumó por invitación"})
    return Response({"id": trip.id}, status=201)


# ============================================================================ base anidada
class TripScoped:
    """Mixin: recursos que cuelgan de /trips/<trip_id>/…; lectura para integrantes, escritura según rol."""

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.trip = get_object_or_404(trips_for(request.user), pk=kwargs["trip_id"])
        self.member = services.membership(self.trip, request.user)
        if not self.member:
            raise NotFound()
        if request.method not in ("GET", "HEAD", "OPTIONS") and not self.allow_viewer_write():
            services.require_edit(self.member)

    def allow_viewer_write(self):
        return False

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["trip"] = getattr(self, "trip", None)
        ctx["member"] = getattr(self, "member", None)
        return ctx

    def log(self, text, icon="info", important=False, target=""):
        services.log(self.trip, self.request.user, text, icon=icon, important=important, target=target)


class MemberViewSet(TripScoped, viewsets.ModelViewSet):
    serializer_class = TripMemberSerializer

    def get_queryset(self):
        return self.trip.members.filter(active=True).select_related("user")

    def perform_create(self, serializer):
        services.check_can_add_member(self.trip)
        m = serializer.save(trip=self.trip, user=None)
        self.log(f"{self.request.user.display_name} sumó a {m.name}", icon="users")

    def perform_update(self, serializer):
        m = serializer.instance
        if "role" in serializer.validated_data and self.member.role != TripMember.Role.OWNER:
            raise PermissionDenied("Solo el organizador cambia los permisos.")
        if m.role == TripMember.Role.OWNER and serializer.validated_data.get("role", "owner") != "owner":
            raise ValidationError({"role": "Para dejar de ser organizador transferí el viaje."})
        serializer.save()

    def perform_destroy(self, m):
        if m.role == TripMember.Role.OWNER:
            raise ValidationError({"detail": "No se puede quitar al organizador."})
        if m.user_id and self.member.role != TripMember.Role.OWNER:
            raise PermissionDenied("Solo el organizador puede quitar a alguien con cuenta.")
        if m.paid_expenses.exists() or m.expense_shares.exists():
            m.active = False  # queda en los gastos históricos
            m.save(update_fields=["active"])
        else:
            m.delete()
        self.log(f"{self.request.user.display_name} quitó a {m.name}", icon="users")

    @action(detail=True, methods=["post"])
    def transfer(self, request, trip_id=None, pk=None):
        if self.member.role != TripMember.Role.OWNER:
            raise PermissionDenied()
        target = self.get_object()
        if not target.user_id:
            raise ValidationError({"detail": "Solo se puede transferir a alguien con cuenta."})
        with transaction.atomic():
            TripMember.objects.filter(pk=self.member.pk).update(role=TripMember.Role.EDITOR)
            TripMember.objects.filter(pk=target.pk).update(role=TripMember.Role.OWNER)
            Trip.objects.filter(pk=self.trip.pk).update(owner=target.user)
        self.log(f"{target.name} ahora organiza el viaje", icon="crown", important=True)
        return Response(status=204)


class EventViewSet(TripScoped, viewsets.ModelViewSet):
    serializer_class = EventSerializer

    def get_queryset(self):
        qs = self.trip.events.select_related("flight", "created_by").prefetch_related("participants", "documents")
        kind = self.request.query_params.get("kind")
        if kind:
            qs = qs.filter(kind=kind)
        return qs

    def perform_create(self, serializer):
        e = serializer.save(trip=self.trip, created_by=self.request.user)
        self.log(f"{self.request.user.display_name} agregó «{e.title}»", icon=KIND_ICON.get(e.kind, "pin"), target=f"event:{e.id}")
        if hasattr(e, "flight"):
            from apps.flights.services import sync_flight

            sync_flight(e.flight, user=self.request.user, reason="create")

    def perform_update(self, serializer):
        e = serializer.save()
        flight = getattr(e, "flight", None)
        if flight and not flight.last_synced_at and not flight.sync_error:
            from apps.flights.services import sync_flight

            sync_flight(flight, user=self.request.user, reason="create")
        self.log(f"{self.request.user.display_name} editó «{e.title}»", icon="edit", target=f"event:{e.id}")

    def perform_destroy(self, e):
        self.log(f"{self.request.user.display_name} borró «{e.title}»", icon="trash")
        e.delete()

    @action(detail=True, methods=["post"], url_path="flight/refresh")
    def flight_refresh(self, request, trip_id=None, pk=None):
        from apps.flights.services import manual_refresh

        e = self.get_object()
        if not hasattr(e, "flight"):
            raise NotFound()
        manual_refresh(e.flight, request.user)
        e.refresh_from_db()
        return Response(self.get_serializer(e).data)

    @action(detail=True, methods=["patch"], url_path="flight")
    def flight_patch(self, request, trip_id=None, pk=None):
        e = self.get_object()
        if not hasattr(e, "flight"):
            raise NotFound()
        f = e.flight
        if "tracking" in request.data:
            f.tracking = bool(request.data["tracking"])
        if isinstance(request.data.get("seats"), dict):
            valid = {str(m.id) for m in self.trip.members.filter(active=True)}
            f.seats = {k: str(v)[:6].upper() for k, v in request.data["seats"].items() if k in valid and v}
        # Datos cargados a mano (sin seguimiento en vivo, o para completar lo que la API no trae)
        manual = ["dep_iata", "arr_iata", "dep_terminal", "dep_gate", "dep_checkin", "arr_terminal", "arr_baggage", "airline_name"]
        changed = ["tracking", "seats"]
        for key in manual:
            if key in request.data:
                max_len = FlightInfo._meta.get_field(key).max_length
                setattr(f, key, str(request.data[key] or "").strip().upper()[:max_len] if key != "airline_name" else str(request.data[key] or "").strip()[:max_len])
                changed.append(key)
        f.save(update_fields=changed)
        return Response(self.get_serializer(e).data)


class IdeaViewSet(TripScoped, viewsets.ModelViewSet):
    serializer_class = IdeaSerializer

    def allow_viewer_write(self):
        return self.action == "vote"  # cualquiera del grupo vota

    def get_queryset(self):
        return self.trip.ideas.select_related("created_by").prefetch_related("votes__user")

    def perform_create(self, serializer):
        i = serializer.save(trip=self.trip, created_by=self.request.user)
        IdeaVote.objects.create(idea=i, user=self.request.user, value=1)
        self.log(f"{self.request.user.display_name} propuso «{i.title}»", icon="idea", target=f"idea:{i.id}")

    def perform_update(self, serializer):
        old = serializer.instance.status
        i = serializer.save()
        if old != i.status and i.status == "approved":
            self.log(f"Se aprobó la idea «{i.title}» ✅", icon="check", target=f"idea:{i.id}")

    @action(detail=True, methods=["post"])
    def vote(self, request, trip_id=None, pk=None):
        idea = self.get_object()
        try:
            value = int(request.data.get("value", 1))
        except (TypeError, ValueError):
            value = 1
        if value == 0:
            IdeaVote.objects.filter(idea=idea, user=request.user).delete()
        else:
            IdeaVote.objects.update_or_create(idea=idea, user=request.user, defaults={"value": 1 if value > 0 else -1})
        idea = self.get_queryset().get(pk=idea.pk)
        return Response(self.get_serializer(idea).data)

    @action(detail=True, methods=["post"])
    def schedule(self, request, trip_id=None, pk=None):
        """Pasa la idea al itinerario."""
        idea = self.get_object()
        kind = {"food": "food", "lodging": "lodging"}.get(idea.category, "activity")
        payload = {
            "kind": kind,
            "title": idea.title,
            "start": request.data.get("start"),
            "end": request.data.get("end"),
            "location_name": idea.location_name,
            "lat": idea.lat,
            "lng": idea.lng,
            "url": idea.url,
            "notes": idea.description,
        }
        if idea.estimated_cost is not None:
            payload.update(cost=idea.estimated_cost, cost_currency=idea.currency or self.trip.currency)
        ser = EventSerializer(data={k: v for k, v in payload.items() if v not in (None, "")}, context=self.get_serializer_context())
        ser.is_valid(raise_exception=True)
        event = ser.save(trip=self.trip, created_by=request.user)
        idea.event = event
        idea.status = "approved"
        idea.save(update_fields=["event", "status"])
        self.log(f"«{idea.title}» pasó al itinerario", icon="calendar", target=f"event:{event.id}")
        return Response({"idea": self.get_serializer(self.get_queryset().get(pk=idea.pk)).data, "event": ser.data})


class ExpenseViewSet(TripScoped, viewsets.ModelViewSet):
    serializer_class = ExpenseSerializer

    def get_queryset(self):
        return self.trip.expenses.select_related("paid_by__user", "created_by").prefetch_related("shares")

    def perform_create(self, serializer):
        e = serializer.save(trip=self.trip, created_by=self.request.user)
        if e.is_settlement:
            to = e.shares.first()
            self.log(f"{e.paid_by.name} le pagó {e.currency} {_fmt(e.amount)} a {to.member.name if to else '—'}", icon="money")
        else:
            self.log(f"{e.paid_by.name} pagó «{e.description}» · {e.currency} {_fmt(e.amount)}", icon="money")

    def perform_destroy(self, e):
        self.log(f"{self.request.user.display_name} borró el gasto «{e.description}»", icon="trash")
        e.delete()

    @action(detail=False, methods=["get"])
    def summary(self, request, trip_id=None):
        members = {m.id: m for m in self.trip.members.select_related("user")}
        data = balances.compute(self.trip)
        out = []
        for cur, d in sorted(data.items()):
            by_cat = {}
            for e in self.trip.expenses.filter(currency=cur, is_settlement=False):
                by_cat[e.category] = by_cat.get(e.category, 0) + e.amount
            out.append(
                {
                    "currency": cur,
                    "total": str(d["total"]),
                    "by_category": {k: str(v) for k, v in by_cat.items()},
                    "balances": [
                        {"member": mid, "name": members[mid].name if mid in members else "?", "amount": str(v)}
                        for mid, v in sorted(d["balances"].items(), key=lambda x: x[1])
                    ],
                    "settlements": [
                        {"from": a, "to": b, "amount": str(v), "from_name": members[a].name, "to_name": members[b].name}
                        for a, b, v in d["settlements"]
                    ],
                }
            )
        return Response({"currencies": out, "my_member_id": self.member.id})


class ChecklistViewSet(TripScoped, viewsets.ModelViewSet):
    serializer_class = ChecklistSerializer

    def get_queryset(self):
        # Las listas personales solo las ve su dueño
        return self.trip.checklists.filter(Q(owner__isnull=True) | Q(owner=self.member)).prefetch_related("items")

    def perform_create(self, serializer):
        c = serializer.save(trip=self.trip)
        self.log(f"{self.request.user.display_name} creó la lista «{c.title}»", icon="list")


class ChecklistItemViewSet(TripScoped, viewsets.ModelViewSet):
    serializer_class = ChecklistItemSerializer

    def allow_viewer_write(self):
        return self.action == "toggle"  # todos pueden tildar lo suyo

    def get_queryset(self):
        return ChecklistItem.objects.filter(checklist__trip=self.trip).filter(
            Q(checklist__owner__isnull=True) | Q(checklist__owner=self.member)
        )

    def perform_update(self, serializer):
        item = serializer.instance
        done = serializer.validated_data.get("done", item.done)
        extra = {}
        if done != item.done:
            extra = {"done_by": self.member if done else None, "done_at": timezone.now() if done else None}
        serializer.save(**extra)

    @action(detail=True, methods=["post"])
    def toggle(self, request, trip_id=None, pk=None):
        item = self.get_object()
        if not self.member.can_edit and item.assigned_to_id not in (None, self.member.id):
            raise PermissionDenied()
        item.done = not item.done
        item.done_by = self.member if item.done else None
        item.done_at = timezone.now() if item.done else None
        item.save(update_fields=["done", "done_by", "done_at"])
        return Response(self.get_serializer(item).data)


class DocumentViewSet(TripScoped, viewsets.ModelViewSet):
    serializer_class = DocumentSerializer

    def get_queryset(self):
        return self.trip.documents.select_related("uploaded_by")

    def perform_create(self, serializer):
        f = serializer.validated_data["file"]
        services.check_storage(self.trip, f.size)
        title = serializer.validated_data.get("title") or f.name.rsplit(".", 1)[0][:160]
        ctype = getattr(f, "content_type", "") or mimetypes.guess_type(f.name)[0] or ""
        d = serializer.save(trip=self.trip, uploaded_by=self.request.user, size=f.size, content_type=ctype, title=title)
        self.log(f"{self.request.user.display_name} subió «{d.title}»", icon="file")

    def perform_update(self, serializer):
        serializer.validated_data.pop("file", None)
        serializer.save()

    def perform_destroy(self, d):
        d.file.delete(save=False)
        d.delete()

    @action(detail=True, methods=["get"])
    def download(self, request, trip_id=None, pk=None):
        d = self.get_object()
        inline = d.content_type.startswith("image/") or d.content_type == "application/pdf"
        name = d.file.name.rsplit("/", 1)[-1]
        return FileResponse(d.file.open("rb"), as_attachment=not inline, filename=name, content_type=d.content_type or None)


class InfoNoteViewSet(TripScoped, viewsets.ModelViewSet):
    serializer_class = InfoNoteSerializer

    def get_queryset(self):
        return self.trip.notes.select_related("created_by")

    def perform_create(self, serializer):
        n = serializer.save(trip=self.trip, created_by=self.request.user)
        self.log(f"{self.request.user.display_name} agregó la info «{n.title}»", icon="info")


class ActivityViewSet(TripScoped, mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = ActivitySerializer

    def get_queryset(self):
        return self.trip.activity.select_related("user")[:100]


# ============================================================================ geocoding
class GeoThrottle(UserRateThrottle):
    scope = "geo"


@api_view(["GET"])
@throttle_classes([GeoThrottle])
def geo_search(request):
    """Buscador de lugares (OpenStreetMap Nominatim) con caché, para no pegarle desde cada celular."""
    q = (request.query_params.get("q") or "").strip()
    if len(q) < 3:
        return Response([])
    key = "geo:" + q.lower()[:120]
    hit = cache.get(key)
    if hit is not None:
        return Response(hit)
    try:
        r = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params={"q": q, "format": "jsonv2", "limit": 6, "addressdetails": 1, "accept-language": "es"},
            headers={"User-Agent": "Rumbo/1.0 (CoreX; contacto@corexit.tech)"},
            timeout=6,
        )
        r.raise_for_status()
        out = [
            {
                "name": x.get("name") or x.get("display_name", "").split(",")[0],
                "address": x.get("display_name", ""),
                "lat": float(x["lat"]),
                "lng": float(x["lon"]),
                "type": x.get("type", ""),
            }
            for x in r.json()
        ]
    except Exception as exc:  # noqa: BLE001
        log.warning("geo_search falló: %s", exc)
        return Response([], status=status.HTTP_200_OK)
    cache.set(key, out, 60 * 60 * 24 * 7)
    return Response(out)

