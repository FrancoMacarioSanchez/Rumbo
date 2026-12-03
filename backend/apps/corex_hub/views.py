"""API que llama el CoreX Hub (contrato común /corex/v1/, ver docs/API_SAAS.md del Hub).

En Rumbo cada cuenta de usuario es un «tenant». Su identificador (schema_name) es `User.hub_ref`:
el Hub lo manda al dar de alta o lo toma de GET tenants/ al importar.
"""
from datetime import date, timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.db import connection
from django.db.models import Q
from django.utils import timezone
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.response import Response

from apps.accounts.models import Plan, User

from . import client
from . import db as corex_db
from .auth import HubTokenAuthentication, IsHub
from .metrics import daily

LIMIT_KEYS = ("viajes_activos", "miembros_por_viaje", "vuelos_mes", "almacenamiento_mb")
FLAG_KEYS = ("anuncios",)


def hub_view(methods):
    def deco(fn):
        fn = permission_classes([IsHub])(fn)
        fn = authentication_classes([HubTokenAuthentication])(fn)
        return api_view(methods)(fn)

    return deco


def error(msg, status):
    return Response({"error": msg}, status=status)


def _get(ref):
    return User.objects.filter(Q(hub_ref=ref) | Q(email__iexact=ref)).select_related("plan").first()


def _detail(user):
    data = client.tenant_payload(user)
    data["limites"] = {k: user.limite(k) for k in LIMIT_KEYS}
    data["limites"]["anuncios"] = user.con_anuncios
    data["uso"] = daily(user, timezone.localdate())
    data["ultimo_ingreso"] = user.last_login.isoformat() if user.last_login else None
    return data


def _plan_por_nombre(payload):
    nombre = ((payload.get("plan") or {}).get("nombre") or "").strip()
    if not nombre:
        return None, None
    plan = Plan.objects.filter(Q(nombre__iexact=nombre) | Q(codigo__iexact=nombre)).first()
    return nombre, plan


@hub_view(["GET"])
def health(request):
    with connection.cursor() as c:
        c.execute("SELECT 1")
    return Response(
        {
            "ok": True,
            "servicio": settings.COREX_SERVICE,
            "version": settings.APP_VERSION,
            "tenants": User.objects.filter(is_superuser=False).count(),
        }
    )


@hub_view(["GET", "POST"])
def tenants(request):
    if request.method == "GET":
        qs = User.objects.filter(is_superuser=False).select_related("plan").order_by("-date_joined")
        if request.query_params.get("plan"):
            qs = qs.filter(plan__nombre__iexact=request.query_params["plan"])
        return Response({"tenants": [client.tenant_payload(u) for u in qs[:5000]]})

    # Alta desde el Hub (idempotente). La persona después entra con Google usando ese mismo email.
    d = request.data
    admin = d.get("admin") or {}
    cliente = d.get("cliente") or {}
    email = (admin.get("email") or d.get("email") or cliente.get("email") or "").strip().lower()
    schema = (d.get("schema_name") or "").strip()[:40]
    if "@" not in email:
        return error("Falta el email de la cuenta (admin.email)", 400)
    nombre_plan, plan = _plan_por_nombre(d)
    if nombre_plan and not plan:
        return error(f"El plan «{nombre_plan}» no existe en {settings.APP_NAME}. Creá los planes Gratis y Plus.", 409)

    user = (User.objects.filter(hub_ref=schema).first() if schema else None) or User.objects.filter(email__iexact=email).first()
    if user and user.email.lower() != email:
        return error(f"El identificador {schema} ya pertenece a otra cuenta", 409)
    created = user is None
    if created:
        nombre = (admin.get("nombre") or d.get("nombre") or "").strip()
        first, _, last = nombre.partition(" ")
        user = User(email=email, username=email[:150], first_name=first[:150], last_name=last[:150], created_from_hub=True)
        user.set_unusable_password()
    if schema and user.hub_ref != schema and not User.objects.filter(hub_ref=schema).exclude(pk=user.pk).exists():
        user.hub_ref = schema  # el Hub identifica la cuenta con su schema_name
    if plan:
        user.plan = plan
    if isinstance(d.get("limites"), dict):
        user.limites = {k: d["limites"][k] for k in LIMIT_KEYS + FLAG_KEYS if k in d["limites"]}
    user.estado = User.Estado.ACTIVO
    user.save()

    advertencias = []
    if created:
        try:
            send_mail(
                f"Tu cuenta de {settings.APP_NAME} está lista",
                f"¡Hola! Ya podés entrar a {settings.PUBLIC_URL}/app/ con tu cuenta de Google ({email}) "
                "y empezar a organizar tu próximo viaje en grupo.",
                None,
                [email],
            )
        except Exception as exc:  # noqa: BLE001
            advertencias.append(f"No se pudo mandar el email de bienvenida: {exc}")
    data = _detail(user)
    data["link_ingreso"] = f"{settings.PUBLIC_URL}/app/login"
    if advertencias:
        data["advertencias"] = advertencias
    return Response(data, status=201 if created else 200)


