from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import User
from apps.corex_hub import client
from apps.corex_hub.metrics import daily


class Command(BaseCommand):
    help = "Manda al CoreX Hub las métricas diarias de cada cuenta (hoy y ayer por defecto). Reenviar es seguro: el Hub fusiona por día."

    def add_arguments(self, parser):
        parser.add_argument("--dias", type=int, default=2)
        parser.add_argument("--ping", action="store_true", help="Solo prueba el token de ingesta")
        parser.add_argument("--todas", action="store_true", help="Incluir cuentas sin ingreso en los últimos 60 días")

    def handle(self, *args, **opts):
        if not client.enabled():
            self.stdout.write(self.style.WARNING("Falta HUB_URL o HUB_INGEST_TOKEN en el .env."))
            return
        if opts["ping"]:
            r = client.ping()
            if r and r.get("ok"):
                self.stdout.write(self.style.SUCCESS(f"Hub OK · servicio {r.get('servicio')}"))
            else:
                self.stdout.write(self.style.ERROR("El Hub no aceptó el token (revisá HUB_URL y HUB_INGEST_TOKEN)."))
            return
        users = User.objects.filter(is_superuser=False)
        if not opts["todas"]:
            users = users.filter(last_login__gte=timezone.now() - timedelta(days=60))
        hoy = timezone.localdate()
        items, guardados, rechazados = [], 0, 0

        def flush():
            nonlocal items, guardados, rechazados
            if not items:
                return
            r = client.send_metricas(items)
            if r is None:
                rechazados += len(items)
                items = []
                return
            guardados += r.get("guardados", 0)
            # Cuentas que el Hub todavía no conoce: se registran solas (alta) y se reenvían sus métricas
            desconocidos = {rej.get("tenant") for rej in r.get("rechazados", []) if "desconocido" in str(rej.get("error", ""))}
            for rej in r.get("rechazados", []):
                if rej.get("tenant") not in desconocidos:
                    rechazados += 1
                    self.stdout.write(self.style.WARNING(f"  rechazado {rej.get('tenant')}: {rej.get('error')}"))
            if desconocidos:
                for u in User.objects.filter(hub_ref__in=desconocidos):
                    client.send_estado(u, alta=True)
                r2 = client.send_metricas([it for it in items if it["tenant"] in desconocidos]) or {}
                guardados += r2.get("guardados", 0)
                rechazados += len(r2.get("rechazados", []))
                self.stdout.write(f"  {len(desconocidos)} cuentas nuevas registradas en el Hub")
            items = []

        for u in users.iterator():
            for i in range(opts["dias"]):
                d = hoy - timedelta(days=i)
                if d < u.date_joined.date():
                    continue
                items.append({"tenant": u.hub_ref, "fecha": d.isoformat(), "metricas": daily(u, d)})
                if len(items) >= 500:
                    flush()
        flush()
        self.stdout.write(self.style.SUCCESS(f"Guardados: {guardados} · rechazados: {rechazados}"))
        if rechazados:
            self.stdout.write("Si dice «tenant desconocido», importá las cuentas en el Hub: Panel dev → Rumbo → Importar del SaaS.")
