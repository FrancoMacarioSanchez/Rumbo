import re
from datetime import datetime, time
from decimal import Decimal
from zoneinfo import ZoneInfo, available_timezones

from django.conf import settings
from django.db import models, transaction
from django.utils import timezone
from rest_framework import serializers

from apps.accounts.serializers import UserMiniSerializer

from . import balances
from .models import (
    Activity,
    Checklist,
    ChecklistItem,
    Document,
    Event,
    Expense,
    ExpenseShare,
    FlightInfo,
    Idea,
    IdeaVote,
    InfoNote,
    Trip,
    TripMember,
)

_TZS = None


def valid_tz(value):
    global _TZS
    if not value:
        return value
    if _TZS is None:
        _TZS = available_timezones()
    if value not in _TZS:
        raise serializers.ValidationError("Zona horaria inválida")
    return value


def member_of_trip(trip, member_id, field="member"):
    m = TripMember.objects.filter(trip=trip, pk=member_id, active=True).first()
    if not m:
        raise serializers.ValidationError({field: "No es integrante de este viaje"})
    return m


# --------------------------------------------------------------------- integrantes
class TripMemberSerializer(serializers.ModelSerializer):
    name = serializers.CharField(read_only=True)
    user = UserMiniSerializer(read_only=True)
    is_me = serializers.SerializerMethodField()

    class Meta:
        model = TripMember
        fields = ["id", "name", "user", "guest_name", "role", "joined_at", "is_me"]
        read_only_fields = ["joined_at"]

    def get_is_me(self, m):
        req = self.context.get("request")
        return bool(req and m.user_id and m.user_id == req.user.id)

    def validate(self, data):
        if self.instance is None and not data.get("guest_name", "").strip():
            raise serializers.ValidationError({"guest_name": "Poné un nombre"})
        if data.get("role") == TripMember.Role.OWNER and (self.instance is None or self.instance.role != "owner"):
            raise serializers.ValidationError({"role": "El organizador se cambia con «transferir»"})
        return data


# --------------------------------------------------------------------- viaje
class TripSerializer(serializers.ModelSerializer):
    my_role = serializers.SerializerMethodField()
    my_member_id = serializers.SerializerMethodField()
    members = serializers.SerializerMethodField()
    invite_url = serializers.SerializerMethodField()
    counts = serializers.SerializerMethodField()
    ads = serializers.SerializerMethodField()

    class Meta:
        model = Trip
        fields = [
            "id", "name", "description", "destination", "dest_lat", "dest_lng", "emoji", "cover",
            "start_date", "end_date", "timezone", "currency", "archived", "created_at",
            "my_role", "my_member_id", "members", "invite_url", "invite_enabled", "invite_role", "counts", "ads",
        ]
        read_only_fields = ["created_at"]

    def _me(self, trip):
        req = self.context.get("request")
        if not req:
            return None
        cache = self.context.setdefault("_me_cache", {})
        if trip.pk not in cache:
            cache[trip.pk] = next((m for m in trip.members.all() if m.user_id == req.user.id and m.active), None)
        return cache[trip.pk]

    def get_my_role(self, trip):
        m = self._me(trip)
        return m.role if m else None

    def get_my_member_id(self, trip):
        m = self._me(trip)
        return m.id if m else None

    def get_members(self, trip):
        active = [m for m in trip.members.all() if m.active]
        return TripMemberSerializer(active, many=True, context=self.context).data

    def get_ads(self, trip):
        return trip.owner.con_anuncios

    def get_invite_url(self, trip):
        m = self._me(trip)
        if not m or not m.can_edit or not trip.invite_enabled:
            return None
        return f"{settings.PUBLIC_URL}/app/unirse/{trip.invite_code}"

    def get_counts(self, trip):
        if not self.context.get("detail"):
            return None
        return {
            "events": trip.events.count(),
            "flights": trip.events.filter(kind="flight").count(),
            "ideas_open": trip.ideas.filter(status="open").count(),
            "expenses": trip.expenses.filter(is_settlement=False).count(),
            "documents": trip.documents.count(),
            "notes": trip.notes.count(),
        }

    def validate_timezone(self, v):
        return valid_tz(v)

    def validate_currency(self, v):
        v = (v or "").upper()
        if not re.fullmatch(r"[A-Z]{3}", v):
            raise serializers.ValidationError("Moneda inválida (código de 3 letras)")
        return v

    def validate_cover(self, v):
        if v not in Trip.COVERS:
            raise serializers.ValidationError("Portada inválida")
        return v

    def validate_invite_role(self, v):
        if v not in ("editor", "viewer"):
            raise serializers.ValidationError("Rol inválido")
        return v

    def validate(self, data):
        s = data.get("start_date", getattr(self.instance, "start_date", None))
        e = data.get("end_date", getattr(self.instance, "end_date", None))
        if s and e and e < s:
            raise serializers.ValidationError({"end_date": "La vuelta no puede ser antes de la ida"})
        return data


