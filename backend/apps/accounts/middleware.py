from django.http import JsonResponse

ALLOWED_WHEN_SUSPENDED = ("/api/auth/",)


class SuspendedAccountMiddleware:
    """Una cuenta suspendida o dada de baja desde el Hub no puede usar la API (solo ver su estado y salir)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        user = getattr(request, "user", None)
        if (
            user is not None
            and user.is_authenticated
            and request.path.startswith("/api/")
            and not request.path.startswith(ALLOWED_WHEN_SUSPENDED)
            and getattr(user, "estado", "activo") != "activo"
            and request.method not in ("GET", "HEAD", "OPTIONS")
        ):
            return JsonResponse(
                {"detail": "Tu cuenta está suspendida. Podés ver tus viajes pero no modificarlos.", "code": "suspended"},
                status=403,
            )
        return self.get_response(request)
