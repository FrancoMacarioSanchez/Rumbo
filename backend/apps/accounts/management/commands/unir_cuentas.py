from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import User
from apps.trips.models import Trip, TripMember


class Command(BaseCommand):
    help = "Pasa todos los viajes de una cuenta a otra. Uso: unir_cuentas --de prueba@local --a tu@gmail.com [--borrar]"

    def add_arguments(self, parser):
        parser.add_argument("--de", required=True, help="Email de la cuenta que tiene los viajes")
        parser.add_argument("--a", required=True, dest="a", help="Email de la cuenta de Google que tiene que quedárselos")
        parser.add_argument("--borrar", action="store_true", help="Borrar la cuenta vieja al terminar")

    @transaction.atomic
    def handle(self, *args, de, a, borrar, **opts):
        origen = User.objects.filter(email__iexact=de).first()
        destino = User.objects.filter(email__iexact=a).first()
        if not origen or not destino:
            raise CommandError("No encontré alguna de las dos cuentas. Mirá la lista con: python manage.py cuentas")
        if origen == destino:
            raise CommandError("Es la misma cuenta.")
        movidos = 0
        for m in TripMember.objects.filter(user=origen).select_related("trip"):
            ya = TripMember.objects.filter(trip=m.trip, user=destino).first()
            if ya:
                # Ya estaba en el viaje: se queda con el mejor rol y se desactiva el duplicado
                if m.role == "owner":
                    ya.role = "owner"
                    ya.active = True
                    ya.save(update_fields=["role", "active"])
                m.user = None
                m.guest_name = origen.display_name
                m.active = False
                m.save(update_fields=["user", "guest_name", "active"])
            else:
                m.user = destino
                m.save(update_fields=["user"])
            movidos += 1
        organizados = Trip.objects.filter(owner=origen).update(owner=destino)
        self.stdout.write(self.style.SUCCESS(f"Listo: {movidos} viajes pasados a {destino.email} ({organizados} como organizador)."))
        if borrar:
            origen.delete()
            self.stdout.write(f"Cuenta {de} borrada.")
