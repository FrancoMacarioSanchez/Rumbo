from django.urls import path

from . import views

urlpatterns = [
    path("meta/pendientes/", views.pendientes),
]