# --------------------------------------------------------------------- itinerario
class FlightInfoSerializer(serializers.ModelSerializer):
    finished = serializers.BooleanField(read_only=True)
    can_refresh_at = serializers.SerializerMethodField()

    class Meta:
        model = FlightInfo
        exclude = ["raw", "event"]
        read_only_fields = [f.name for f in FlightInfo._meta.fields if f.name not in ("tracking", "seats")]

    def get_can_refresh_at(self, f):
        if not f.last_manual_refresh_at:
            return None
        from datetime import timedelta

        nxt = f.last_manual_refresh_at + timedelta(minutes=settings.FLIGHT_MANUAL_REFRESH_MINUTES)
        return nxt if nxt > timezone.now() else None


class EventSerializer(serializers.ModelSerializer):
    flight = FlightInfoSerializer(read_only=True)
    flight_number = serializers.CharField(write_only=True, required=False, allow_blank=True)
    flight_date = serializers.DateField(write_only=True, required=False)
    participants = serializers.PrimaryKeyRelatedField(many=True, required=False, queryset=TripMember.objects.none())
    created_by = UserMiniSerializer(read_only=True)
    start = serializers.DateTimeField(required=False)
    document_count = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = [
            "id", "kind", "title", "start", "end", "all_day", "timezone", "location_name", "address", "lat", "lng",
            "end_location_name", "end_lat", "end_lng", "transport_mode", "provider", "confirmation_code", "phone",
            "url", "notes", "cost", "cost_currency", "participants", "flight", "flight_number", "flight_date",
            "created_by", "created_at", "updated_at", "document_count",
        ]
        read_only_fields = ["created_at", "updated_at"]
        extra_kwargs = {"title": {"required": False}}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        trip = self.context.get("trip")
        if trip is not None:
            self.fields["participants"].child_relation.queryset = trip.members.filter(active=True)

    def get_document_count(self, e):
        return len(e.documents.all())

    def validate_timezone(self, v):
        return valid_tz(v)

    def validate_flight_number(self, v):
        v = re.sub(r"[\s-]", "", (v or "")).upper()
        if v and not re.fullmatch(r"[A-Z0-9]{2,3}\d{1,5}[A-Z]?", v):
            raise serializers.ValidationError("Usá el formato aerolínea + número, por ejemplo AR1302 o LA 8011")
        return v

    def validate(self, data):
        kind = data.get("kind", getattr(self.instance, "kind", None))
        trip = self.context["trip"]
        tz = ZoneInfo(data.get("timezone") or getattr(self.instance, "timezone", "") or trip.timezone)
        if kind == Event.Kind.FLIGHT and self.instance is None:
            if not data.get("flight_number"):
                raise serializers.ValidationError({"flight_number": "Poné el número de vuelo"})
            if not data.get("flight_date"):
                if data.get("start"):
                    data["flight_date"] = data["start"].astimezone(tz).date()
                else:
                    raise serializers.ValidationError({"flight_date": "Poné la fecha del vuelo"})
            if not data.get("start"):
                data["start"] = datetime.combine(data["flight_date"], time(12, 0), tzinfo=tz)
            data.setdefault("title", f"Vuelo {data['flight_number']}")
        if not data.get("start") and self.instance is None:
            raise serializers.ValidationError({"start": "Poné cuándo es"})
        if not data.get("title", getattr(self.instance, "title", "")):
            raise serializers.ValidationError({"title": "Poné un título"})
        start = data.get("start", getattr(self.instance, "start", None))
        end = data.get("end", getattr(self.instance, "end", None))
        if start and end and end < start:
            raise serializers.ValidationError({"end": "El fin no puede ser antes del inicio"})
        if data.get("cost") is not None and not data.get("cost_currency"):
            data["cost_currency"] = trip.currency
        return data

    @transaction.atomic
    def create(self, validated):
        number = validated.pop("flight_number", "")
        fdate = validated.pop("flight_date", None)
        participants = validated.pop("participants", [])
        event = Event.objects.create(**validated)
        if participants:
            event.participants.set(participants)
        if event.kind == Event.Kind.FLIGHT and number:
            FlightInfo.objects.create(event=event, flight_number=number, flight_date=fdate)
        return event

    @transaction.atomic
    def update(self, instance, validated):
        number = validated.pop("flight_number", None)
        fdate = validated.pop("flight_date", None)
        participants = validated.pop("participants", None)
        for k, v in validated.items():
            setattr(instance, k, v)
        instance.save()
        if participants is not None:
            instance.participants.set(participants)
        if instance.kind == Event.Kind.FLIGHT and (number or fdate):
            fl, created = FlightInfo.objects.get_or_create(
                event=instance, defaults={"flight_number": number or "", "flight_date": fdate or instance.start.date()}
            )
            if not created and ((number and number != fl.flight_number) or (fdate and fdate != fl.flight_date)):
                # Vuelo distinto: se borran los datos en vivo y se vuelve a consultar
                FlightInfo.objects.filter(pk=fl.pk).delete()
                FlightInfo.objects.create(event=instance, flight_number=number or fl.flight_number, flight_date=fdate or fl.flight_date)
        return instance


