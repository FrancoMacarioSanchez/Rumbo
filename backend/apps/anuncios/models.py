"""Anuncios propios (vendidos por CoreX a hoteles, excursiones, seguros de viaje…).

Reglas para que no molesten: como máximo uno por pantalla, siempre marcado como «Anuncio», nunca en ventanas
emergentes ni dentro de vuelos o gastos, y cada persona lo puede ocultar. Se muestran solo en viajes cuyo
organizador está en un plan con anuncios. No se comparte ningún dato personal con el anunciante: la segmentación
es por contexto (destino del viaje), no por persona.
"""
from django.db import models
from django.utils import timezone


class Anuncio(models.Model):
    class Ubicacion(models.TextChoices):
        TODAS = "todas", "Cualquier pantalla"
        RESUMEN = "resumen", "Resumen del viaje"
        ITINERARIO = "itinerario", "Itinerario"
        IDEAS = "ideas", "Ideas"
        LISTAS = "listas", "Listas"

    anunciante = models.CharField(max_length=120)
    titulo = models.CharField(max_length=80)
    texto = models.CharField(max_length=160, blank=True)
    imagen = models.ImageField(upload_to="anuncios/", blank=True)
    url = models.URLField(max_length=500)
    boton = models.CharField(max_length=30, default="Ver más")
    ubicacion = models.CharField(max_length=12, choices=Ubicacion.choices, default=Ubicacion.TODAS)
    destinos = models.CharField(max_length=300, blank=True, help_text="Palabras separadas por coma (bariloche, mendoza…). Vacío = cualquier destino")
    peso = models.PositiveSmallIntegerField(default=1, help_text="Más peso = sale más seguido")
    activo = models.BooleanField(default=True)
    desde = models.DateField(null=True, blank=True)
    hasta = models.DateField(null=True, blank=True)
    impresiones = models.PositiveIntegerField(default=0, editable=False)
    clics = models.PositiveIntegerField(default=0, editable=False)
    creado = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-activo", "-creado"]

    def __str__(self):
        return f"{self.anunciante} · {self.titulo}"

    def vigente(self, hoy=None):
        hoy = hoy or timezone.localdate()
        return self.activo and (not self.desde or self.desde <= hoy) and (not self.hasta or self.hasta >= hoy)

    def aplica_a(self, destino):
        claves = [c.strip().lower() for c in self.destinos.split(",") if c.strip()]
        return not claves or any(c in (destino or "").lower() for c in claves)
