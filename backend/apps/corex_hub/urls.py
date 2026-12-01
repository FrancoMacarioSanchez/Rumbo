from django.urls import path

from . import views

urlpatterns = [
    path("health/", views.health),
    path("tenants/", views.tenants),
    path("tenants/<str:ref>/", views.tenant_detail),
    path("tenants/<str:ref>/metricas/", views.tenant_metricas),
    path("tenants/<str:ref>/suspender/", views.suspender),
    path("tenants/<str:ref>/reactivar/", views.reactivar),
    path("tenants/<str:ref>/plan/", views.cambiar_plan),
]
