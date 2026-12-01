from django.urls import path

from . import views

urlpatterns = [
    path("anuncios/", views.anuncio_para),
    path("anuncios/<int:pk>/ir/", views.ir),
]
