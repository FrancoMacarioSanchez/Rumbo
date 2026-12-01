from django.urls import path

from . import views

urlpatterns = [
    path("flights/preview/", views.preview),
    path("flights/status/", views.status),
]