@hub_view(["GET"])
def tenant_detail(request, ref):
    user = _get(ref)
    if not user:
        return error("Cuenta desconocida", 404)
    return Response(_detail(user))


@hub_view(["GET"])
def tenant_metricas(request, ref):
    user = _get(ref)
    if not user:
        return error("Cuenta desconocida", 404)
    try:
        hasta = date.fromisoformat(request.query_params.get("hasta") or timezone.localdate().isoformat())
        desde = date.fromisoformat(request.query_params.get("desde") or (hasta - timedelta(days=29)).isoformat())
    except ValueError:
        return error("Fechas inválidas (AAAA-MM-DD)", 400)
    if desde > hasta or (hasta - desde).days > 92:
        return error("El rango máximo es de 92 días", 400)
    series = []
    d = desde
    while d <= hasta:
        series.append({"fecha": d.isoformat(), "metricas": daily(user, d)})
        d += timedelta(days=1)
    return Response({"tenant": user.hub_ref, "estado": user.estado, "series": series})


def _set_estado(user, estado, motivo=""):
    user.estado = estado
    user.motivo_estado = (motivo or "")[:200]
    user.save(update_fields=["estado", "motivo_estado"])
    client.send_estado(user)


@hub_view(["POST"])
def suspender(request, ref):
    user = _get(ref)
    if not user:
        return error("Cuenta desconocida", 404)
    # En Rumbo la cuenta es de una persona y sus viajes son compartidos: si deja de pagar un plan pago
    # no se la bloquea, vuelve al plan gratis (y el Hub, al reactivar, le manda de nuevo el plan pagado).
    gratis = Plan.default()
    if gratis and user.plan_id and user.plan_id != gratis.pk and not request.data.get("bloquear"):
        user.plan, user.limites = gratis, {}
        user.save(update_fields=["plan", "limites"])
        if user.estado != User.Estado.ACTIVO:
            _set_estado(user, User.Estado.ACTIVO)
        return Response({"ok": True, "estado": user.estado, "plan": gratis.nombre,
                         "advertencias": [f"La cuenta sigue activa con el plan {gratis.nombre}"]})
    _set_estado(user, User.Estado.SUSPENDIDO, request.data.get("motivo") or "Suspendida desde CoreX Hub")
    return Response({"ok": True, "estado": user.estado})


@hub_view(["POST"])
def reactivar(request, ref):
    user = _get(ref)
    if not user:
        return error("Cuenta desconocida", 404)
    _set_estado(user, User.Estado.ACTIVO)
    return Response({"ok": True, "estado": user.estado})


