from django.contrib import admin

from .models import Anuncio


@admin.register(Anuncio)
class AnuncioAdmin(admin.ModelAdmin):
    list_display = ["titulo", "anunciante", "ubicacion", "destinos", "activo", "desde", "hasta", "impresiones", "clics", "ctr"]
    list_filter = ["activo", "ubicacion"]
    search_fields = ["titulo", "anunciante", "destinos"]
    readonly_fields = ["impresiones", "clics"]

    @admin.display(description="CTR")
    def ctr(self, obj):
        return f"{(obj.clics / obj.impresiones * 100):.1f}%" if obj.impresiones else "—"
