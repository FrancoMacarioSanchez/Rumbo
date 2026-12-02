from allauth.account.signals import user_signed_up
from django.dispatch import receiver

from .conversions import track


@receiver(user_signed_up)
def registro(request, user, **kwargs):
    """Primer ingreso con Google = registro."""
    track(request, "CompleteRegistration", {"content_name": "Registro con Google", "status": True}, user=user)
