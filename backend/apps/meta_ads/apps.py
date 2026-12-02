from django.apps import AppConfig


class MetaAdsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.meta_ads"
    label = "meta_ads"
    verbose_name = "Meta (Pixel y Conversions API)"

    def ready(self):
        from . import signals  # noqa: F401
