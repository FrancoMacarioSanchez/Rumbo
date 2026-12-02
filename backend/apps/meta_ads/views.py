from rest_framework.decorators import api_view
from rest_framework.response import Response

from .conversions import pop_pending


@api_view(["POST"])
def pendientes(request):
    """Conversiones que el servidor ya mandó a Meta y el Pixel del navegador tiene que repetir con el mismo id.
    Es POST para que el service worker de la PWA no la guarde en caché."""
    return Response(pop_pending(request))
