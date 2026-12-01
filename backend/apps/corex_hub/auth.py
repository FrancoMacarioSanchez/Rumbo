import hmac

from django.conf import settings
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import BasePermission


class HubClient:
    is_authenticated = True
    is_staff = False
    pk = id = None


class HubTokenAuthentication(BaseAuthentication):
    """Authorization: Bearer <COREX_AGENT_TOKEN>. Sin token configurado la API queda apagada."""

    def authenticate(self, request):
        expected = settings.COREX_AGENT_TOKEN
        if not expected:
            raise AuthenticationFailed("API del Hub desactivada (falta COREX_AGENT_TOKEN).")
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            raise AuthenticationFailed("Falta el token.")
        if not hmac.compare_digest(header[7:].strip(), expected):
            raise AuthenticationFailed("Token inválido.")
        return HubClient(), None

    def authenticate_header(self, request):
        return "Bearer"


class IsHub(BasePermission):
    def has_permission(self, request, view):
        return isinstance(request.user, HubClient)
