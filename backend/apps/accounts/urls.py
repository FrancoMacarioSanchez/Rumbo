from django.urls import path

from . import views

urlpatterns = [
    path("config/", views.config),
    path("me/", views.me),
    path("logout/", views.logout_view),
    path("dev-login/", views.dev_login),
]
