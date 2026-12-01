from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import Plan, User


@admin.register(Plan)
class PlanAdmin(admin.ModelAdmin):
    list_display = ["nombre", "codigo", "viajes_activos", "miembros_por_viaje", "vuelos_mes", "almacenamiento_mb", "con_anuncios", "es_default"]
    list_editable = ["es_default"]


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ["email", "nombre", "plan", "estado", "viajes", "hub_ref", "date_joined", "last_login"]
    list_select_related = ["plan"]
    list_filter = ["estado", "plan", "is_staff", "created_from_hub"]
    search_fields = ["email", "first_name", "last_name", "hub_ref"]
    ordering = ["-date_joined"]
    readonly_fields = ["hub_ref", "avatar_url", "last_login", "date_joined"]
    actions = ["avisar_al_hub", "pasar_a_gratis", "pasar_a_plus"]
    fieldsets = (
        (None, {"fields": ("email", "username", "password")}),
        ("Datos", {"fields": ("first_name", "last_name", "avatar_url", "color")}),
        ("Plan y estado", {"fields": ("plan", "limites", "estado", "motivo_estado")}),
        ("CoreX Hub", {"fields": ("hub_ref", "created_from_hub")}),
        ("Permisos", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Fechas", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("email",) + tuple(BaseUserAdmin.add_fieldsets[0][1]["fields"])}),
    )

    @admin.display(description="Nombre")
    def nombre(self, obj):
        return obj.display_name

    @admin.display(description="Viajes que organiza")
    def viajes(self, obj):
        return obj.owned_trips.count()

    @admin.action(description="Registrar / actualizar en el CoreX Hub")
    def avisar_al_hub(self, request, queryset):
        from apps.corex_hub import client

        if not client.enabled():
            self.message_user(request, "Falta HUB_URL o HUB_INGEST_TOKEN en el .env", messages.ERROR)
            return
        ok = sum(1 for u in queryset if client.send_estado(u, alta=True))
        self.message_user(request, f"{ok} de {queryset.count()} cuentas registradas en el Hub")

    def _pasar(self, request, queryset, codigo):
        plan = Plan.objects.filter(codigo=codigo).first()
        if not plan:
            self.message_user(request, "Ese plan no existe: corré python manage.py seed_planes", messages.ERROR)
            return
        n = queryset.update(plan=plan)
        self.message_user(request, f"{n} cuentas pasadas a {plan.nombre}")

    @admin.action(description="Pasar al plan Gratis")
    def pasar_a_gratis(self, request, queryset):
        self._pasar(request, queryset, "gratis")

    @admin.action(description="Pasar al plan Plus")
    def pasar_a_plus(self, request, queryset):
        self._pasar(request, queryset, "plus")
