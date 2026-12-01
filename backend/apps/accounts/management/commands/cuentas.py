from django.core.management.base import BaseCommand

from apps.accounts.models import User


class Command(BaseCommand):
    help = "Lista las cuentas con cómo entran (Google o no) y cuántos viajes tienen. Sirve para ver por qué alguien no ve sus viajes."

    def handle(self, *args, **opts):
        from allauth.socialaccount.models import SocialAccount

        google = {sa.user_id: sa.extra_data.get("email", "") for sa in SocialAccount.objects.filter(provider="google")}
        self.stdout.write(f"{'id':>4}  {'email':<38} {'Google':<7} {'organiza':>8} {'integra':>8}  último ingreso")
        for u in User.objects.order_by("id"):
            organiza = u.owned_trips.count()
            integra = u.memberships.filter(active=True).count()
            self.stdout.write(
                f"{u.id:>4}  {u.email:<38} {'sí' if u.id in google else 'no':<7} {organiza:>8} {integra:>8}  {u.last_login:%d/%m %H:%M}" if u.last_login else
                f"{u.id:>4}  {u.email:<38} {'sí' if u.id in google else 'no':<7} {organiza:>8} {integra:>8}  nunca"
            )
