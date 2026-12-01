from allauth.account.adapter import DefaultAccountAdapter
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter
from allauth.socialaccount.signals import social_account_updated
from django.dispatch import receiver


class AccountAdapter(DefaultAccountAdapter):
    def is_open_for_signup(self, request):
        # Solo se entra con Google: el registro por email/contraseña queda cerrado.
        return False

    def get_login_redirect_url(self, request):
        nxt = request.session.pop("rumbo_next", None)
        if nxt and nxt.startswith("/app"):
            return nxt
        return "/app/"


class SocialAccountAdapter(DefaultSocialAccountAdapter):
    def is_open_for_signup(self, request, sociallogin):
        return True  # registrarse = primer ingreso con Google

    def pre_social_login(self, request, sociallogin):
        """Si ya existe una cuenta con ese email (creada por el Hub, por el ingreso de prueba o un viaje de
        ejemplo), el ingreso con Google entra a ESA cuenta en vez de crear otra vacía."""
        if sociallogin.is_existing:
            return
        extra = sociallogin.account.extra_data or {}
        email = (sociallogin.user.email or extra.get("email") or "").strip().lower()
        if not email or extra.get("email_verified") is False:
            return
        from .models import User

        user = User.objects.filter(email__iexact=email).first()
        if user:
            sociallogin.connect(request, user)

    def populate_user(self, request, sociallogin, data):
        user = super().populate_user(request, sociallogin, data)
        _copy_google_profile(user, sociallogin.account.extra_data)
        return user


def _copy_google_profile(user, extra):
    extra = extra or {}
    picture = extra.get("picture")
    if picture:
        user.avatar_url = picture[:500]
    if not user.first_name and extra.get("given_name"):
        user.first_name = extra["given_name"][:150]
    if not user.last_name and extra.get("family_name"):
        user.last_name = extra["family_name"][:150]


@receiver(social_account_updated)
def refresh_google_profile(request, sociallogin, **kwargs):
    """En cada ingreso actualizamos la foto (Google la rota)."""
    user = sociallogin.user
    picture = (sociallogin.account.extra_data or {}).get("picture")
    if picture and picture != user.avatar_url:
        user.avatar_url = picture[:500]
        user.save(update_fields=["avatar_url"])
