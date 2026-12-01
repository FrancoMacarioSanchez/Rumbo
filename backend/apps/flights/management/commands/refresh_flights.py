import time

from django.core.management.base import BaseCommand

from apps.flights import aerodatabox
from apps.flights.services import due_flights, sync_flight


class Command(BaseCommand):
    help = "Actualiza los vuelos con seguimiento que tocan según su cercanía (cron cada 5 minutos)."

    def add_arguments(self, parser):
        parser.add_argument("--max", type=int, default=40, help="Máximo de consultas por corrida")
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **opts):
        if not aerodatabox.enabled():
            self.stdout.write("AERODATABOX_KEY vacío: nada para hacer.")
            return
        n = ok = 0
        for f in due_flights():
            if n >= opts["max"]:
                break
            n += 1
            if opts["dry_run"]:
                self.stdout.write(f"· {f.flight_number} {f.flight_date}")
                continue
            ok += bool(sync_flight(f, reason="auto"))
            time.sleep(0.4)  # respetar el rate limit del plan de RapidAPI
        self.stdout.write(self.style.SUCCESS(f"Vuelos revisados: {n} · actualizados: {ok}"))
