import secrets
from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone


def new_invite_code():
    return secrets.token_urlsafe(9)


class Trip(models.Model):
    COVERS = ["sunset", "ocean", "forest", "desert", "night", "candy", "mountain", "lagoon"]

    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    destination = models.CharField(max_length=160, blank=True)
    dest_lat = models.FloatField(null=True, blank=True)
    dest_lng = models.FloatField(null=True, blank=True)
    emoji = models.CharField(max_length=8, default="✈️")
    cover = models.CharField(max_length=20, default="sunset")
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    timezone = models.CharField(max_length=64, default="America/Argentina/Buenos_Aires")
    currency = models.CharField(max_length=3, default="ARS")
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="owned_trips")
    invite_code = models.CharField(max_length=20, unique=True, default=new_invite_code)
    invite_enabled = models.BooleanField(default=True)
    invite_role = models.CharField(max_length=10, default="editor")
    archived = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["start_date", "-created_at"]

    def __str__(self):
        return self.name


class TripMember(models.Model):
    """Integrante del viaje. Puede no tener cuenta (invitado: chicos, abuelos) — sirve igual para gastos y listas."""

    class Role(models.TextChoices):
        OWNER = "owner", "Organizador"
        EDITOR = "editor", "Puede editar"
        VIEWER = "viewer", "Solo ver"

    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE, related_name="memberships")
    guest_name = models.CharField(max_length=80, blank=True)
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.EDITOR)
    joined_at = models.DateTimeField(auto_now_add=True)
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ["joined_at"]
        constraints = [
            models.UniqueConstraint(fields=["trip", "user"], condition=models.Q(user__isnull=False), name="uniq_trip_user"),
        ]

    def __str__(self):
        return f"{self.name} @ {self.trip}"

    @property
    def name(self):
        return self.user.display_name if self.user_id else self.guest_name

    @property
    def can_edit(self):
        return self.active and self.role in (self.Role.OWNER, self.Role.EDITOR)


class Event(models.Model):
    class Kind(models.TextChoices):
        FLIGHT = "flight", "Vuelo"
        LODGING = "lodging", "Alojamiento"
        TRANSPORT = "transport", "Traslado"
        ACTIVITY = "activity", "Actividad"
        FOOD = "food", "Comida"
        OTHER = "other", "Otro"

    class Mode(models.TextChoices):
        CAR = "car", "Auto"
        BUS = "bus", "Micro"
        TRAIN = "train", "Tren"
        FERRY = "ferry", "Barco"
        TAXI = "taxi", "Taxi / remis"
        WALK = "walk", "A pie"
        BIKE = "bike", "Bici"
        OTHER = "other", "Otro"

    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name="events")
    kind = models.CharField(max_length=12, choices=Kind.choices, default=Kind.ACTIVITY)
    title = models.CharField(max_length=160)
    start = models.DateTimeField()
    end = models.DateTimeField(null=True, blank=True)
    all_day = models.BooleanField(default=False)
    timezone = models.CharField(max_length=64, blank=True, help_text="Zona horaria del lugar; vacío = la del viaje")
    location_name = models.CharField(max_length=200, blank=True)
    address = models.CharField(max_length=300, blank=True)
    lat = models.FloatField(null=True, blank=True)
    lng = models.FloatField(null=True, blank=True)
    end_location_name = models.CharField(max_length=200, blank=True)
    end_lat = models.FloatField(null=True, blank=True)
    end_lng = models.FloatField(null=True, blank=True)
    transport_mode = models.CharField(max_length=10, choices=Mode.choices, blank=True)
    provider = models.CharField(max_length=120, blank=True, help_text="Hotel, empresa, aerolínea…")
    confirmation_code = models.CharField(max_length=60, blank=True)
    phone = models.CharField(max_length=40, blank=True)
    url = models.URLField(max_length=500, blank=True)
    notes = models.TextField(blank=True)
    cost = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    cost_currency = models.CharField(max_length=3, blank=True)
    participants = models.ManyToManyField(TripMember, blank=True, related_name="events", help_text="Vacío = todos")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["start", "id"]

    def __str__(self):
        return self.title


