from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.shortcuts import redirect, render
from django.views.static import serve

from django.http import Http404, HttpResponse

from apps.accounts.pwa import pwa_view
from apps.accounts.views import crawler_login



def landing(request):
    """Landing pública; quien ya tiene sesión va directo a la app."""
    if request.user.is_authenticated and "ver" not in request.GET:
        return redirect("/app/")
    from apps.corex_hub.planes import planes_hub

    return render(request, "landing.html", {
        "meta_pixel_id": "" if settings.DEBUG else settings.META_PIXEL_ID,
        "planes_hub": planes_hub(),
    })


def ads_txt(request):
    """ads.txt que pide AdSense para autorizar al dominio a mostrar sus anuncios."""
    if not settings.ADSENSE_CLIENT:
        raise Http404()
    pub = settings.ADSENSE_CLIENT.replace("ca-", "")
    return HttpResponse(f"google.com, {pub}, DIRECT, f08c47fec0942fa0\n", content_type="text/plain")


admin.site.site_header = f"{settings.APP_NAME} · CoreX"
admin.site.site_title = settings.APP_NAME

urlpatterns = [
    path("", landing, name="landing"),
    path("corex-admin/", admin.site.urls),
    path("ads.txt", ads_txt),
    path("accounts/crawler/", crawler_login),
    path("accounts/", include("allauth.urls")),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/", include("apps.trips.urls")),
    path("api/", include("apps.flights.urls")),
    path("api/", include("apps.anuncios.urls")),
    path("api/", include("apps.meta_ads.urls")),
    path("", include("apps.legal.urls")),
    path("corex/v1/", include("apps.corex_hub.urls")),
    re_path(r"^app(?:/(?P<path>.*))?$", pwa_view, name="pwa"),
]

if settings.DEBUG:
    urlpatterns += [re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT})]
