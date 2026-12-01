from django.urls import path
from django.views.generic import RedirectView

from . import views

urlpatterns = [
    path("terminos/", views.terminos, name="terminos"),
    path("privacidad/", views.privacidad, name="privacidad"),
    path("arrepentimiento/", views.solicitud, {"tipo": "arrepentimiento"}, name="arrepentimiento"),
    path("baja/", views.solicitud, {"tipo": "baja"}, name="baja"),
    path("borrar-cuenta/", views.solicitud, {"tipo": "borrar"}, name="borrar_cuenta"),
    path("terminos", RedirectView.as_view(url="/terminos/")),
]
