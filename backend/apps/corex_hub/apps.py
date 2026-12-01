from django.apps import AppConfig


class CorexHubConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.corex_hub"
    label = "corex_hub"

    def ready(self):
        import threading

        from django.db import transaction
        from django.db.models.signals import post_save

        from apps.accounts.models import User

        from . import client

        def nueva_cuenta(sender, instance, created, **kwargs):
            if created and not instance.is_superuser and client.enabled():
                transaction.on_commit(
                    lambda: threading.Thread(target=client.send_estado, args=(instance,), kwargs={"alta": True}, daemon=True).start()
                )

        post_save.connect(nueva_cuenta, sender=User, dispatch_uid="rumbo_hub_alta")
