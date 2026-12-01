import secrets

from django.db import models


def nuevo_codigo():
    return "RB-" + secrets.token_hex(3).upper()


class Solicitud(models.Model):
    """Pedidos hechos con el botón de arrepentimiento, el botón de baja o el de borrar la cuenta (sin iniciar sesión)."""

    class Tipo(models.TextChoices):
        ARREPENTIMIENTO = "arrepentimiento", "Arrepentimiento de la compra"
        BAJA = "baja", "Baja del plan Plus"
        BORRAR = "borrar", "Borrar mi cuenta y mis datos"

    tipo = models.CharField(max_length=16, choices=Tipo.choices)
    codigo = models.CharField(max_length=12, unique=True, default=nuevo_codigo, editable=False)
    nombre = models.CharField(max_length=120)
    email = models.EmailField(help_text="El de la cuenta de Google con la que entra a Rumbo")
    detalle = models.TextField(blank=True)
    creada = models.DateTimeField(auto_now_add=True)
    atendida = models.BooleanField(default=False)
    respuesta = models.TextField(blank=True)
    ticket_hub = models.PositiveIntegerField(null=True, blank=True, editable=False, help_text="Número del ticket en el CoreX Hub")

    class Meta:
        ordering = ["atendida", "-creada"]
        verbose_name = "solicitud"
        verbose_name_plural = "solicitudes"

    def __str__(self):
        return f"{self.codigo} · {self.get_tipo_display()} · {self.email}"
