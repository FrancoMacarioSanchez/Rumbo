import logging

from django import forms
from django.conf import settings
from django.core.mail import send_mail
from django.shortcuts import render
from django.utils import timezone

from .avisos import avisar, mail_soporte
from .models import Solicitud

log = logging.getLogger("apps.legal")


def ctx(**extra):
    return {
        "app_name": settings.APP_NAME,
        "legal": {
            "razon_social": settings.LEGAL_RAZON_SOCIAL,
            "cuit": settings.LEGAL_CUIT,
            "domicilio": settings.LEGAL_DOMICILIO,
            "email": settings.LEGAL_EMAIL,
            "actualizado": settings.LEGAL_ACTUALIZADO,
            "completo": all([settings.LEGAL_RAZON_SOCIAL, settings.LEGAL_CUIT, settings.LEGAL_DOMICILIO, settings.LEGAL_EMAIL]),
        },
        "public_url": settings.PUBLIC_URL,
        "meta_pixel": bool(settings.META_PIXEL_ID),
        **extra,
    }


def terminos(request):
    return render(request, "legal/terminos.html", ctx(active="terminos"))


def privacidad(request):
    return render(request, "legal/privacidad.html", ctx(active="privacidad"))


class SolicitudForm(forms.ModelForm):
    class Meta:
        model = Solicitud
        fields = ["nombre", "email", "detalle"]


TEXTOS = {
    "arrepentimiento": ("Botón de arrepentimiento", "Si contrataste el plan Plus hace 10 días corridos o menos, podés arrepentirte sin dar explicaciones y te devolvemos lo que pagaste."),
    "baja": ("Botón de baja", "Pedí la baja del plan Plus. No se renueva más y tu cuenta pasa al plan Gratis al terminar el período que ya pagaste."),
    "borrar": ("Borrar mi cuenta", "Pedí que borremos tu cuenta y tus datos personales. Los viajes que organizás se borran para todo el grupo; en los demás quedás como integrante sin cuenta."),
}


def solicitud(request, tipo):
    titulo, bajada = TEXTOS[tipo]
    hecha = None
    form = SolicitudForm(request.POST or None)
    if request.method == "POST" and form.is_valid():
        hecha = form.save(commit=False)
        hecha.tipo = tipo
        hecha.save()
        cuerpo = (
            f"Recibimos tu pedido de «{hecha.get_tipo_display()}».\n\n"
            f"Código de gestión: {hecha.codigo}\n"
            f"Fecha: {timezone.localtime(hecha.creada):%d/%m/%Y %H:%M}\n\n"
            f"Te respondemos a este email dentro de las 24 horas hábiles. Guardá el código para cualquier consulta.\n\n{settings.APP_NAME}"
        )
        try:
            send_mail(f"{settings.APP_NAME}: recibimos tu pedido {hecha.codigo}", cuerpo, None, [hecha.email])
        except Exception as exc:  # noqa: BLE001
            log.warning("No se pudo mandar la copia de la solicitud %s: %s", hecha.codigo, exc)
        try:
            mail_soporte(hecha)
        except Exception as exc:  # noqa: BLE001
            log.warning("No se pudo avisar a soporte de la solicitud %s: %s", hecha.codigo, exc)
        avisar(hecha)
    return render(request, "legal/solicitud.html", ctx(active=tipo, tipo=tipo, titulo=titulo, bajada=bajada, form=form, hecha=hecha))
