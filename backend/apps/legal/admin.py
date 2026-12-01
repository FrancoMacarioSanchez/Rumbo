from django.contrib import admin

from .models import Solicitud


@admin.register(Solicitud)
class SolicitudAdmin(admin.ModelAdmin):
    list_display = ["codigo", "tipo", "email", "nombre", "creada", "atendida", "ticket_hub"]
    list_filter = ["tipo", "atendida"]
    search_fields = ["codigo", "email", "nombre"]
    readonly_fields = ["codigo", "tipo", "nombre", "email", "detalle", "creada", "ticket_hub"]
