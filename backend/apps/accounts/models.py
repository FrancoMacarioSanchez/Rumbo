import secrets

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class Plan(models.Model):
    """Plan comercial. Los define el Hub (por nombre); acá viven los límites por defecto.

    Un límite en None = sin límite.
    """

    codigo = models.SlugField(unique=True)
    nombre = models.CharField(max_length=60, unique=True)
    descripcion = models.CharField(max_length=200, blank=True)
    viajes_activos = models.PositiveIntegerField(null=True, blank=True, help_text="Viajes propios no archivados")
    miembros_por_viaje = models.PositiveIntegerField(null=True, blank=True)
    vuelos_mes = models.PositiveIntegerField(null=True, blank=True, help_text="Vuelos con seguimiento en vivo por mes")
    almacenamiento_mb = models.PositiveIntegerField(null=True, blank=True)
    con_anuncios = models.BooleanField(default=False, help_text="Los viajes que organiza esta cuenta muestran anuncios discretos")
    es_default = models.BooleanField(default=False, help_text="Plan que recibe toda cuenta nueva")
    orden = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["orden", "id"]

    def __str__(self):
        return self.nombre

    @classmethod
    def default(cls):
        return cls.objects.filter(es_default=True).first() or cls.objects.first()


class User(AbstractUser):
    """Usuario = cuenta (lo que el Hub ve como «tenant»)."""

    class Estado(models.TextChoices):
        ACTIVO = "activo", "Activo"
        SUSPENDIDO = "suspendido", "Suspendido"
        BAJA = "baja", "Baja"

    email = models.EmailField(unique=True)
    avatar_url = models.URLField(max_length=500, blank=True)
    color = models.CharField(max_length=9, blank=True)
    plan = models.ForeignKey(Plan, null=True, blank=True, on_delete=models.SET_NULL, related_name="usuarios")
    limites = models.JSONField(default=dict, blank=True, help_text="Límites que mandó el Hub; pisan a los del plan")
    estado = models.CharField(max_length=12, choices=Estado.choices, default=Estado.ACTIVO)
    motivo_estado = models.CharField(max_length=200, blank=True)
    hub_ref = models.CharField(max_length=40, unique=True, editable=False)
    created_from_hub = models.BooleanField(default=False)

    def save(self, *args, **kwargs):
        if not self.hub_ref:
            self.hub_ref = "u" + secrets.token_hex(6)
        if not self.color:
            self.color = PALETTE[(abs(hash(self.email or self.username)) % len(PALETTE))]
        if self.plan_id is None and not self.is_superuser:
            self.plan = Plan.default()
        super().save(*args, **kwargs)

    @property
    def display_name(self):
        full = f"{self.first_name} {self.last_name}".strip()
        return full or (self.email.split("@")[0] if self.email else self.username)

    @property
    def initials(self):
        parts = self.display_name.split()
        return "".join(p[0] for p in parts[:2]).upper() or "?"

    def limite(self, clave):
        """Límite efectivo: primero lo del Hub, después el plan. None = sin límite."""
        if clave in (self.limites or {}):
            val = self.limites[clave]
            return None if val in (None, "", -1) else int(val)
        if self.limites:  # si el Hub manda límites, una clave ausente es «sin límite»
            return None
        if self.plan is None:
            return None
        return getattr(self.plan, clave, None)

    @property
    def con_anuncios(self):
        """El Hub puede forzarlo con limites={"anuncios": false}; si no, manda el plan."""
        if "anuncios" in (self.limites or {}):
            return bool(self.limites["anuncios"])
        return bool(self.plan and self.plan.con_anuncios)

    def vuelos_usados_mes(self):
        from apps.flights.models import FlightLookup

        inicio = timezone.localdate().replace(day=1)
        return FlightLookup.objects.filter(charged_to=self, created_at__date__gte=inicio, billable=True).count()


PALETTE = ["#FF6B4A", "#2F80ED", "#16A085", "#9B51E0", "#F2994A", "#EB5757", "#219EBC", "#E056A0", "#27AE60", "#F2C94C"]
