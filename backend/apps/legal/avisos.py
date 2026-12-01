"""Avisos de una solicitud nueva: mail a soporte y ticket en el CoreX Hub."""
import logging
import threading

from django.conf import settings
from django.core.mail import EmailMessage
from django.db import close_old_connections, transaction
from django.utils import timezone

from apps.corex_hub import client

from .models import Solicitud

log = logging.getLogger("apps.legal")


def mail_soporte(s):
    destino = settings.SOPORTE_EMAIL or settings.LEGAL_EMAIL
    if not destino:
        return
    cuerpo = (
        f"Tipo: {s.get_tipo_display()}\n"
        f"Código: {s.codigo}\n"
        f"Fecha: {timezone.localtime(s.creada):%d/%m/%Y %H:%M}\n"
        f"Nombre: {s.nombre}\n"
        f"Email: {s.email}\n\n"
        f"{s.detalle.strip() or '(sin comentarios)'}\n\n"
        f"Respondé este mail para contestarle directamente a la persona.\n"
        f"Gestión: {settings.PUBLIC_URL.rstrip('/')}/corex-admin/legal/solicitud/{s.pk}/change/"
    )
    EmailMessage(f"[{settings.APP_NAME}] {s.get_tipo_display()} · {s.codigo}", cuerpo, None, [destino],
                 reply_to=[s.email]).send()


def ticket_hub(s):
    """Abre el ticket en el Hub si todavía no tiene. Devuelve True si quedó registrado."""
    if s.ticket_hub or not client.enabled():
        return bool(s.ticket_hub)
    numero = client.send_ticket(s)
    if numero:
        Solicitud.objects.filter(pk=s.pk).update(ticket_hub=numero)
        s.ticket_hub = numero
        return True
    return False


def avisar(s):
    """Después de guardar: el ticket va en un hilo para no demorar la respuesta (si falla, lo reintenta hub_tickets)."""
    def tarea():
        try:
            ticket_hub(s)
        except Exception:  # noqa: BLE001
            log.exception("No se pudo abrir el ticket en el Hub para %s", s.codigo)
        finally:
            close_old_connections()

    transaction.on_commit(lambda: threading.Thread(target=tarea, daemon=True).start())
