from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import Plan, User

PLANES = [
    # codigo, nombre, descripcion, viajes, miembros, vuelos/mes, MB, anuncios, default
    ("gratis", "Gratis", "Para organizar tus viajes sin pagar, con anuncios discretos", 2, 8, 6, 200, True, True),
    ("plus", "Plus", "Sin anuncios y con lugar para todos tus viajes", None, 30, 60, 5120, False, False),
]
VIEJOS = ["viajero", "familia"]  # planes de la versión anterior: sus cuentas pasan a Plus


class Command(BaseCommand):
    help = "Crea o actualiza los planes Gratis y Plus (idempotente) y migra las cuentas de planes viejos."

    @transaction.atomic
    def handle(self, *args, **opts):
        for orden, (codigo, nombre, desc, viajes, miembros, vuelos, mb, anuncios, default) in enumerate(PLANES):
            plan, created = Plan.objects.update_or_create(
                codigo=codigo,
                defaults=dict(
                    nombre=nombre, descripcion=desc, viajes_activos=viajes, miembros_por_viaje=miembros,
                    vuelos_mes=vuelos, almacenamiento_mb=mb, con_anuncios=anuncios, es_default=default, orden=orden,
                ),
            )
            self.stdout.write(f"{'+' if created else '='} {plan.nombre}")
        plus = Plan.objects.get(codigo="plus")
        movidas = User.objects.filter(plan__codigo__in=VIEJOS).update(plan=plus)
        Plan.objects.filter(codigo__in=VIEJOS).delete()
        n = User.objects.filter(plan__isnull=True, is_superuser=False).update(plan=Plan.default())
        self.stdout.write(self.style.SUCCESS(f"Listo. Cuentas pasadas a Plus: {movidas} · cuentas sin plan: {n}"))