class FlightInfo(models.Model):
    """Datos en vivo del vuelo (AeroDataBox). Lo que el usuario carga a mano queda en Event."""

    event = models.OneToOneField(Event, on_delete=models.CASCADE, related_name="flight")
    flight_number = models.CharField(max_length=12, help_text="Normalizado, sin espacios: AR1302")
    flight_date = models.DateField(help_text="Fecha local de salida")
    tracking = models.BooleanField(default=True)
    airline_name = models.CharField(max_length=100, blank=True)
    airline_iata = models.CharField(max_length=3, blank=True)
    aircraft = models.CharField(max_length=80, blank=True)
    status = models.CharField(max_length=30, blank=True)

    dep_iata = models.CharField(max_length=4, blank=True)
    dep_name = models.CharField(max_length=120, blank=True)
    dep_city = models.CharField(max_length=80, blank=True)
    dep_tz = models.CharField(max_length=64, blank=True)
    dep_lat = models.FloatField(null=True, blank=True)
    dep_lng = models.FloatField(null=True, blank=True)
    dep_terminal = models.CharField(max_length=12, blank=True)
    dep_gate = models.CharField(max_length=12, blank=True)
    dep_checkin = models.CharField(max_length=40, blank=True)
    dep_scheduled = models.DateTimeField(null=True, blank=True)
    dep_estimated = models.DateTimeField(null=True, blank=True)
    dep_actual = models.DateTimeField(null=True, blank=True)

    arr_iata = models.CharField(max_length=4, blank=True)
    arr_name = models.CharField(max_length=120, blank=True)
    arr_city = models.CharField(max_length=80, blank=True)
    arr_tz = models.CharField(max_length=64, blank=True)
    arr_lat = models.FloatField(null=True, blank=True)
    arr_lng = models.FloatField(null=True, blank=True)
    arr_terminal = models.CharField(max_length=12, blank=True)
    arr_gate = models.CharField(max_length=12, blank=True)
    arr_baggage = models.CharField(max_length=12, blank=True)
    arr_scheduled = models.DateTimeField(null=True, blank=True)
    arr_estimated = models.DateTimeField(null=True, blank=True)
    arr_actual = models.DateTimeField(null=True, blank=True)

    seats = models.JSONField(default=dict, blank=True, help_text="{member_id: '14A'}")
    last_synced_at = models.DateTimeField(null=True, blank=True)
    last_manual_refresh_at = models.DateTimeField(null=True, blank=True)
    sync_error = models.CharField(max_length=300, blank=True)
    raw = models.JSONField(default=dict, blank=True)

    FINAL_STATUSES = {"Arrived", "Canceled", "CanceledUncertain", "Diverted"}

    def __str__(self):
        return f"{self.flight_number} {self.flight_date}"

    @property
    def finished(self):
        return self.status in self.FINAL_STATUSES


class Idea(models.Model):
    class Category(models.TextChoices):
        ACTIVITY = "activity", "Actividad"
        FOOD = "food", "Comida"
        PLACE = "place", "Lugar"
        LODGING = "lodging", "Alojamiento"
        NIGHT = "night", "Salida"
        OTHER = "other", "Otro"

    class Status(models.TextChoices):
        OPEN = "open", "En votación"
        APPROVED = "approved", "Aprobada"
        DISCARDED = "discarded", "Descartada"

    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name="ideas")
    title = models.CharField(max_length=160)
    description = models.TextField(blank=True)
    url = models.URLField(max_length=500, blank=True)
    category = models.CharField(max_length=10, choices=Category.choices, default=Category.ACTIVITY)
    location_name = models.CharField(max_length=200, blank=True)
    lat = models.FloatField(null=True, blank=True)
    lng = models.FloatField(null=True, blank=True)
    estimated_cost = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN)
    event = models.ForeignKey(Event, null=True, blank=True, on_delete=models.SET_NULL, related_name="ideas")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class IdeaVote(models.Model):
    idea = models.ForeignKey(Idea, on_delete=models.CASCADE, related_name="votes")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    value = models.SmallIntegerField(default=1)  # 1 = me copa, -1 = paso

    class Meta:
        unique_together = [("idea", "user")]


