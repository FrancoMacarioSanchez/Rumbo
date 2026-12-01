"""Reintenta abrir en el Hub los tickets de las solicitudes que quedaron sin ticket (cron cada 5 minutos)."""
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.corex_hub import client
from apps.legal.avisos import ticket_hub
from apps.legal.models import Solicitud


class Command(BaseCommand):
    help = "Abre en el CoreX Hub los tickets pendientes de las solicitudes legales."

    def handle(self, *args, **opts):
        if not client.enabled():
            self.stderr.write("Falta HUB_URL / HUB_INGEST_TOKEN en el .env.")
            return
        # Las de los últimos 30 días; un minuto de margen para no pisarse con el envío inmediato
        pendientes = Solicitud.objects.filter(ticket_hub__isnull=True, creada__gte=timezone.now() - timedelta(days=30),
                                              creada__lte=timezone.now() - timedelta(minutes=1))
        ok = sum(ticket_hub(s) for s in pendientes)
        if ok:
            self.stdout.write(f"{ok} ticket(s) abiertos en el Hub")
