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
    # Inspección de la base de solo lectura (panel dev del Hub)
    path("db/", views.db_general),
    path("db/<str:tabla>/", views.db_general_tabla),
    path("db/<str:tabla>/<str:pk>/", views.db_general_fila),
    path("tenants/<str:ref>/db/", views.db_tenant),
    path("tenants/<str:ref>/db/<str:tabla>/", views.db_tenant_tabla),
    path("tenants/<str:ref>/db/<str:tabla>/<str:pk>/", views.db_tenant_fila),
]