class Expense(models.Model):
    class Category(models.TextChoices):
        FOOD = "food", "Comida"
        LODGING = "lodging", "Alojamiento"
        TRANSPORT = "transport", "Transporte"
        ACTIVITIES = "activities", "Actividades"
        SHOPPING = "shopping", "Compras"
        GROCERIES = "groceries", "Súper"
        OTHER = "other", "Otro"

    class Split(models.TextChoices):
        EQUAL = "equal", "Partes iguales"
        AMOUNTS = "amounts", "Montos"
        SHARES = "shares", "Proporciones"

    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name="expenses")
    description = models.CharField(max_length=160)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    currency = models.CharField(max_length=3)
    paid_by = models.ForeignKey(TripMember, on_delete=models.RESTRICT, related_name="paid_expenses")
    date = models.DateField(default=timezone.localdate)
    category = models.CharField(max_length=12, choices=Category.choices, default=Category.OTHER)
    split_mode = models.CharField(max_length=8, choices=Split.choices, default=Split.EQUAL)
    is_settlement = models.BooleanField(default=False, help_text="Pago entre integrantes para saldar deudas")
    event = models.ForeignKey(Event, null=True, blank=True, on_delete=models.SET_NULL, related_name="expenses")
    notes = models.CharField(max_length=300, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-created_at"]


class ExpenseShare(models.Model):
    expense = models.ForeignKey(Expense, on_delete=models.CASCADE, related_name="shares")
    member = models.ForeignKey(TripMember, on_delete=models.RESTRICT, related_name="expense_shares")
    amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))
    weight = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("1"))

    class Meta:
        unique_together = [("expense", "member")]


class Checklist(models.Model):
    class Kind(models.TextChoices):
        SHARED = "shared", "Compartida"
        PACKING = "packing", "Equipaje"
        TODO = "todo", "Pendientes"
        DOCS = "docs", "Documentación"

    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name="checklists")
    title = models.CharField(max_length=120)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.SHARED)
    owner = models.ForeignKey(TripMember, null=True, blank=True, on_delete=models.CASCADE, help_text="Con dueño = lista personal")
    emoji = models.CharField(max_length=8, blank=True)
    order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["order", "id"]


class ChecklistItem(models.Model):
    checklist = models.ForeignKey(Checklist, on_delete=models.CASCADE, related_name="items")
    text = models.CharField(max_length=200)
    quantity = models.PositiveSmallIntegerField(default=1)
    assigned_to = models.ForeignKey(TripMember, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    done = models.BooleanField(default=False)
    done_by = models.ForeignKey(TripMember, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    done_at = models.DateTimeField(null=True, blank=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["done", "order", "id"]


def document_path(instance, filename):
    return f"trips/{instance.trip_id}/{secrets.token_hex(8)}/{filename}"


class Document(models.Model):
    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name="documents")
    title = models.CharField(max_length=160)
    file = models.FileField(upload_to=document_path)
    size = models.PositiveBigIntegerField(default=0)
    content_type = models.CharField(max_length=100, blank=True)
    event = models.ForeignKey(Event, null=True, blank=True, on_delete=models.SET_NULL, related_name="documents")
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class InfoNote(models.Model):
    class Category(models.TextChoices):
        GENERAL = "general", "General"
        CONTACT = "contact", "Contactos"
        EMERGENCY = "emergency", "Emergencias"
        WIFI = "wifi", "Wi-Fi y claves"
        MONEY = "money", "Plata y cambio"
        HEALTH = "health", "Salud y seguros"
        DOCS = "docs", "Documentación"

    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name="notes")
    category = models.CharField(max_length=10, choices=Category.choices, default=Category.GENERAL)
    title = models.CharField(max_length=140)
    body = models.TextField(blank=True)
    pinned = models.BooleanField(default=False)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-pinned", "category", "-updated_at"]


class Activity(models.Model):
    """Novedades del viaje («Ana agregó el hotel», «cambió la puerta del AR1302»)."""

    trip = models.ForeignKey(Trip, on_delete=models.CASCADE, related_name="activity")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    icon = models.CharField(max_length=20, default="info")
    text = models.CharField(max_length=300)
    important = models.BooleanField(default=False)
    target = models.CharField(max_length=40, blank=True, help_text="p. ej. event:12")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