@hub_view(["POST"])
def cambiar_plan(request, ref):
    user = _get(ref)
    if not user:
        return error("Cuenta desconocida", 404)
    nombre_plan, plan = _plan_por_nombre(request.data)
    if nombre_plan and not plan:
        return error(f"El plan «{nombre_plan}» no existe en {settings.APP_NAME}", 409)
    if plan:
        user.plan = plan
    limites = request.data.get("limites")
    if isinstance(limites, dict):
        user.limites = {k: limites[k] for k in LIMIT_KEYS + FLAG_KEYS if k in limites}
    user.save(update_fields=["plan", "limites"])
    advertencias = []
    if not plan and not nombre_plan:
        advertencias.append("No vino plan: se mantiene el actual")
    return Response({"ok": True, **({"advertencias": advertencias} if advertencias else {})})

# ------------------------------------------------------- inspección de la base (y edición controlada)
# En Rumbo cada cuenta es un tenant: «tenant» = cada tabla filtrada por su vínculo con la cuenta
# (viajes que organiza, sus eventos, gastos…). Ver apps/corex_hub/db.py.
# GET db/<tabla>/ filas · POST crear · GET db/<tabla>/<pk>/ fila · POST editar o borrar (accion=borrar).
# La escritura necesita COREX_DB_EDITABLE = True en settings.
def _db_apagada():
    return None if corex_db.habilitado() else error("La inspección de la base está apagada en este SaaS", 404)


def _alcance(ref):
    if ref is None:
        return (lambda m: m._default_manager.all()), None
    user = _get(ref)
    return (corex_db.filtro_por_relacion(user), None) if user else (None, error("Cuenta inexistente", 404))


@hub_view(["GET"])
def db_general(request):
    return _db_apagada() or Response({"alcance": "general", "editable": corex_db.escritura_habilitada(),
                                      "tablas": corex_db.resumen(corex_db.modelos())})


@hub_view(["GET"])
def db_tenant(request, ref):
    err = _db_apagada()
    if err:
        return err
    filtro, err = _alcance(ref)
    if err:
        return err
    return Response({"alcance": "tenant", "tenant": ref, "editable": corex_db.escritura_habilitada(),
                     "tablas": corex_db.resumen(corex_db.modelos(), filtro)})


def _tabla(request, tabla, ref=None, pk=None):
    err = _db_apagada()
    if err:
        return err
    filtro, err = _alcance(ref)
    if err:
        return err
    modelo = corex_db.buscar(tabla, corex_db.modelos())
    qs = filtro(modelo) if modelo else None
    if qs is None:
        return error("Tabla inexistente" + (" o sin datos de la cuenta" if ref else ""), 404)
    datos = request.data if request.method == "POST" else None
    if pk is not None:
        cuerpo, status = corex_db.atender(request.method, datos, modelo, qs, pk=pk)
        return Response(cuerpo, status=status)
    if request.method == "POST":
        cuerpo, status = corex_db.atender("POST", datos, modelo, qs, iniciales=corex_db.valores_iniciales(filtro, modelo))
        return Response(cuerpo, status=status)
    cuerpo = corex_db.filas(modelo, qs, request.query_params)
    return Response({**cuerpo, "tenant": ref} if ref else cuerpo)


@hub_view(["GET", "POST"])
def db_general_tabla(request, tabla):
    return _tabla(request, tabla)


@hub_view(["GET", "POST"])
def db_general_fila(request, tabla, pk):
    return _tabla(request, tabla, pk=pk)


@hub_view(["GET", "POST"])
def db_tenant_tabla(request, ref, tabla):
    return _tabla(request, tabla, ref=ref)


@hub_view(["GET", "POST"])
def db_tenant_fila(request, ref, tabla, pk):
    return _tabla(request, tabla, ref=ref, pk=pk)


def hub_exception_handler(exc, context):
    """En /corex/ los errores salen como {"error": "..."} (contrato del Hub); en el resto, como siempre en DRF."""
    from rest_framework.views import exception_handler

    resp = exception_handler(exc, context)
    req = context.get("request")
    if resp is not None and req is not None and req.path.startswith("/corex/") and isinstance(resp.data, dict) and "detail" in resp.data:
        resp.data = {"error": str(resp.data["detail"])}
    return resp
