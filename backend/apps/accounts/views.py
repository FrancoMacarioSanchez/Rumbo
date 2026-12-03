from django.conf import settings
from django.contrib.auth import login, logout
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.meta_ads.conversions import enabled as meta_enabled, hashed_external_id

from .models import User
from .serializers import MeSerializer


@api_view(["GET"])
@permission_classes([AllowAny])
@ensure_csrf_cookie
def config(request):
    """Datos públicos que la PWA necesita antes de iniciar sesión (y deja la cookie CSRF)."""
    return Response(
        {
            "app_name": settings.APP_NAME,
            "version": settings.APP_VERSION,
            "google_enabled": bool(settings.SOCIALACCOUNT_PROVIDERS["google"]["APPS"][0]["client_id"]),
            "dev_login": settings.DEBUG,
            "authenticated": request.user.is_authenticated,
            "map": {"tiles": settings.MAP_TILES_URL, "attribution": settings.MAP_TILES_ATTRIBUTION},
            "adsense": (
                {"client": settings.ADSENSE_CLIENT, "slot": settings.ADSENSE_SLOT}
                if settings.ADSENSE_CLIENT and settings.ADSENSE_SLOT and not settings.DEBUG
                else None
            ),
            # Pixel de Meta: el navegador solo lo carga si la persona aceptó las cookies de publicidad
            "meta": (
                {"pixel_id": settings.META_PIXEL_ID, "external_id": hashed_external_id(request.user) if request.user.is_authenticated else None}
                if meta_enabled()
                else None
            ),
        }
    )


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def me(request):
    if request.method == "PATCH":
        ser = MeSerializer(request.user, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
    return Response(MeSerializer(request.user).data)


@api_view(["POST"])
@permission_classes([AllowAny])
def logout_view(request):
    logout(request)
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([AllowAny])
def dev_login(request):
    """Solo con DEBUG=1: entra sin Google para probar en local (crea la cuenta si no existe)."""
    if not settings.DEBUG:
        return Response({"detail": "No disponible"}, status=404)
    email = (request.data.get("email") or "").strip().lower()
    if "@" not in email:
        return Response({"detail": "Email inválido"}, status=400)
    user = User.objects.filter(email=email).first()
    if not user:
        local = email.split("@")[0]
        user = User(email=email, username=email[:150], first_name=local.capitalize())
        user.set_unusable_password()
        user.save()
    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    return Response(MeSerializer(user).data)


def crawler_login(request):
    """Ingreso para el robot de AdSense (que no puede entrar con Google).

    Entra como una cuenta de demostración con un viaje de ejemplo, solo si el token coincide.
    Configurar en AdSense → Cuenta → Acceso y autorización → Acceso del rastreador:
    URL de acceso https://<dominio>/accounts/crawler/ , método GET, parámetro token=<ADSENSE_CRAWLER_TOKEN>.
    """
    import hmac

    from django.http import Http404
    from django.shortcuts import redirect

    expected = settings.ADSENSE_CRAWLER_TOKEN
    token = request.GET.get("token") or request.POST.get("token") or ""
    if not expected or not hmac.compare_digest(token, expected):
        raise Http404()
    user, created = User.objects.get_or_create(
        email="adsense-crawler@rumbo.local", defaults={"username": "adsense-crawler", "first_name": "Demo"}
    )
    if created:
        user.set_unusable_password()
        user.save()
    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    nxt = request.GET.get("next", "/app/")
    return redirect(nxt if nxt.startswith("/app") else "/app/")