# --------------------------------------------------------------------- ideas
class IdeaSerializer(serializers.ModelSerializer):
    created_by = UserMiniSerializer(read_only=True)
    score = serializers.SerializerMethodField()
    my_vote = serializers.SerializerMethodField()
    voters = serializers.SerializerMethodField()

    class Meta:
        model = Idea
        fields = [
            "id", "title", "description", "url", "category", "location_name", "lat", "lng", "estimated_cost",
            "currency", "status", "event", "created_by", "created_at", "score", "my_vote", "voters",
        ]
        read_only_fields = ["event", "created_at"]

    def get_score(self, idea):
        return sum(v.value for v in idea.votes.all())

    def get_my_vote(self, idea):
        uid = self.context["request"].user.id
        return next((v.value for v in idea.votes.all() if v.user_id == uid), 0)

    def get_voters(self, idea):
        return [
            {"value": v.value, "user": UserMiniSerializer(v.user).data}
            for v in idea.votes.all()
        ]


# --------------------------------------------------------------------- gastos
class ExpenseShareSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExpenseShare
        fields = ["member", "amount", "weight"]
        extra_kwargs = {"member": {"queryset": TripMember.objects.all()}, "amount": {"required": False}, "weight": {"required": False}}


class ExpenseSerializer(serializers.ModelSerializer):
    shares = ExpenseShareSerializer(many=True)
    created_by = UserMiniSerializer(read_only=True)

    class Meta:
        model = Expense
        fields = [
            "id", "description", "amount", "currency", "paid_by", "date", "category", "split_mode", "is_settlement",
            "event", "notes", "shares", "created_by", "created_at",
        ]
        read_only_fields = ["created_at"]
        extra_kwargs = {"currency": {"required": False}}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        trip = self.context.get("trip")
        if trip is not None:
            self.fields["paid_by"].queryset = trip.members.filter(active=True)
            self.fields["event"].queryset = trip.events.all()

    def validate_currency(self, v):
        v = (v or "").upper()
        if not re.fullmatch(r"[A-Z]{3}", v):
            raise serializers.ValidationError("Moneda inválida")
        return v

    def validate(self, data):
        trip = self.context["trip"]
        amount = data.get("amount", getattr(self.instance, "amount", None))
        if amount is None or amount <= 0:
            raise serializers.ValidationError({"amount": "El monto tiene que ser mayor a cero"})
        if not data.get("currency") and not self.instance:
            data["currency"] = trip.currency
        shares = data.get("shares")
        if shares is None:
            if self.instance is None:
                raise serializers.ValidationError({"shares": "Elegí entre quiénes se divide"})
            return data
        if not shares:
            raise serializers.ValidationError({"shares": "Elegí al menos una persona"})
        ids = [s["member"].id for s in shares]
        if len(set(ids)) != len(ids):
            raise serializers.ValidationError({"shares": "Hay personas repetidas"})
        for s in shares:
            if s["member"].trip_id != trip.id or not s["member"].active:
                raise serializers.ValidationError({"shares": "Hay personas que no son del viaje"})
        mode = data.get("split_mode", getattr(self.instance, "split_mode", "equal"))
        if data.get("is_settlement"):
            mode = "amounts"
            data["split_mode"] = mode
            if len(shares) != 1:
                raise serializers.ValidationError({"shares": "Un pago va a una sola persona"})
            shares[0]["amount"] = amount
        if mode == "equal":
            parts = balances.split_amount(amount, {s["member"].id: 1 for s in shares})
        elif mode == "shares":
            parts = balances.split_amount(amount, {s["member"].id: s.get("weight") or Decimal(1) for s in shares})
        else:
            parts = {s["member"].id: balances.q(s.get("amount") or 0) for s in shares}
            if abs(sum(parts.values()) - balances.q(amount)) > Decimal("0.01"):
                raise serializers.ValidationError({"shares": f"Los montos suman {sum(parts.values())} y el gasto es {amount}"})
        for s in shares:
            s["amount"] = parts.get(s["member"].id, Decimal(0))
            s.setdefault("weight", Decimal(1))
        data["shares"] = [s for s in shares if s["amount"] > 0]
        return data

    @transaction.atomic
    def create(self, validated):
        shares = validated.pop("shares")
        exp = Expense.objects.create(**validated)
        ExpenseShare.objects.bulk_create([ExpenseShare(expense=exp, **s) for s in shares])
        return exp

    @transaction.atomic
    def update(self, instance, validated):
        shares = validated.pop("shares", None)
        for k, v in validated.items():
            setattr(instance, k, v)
        instance.save()
        if shares is not None:
            instance.shares.all().delete()
            ExpenseShare.objects.bulk_create([ExpenseShare(expense=instance, **s) for s in shares])
        elif "amount" in validated:
            # Cambió el monto sin mandar divisiones: se recalculan con las mismas personas y pesos
            old = list(instance.shares.all())
            if instance.split_mode == "amounts" and len(old) != 1:
                raise serializers.ValidationError({"shares": "Mandá de nuevo los montos de cada uno"})
            weights = {s.member_id: (1 if instance.split_mode == "equal" else s.weight) for s in old}
            parts = balances.split_amount(instance.amount, weights)
            for s in old:
                s.amount = parts.get(s.member_id, 0)
            ExpenseShare.objects.bulk_update(old, ["amount"])
        return instance


