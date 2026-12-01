import random

from django.db.models import F, Q
from django.http import HttpResponseRedirect
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.response import Response

from apps.trips.models import Trip

from .models import Anuncio


@api_view(["GET"])
def anuncio_para(request):
    """Devuelve un anuncio para ?trip=<id>&ubicacion=<pantalla>, o null si el viaje no lleva anuncios."""
    trip = Trip.objects.filter(pk=request.query_params.get("trip"), members__user=request.user, members__active=True).select_related("owner__plan").first()
    if not trip or not trip.owner.con_anuncios:
        return Response(None)
    ubicacion = request.query_params.get("ubicacion", "resumen")
    hoy = timezone.localdate()
    candidatos = [
        a for a in Anuncio.objects.filter(activo=True).filter(Q(ubicacion="todas") | Q(ubicacion=ubicacion))
        .filter(Q(desde__isnull=True) | Q(desde__lte=hoy)).filter(Q(hasta__isnull=True) | Q(hasta__gte=hoy))
        if a.aplica_a(trip.destination)
    ]
    if not candidatos:
        return Response(None)
    # primero los que apuntan al destino del viaje
    dirigidos = [a for a in candidatos if a.destinos.strip()]
    pool = dirigidos or candidatos
    a = random.choices(pool, weights=[max(1, x.peso) for x in pool])[0]
    Anuncio.objects.filter(pk=a.pk).update(impresiones=F("impresiones") + 1)
    return Response({
        "id": a.id,
        "anunciante": a.anunciante,
        "titulo": a.titulo,
        "texto": a.texto,
        "imagen": a.imagen.url if a.imagen else None,
        "boton": a.boton,
        "url": f"/api/anuncios/{a.id}/ir/",
    })


@api_view(["GET"])
def ir(request, pk):
    a = get_object_or_404(Anuncio, pk=pk)
    Anuncio.objects.filter(pk=a.pk).update(clics=F("clics") + 1)
    return HttpResponseRedirect(a.url)