# --------------------------------------------------------------------- listas
class ChecklistItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChecklistItem
        fields = ["id", "checklist", "text", "quantity", "assigned_to", "done", "done_by", "done_at", "order"]
        read_only_fields = ["done_by", "done_at"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        trip = self.context.get("trip")
        if trip is not None:
            member = self.context.get("member")
            self.fields["checklist"].queryset = trip.checklists.filter(
                models.Q(owner__isnull=True) | models.Q(owner=member)
            )
            self.fields["assigned_to"].queryset = trip.members.filter(active=True)


class ChecklistSerializer(serializers.ModelSerializer):
    items = ChecklistItemSerializer(many=True, read_only=True)

    class Meta:
        model = Checklist
        fields = ["id", "title", "kind", "owner", "emoji", "order", "items", "created_at"]
        read_only_fields = ["created_at"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        trip = self.context.get("trip")
        if trip is not None:
            self.fields["owner"].queryset = trip.members.filter(active=True)

    def validate_owner(self, owner):
        if owner is not None and owner != self.context.get("member"):
            raise serializers.ValidationError("Solo podés crear listas personales para vos")
        return owner


# --------------------------------------------------------------------- documentos, info, actividad
class DocumentSerializer(serializers.ModelSerializer):
    uploaded_by = UserMiniSerializer(read_only=True)
    url = serializers.SerializerMethodField()

    class Meta:
        model = Document
        fields = ["id", "title", "file", "url", "size", "content_type", "event", "uploaded_by", "created_at"]
        read_only_fields = ["size", "content_type", "created_at"]
        extra_kwargs = {"file": {"write_only": True}, "title": {"required": False}}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        trip = self.context.get("trip")
        if trip is not None:
            self.fields["event"].queryset = trip.events.all()
        if self.instance is not None and not isinstance(self.instance, (list, tuple)) and hasattr(self.instance, "pk"):
            self.fields["file"].required = False

    def get_url(self, d):
        return f"/api/trips/{d.trip_id}/documents/{d.id}/download/"

    def validate_file(self, f):
        if f.size > settings.MAX_DOCUMENT_MB * 1024 * 1024:
            raise serializers.ValidationError(f"El archivo supera {settings.MAX_DOCUMENT_MB} MB")
        return f


class InfoNoteSerializer(serializers.ModelSerializer):
    created_by = UserMiniSerializer(read_only=True)

    class Meta:
        model = InfoNote
        fields = ["id", "category", "title", "body", "pinned", "created_by", "updated_at"]
        read_only_fields = ["updated_at"]


class ActivitySerializer(serializers.ModelSerializer):
    user = UserMiniSerializer(read_only=True)

    class Meta:
        model = Activity
        fields = ["id", "user", "icon", "text", "important", "target", "created_at"]
