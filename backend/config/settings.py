"""Rumbo — planificador de viajes en grupo (CoreX)."""
import os
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def env(name, default=""):
    return os.environ.get(name, default)


def env_bool(name, default=False):
    return env(name, "1" if default else "0").strip().lower() in ("1", "true", "yes", "si", "sí")


def env_list(name, default=""):
    return [x.strip() for x in env(name, default).split(",") if x.strip()]


APP_NAME = env("APP_NAME", "Rumbo")
APP_VERSION = "1.0.0"
DEBUG = env_bool("DEBUG", False)
SECRET_KEY = env("SECRET_KEY") or ("dev-insecure-key" if DEBUG else "")
if not SECRET_KEY:
    raise RuntimeError("Definí SECRET_KEY en el .env")

ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "localhost,127.0.0.1")
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS")
PUBLIC_URL = env("PUBLIC_URL", "http://localhost:8083").rstrip("/")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "allauth",
    "allauth.account",
    "allauth.socialaccount",
    "allauth.socialaccount.providers.google",
    "apps.accounts",
    "apps.trips",
    "apps.flights",
    "apps.corex_hub",
    "apps.anuncios",
    "apps.legal",
    "apps.meta_ads",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "allauth.account.middleware.AccountMiddleware",
    "apps.accounts.middleware.SuspendedAccountMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# --- Base de datos ---
_db_url = env("DATABASE_URL")
if _db_url:
    _u = urlparse(_db_url)
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": _u.path.lstrip("/"),
            "USER": _u.username or "",
            "PASSWORD": _u.password or "",
            "HOST": _u.hostname or "",
            "PORT": str(_u.port or 5432),
            "CONN_MAX_AGE": 60,
        }
    }
else:
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
]

LANGUAGE_CODE = "es-ar"
TIME_ZONE = "America/Argentina/Buenos_Aires"
USE_I18N = True
USE_TZ = True

# --- Archivos ---
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"
PWA_DIST = BASE_DIR / "pwa_dist"
DATA_UPLOAD_MAX_MEMORY_SIZE = 25 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024
MAX_DOCUMENT_MB = 20

# --- Sesiones y cookies (la PWA usa sesión de Django, mismo origen) ---
SESSION_COOKIE_NAME = "rumbo_sessionid"
CSRF_COOKIE_NAME = "rumbo_csrftoken"
SESSION_COOKIE_AGE = 60 * 60 * 24 * 60  # 60 días: en viaje no queremos pedir login
SESSION_SAVE_EVERY_REQUEST = False
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_HTTPONLY = False  # la PWA lee el token para mandarlo en X-CSRFToken
if not DEBUG:
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_HSTS_SECONDS = 60 * 60 * 24 * 30
    SECURE_CONTENT_TYPE_NOSNIFF = True
# Los servidores de mapas (OpenStreetMap) exigen el Referer: sin esto bloquean los tiles con 403.
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"

# --- allauth: ingreso y registro con Google ---
AUTHENTICATION_BACKENDS = [
    "django.contrib.auth.backends.ModelBackend",
    "allauth.account.auth_backends.AuthenticationBackend",
]
LOGIN_URL = "/app/login"
LOGIN_REDIRECT_URL = "/app/"
ACCOUNT_LOGOUT_REDIRECT_URL = "/app/login"
ACCOUNT_LOGIN_METHODS = {"email"}
ACCOUNT_SIGNUP_FIELDS = ["email*"]
ACCOUNT_EMAIL_VERIFICATION = "none"
ACCOUNT_UNIQUE_EMAIL = True
ACCOUNT_DEFAULT_HTTP_PROTOCOL = "http" if DEBUG else "https"
ACCOUNT_ADAPTER = "apps.accounts.adapters.AccountAdapter"
SOCIALACCOUNT_ADAPTER = "apps.accounts.adapters.SocialAccountAdapter"
SOCIALACCOUNT_AUTO_SIGNUP = True  # el primer ingreso con Google crea la cuenta
SOCIALACCOUNT_EMAIL_AUTHENTICATION = True
SOCIALACCOUNT_EMAIL_AUTHENTICATION_AUTO_CONNECT = True
SOCIALACCOUNT_EMAIL_VERIFICATION = "none"
SOCIALACCOUNT_STORE_TOKENS = False
SOCIALACCOUNT_PROVIDERS = {
    "google": {
        "APPS": [
            {
                "client_id": env("GOOGLE_CLIENT_ID"),
                "secret": env("GOOGLE_CLIENT_SECRET"),
                "key": "",
            }
        ],
        "SCOPE": ["profile", "email"],
        "AUTH_PARAMS": {"access_type": "online", "prompt": "select_account"},
        "OAUTH_PKCE_ENABLED": True,
    }
}

# --- DRF ---
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.SessionAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": [
        "rest_framework.parsers.JSONParser",
        "rest_framework.parsers.MultiPartParser",
        "rest_framework.parsers.FormParser",
    ],
    "DEFAULT_THROTTLE_RATES": {"geo": "60/min"},
    "EXCEPTION_HANDLER": "apps.corex_hub.views.hub_exception_handler",
}

# --- Vuelos ---
AERODATABOX_KEY = env("AERODATABOX_KEY")
AERODATABOX_HOST = env("AERODATABOX_HOST", "aerodatabox.p.rapidapi.com")
AERODATABOX_BASE_URL = env("AERODATABOX_BASE_URL", "https://aerodatabox.p.rapidapi.com").rstrip("/")
FLIGHT_MANUAL_REFRESH_MINUTES = int(env("FLIGHT_MANUAL_REFRESH_MINUTES", "5") or 5)

# --- CoreX Hub ---
COREX_SERVICE = "rumbo"
COREX_AGENT_TOKEN = env("COREX_AGENT_TOKEN")
# Panel dev del Hub: permitir crear/editar/borrar filas de esta base (solo superusuarios del Hub). Apagado por defecto.
COREX_DB_EDITABLE = os.environ.get("COREX_DB_EDITABLE", "0").strip().lower() in ("1", "true", "yes", "si", "sí")
HUB_URL = env("HUB_URL").rstrip("/")
HUB_INGEST_TOKEN = env("HUB_INGEST_TOKEN")

# --- Google AdSense (opcional: si no hay anuncio propio para mostrar, sale uno de AdSense) ---
ADSENSE_CLIENT = env("ADSENSE_CLIENT", "ca-pub-4869483688453087")
ADSENSE_SLOT = env("ADSENSE_SLOT")  # id del bloque de anuncios

# --- Mapa ---
# Por defecto OpenStreetMap (sin key). Para mucho tráfico, poné la URL de MapTiler/Stadia con tu key.
MAP_TILES_URL = env("MAP_TILES_URL", "https://tile.openstreetmap.org/{z}/{x}/{y}.png")
MAP_TILES_ATTRIBUTION = env("MAP_TILES_ATTRIBUTION", "&copy; OpenStreetMap")
ADSENSE_CRAWLER_TOKEN = env("ADSENSE_CRAWLER_TOKEN")  # clave para el ingreso del robot de AdSense

# --- Meta (campañas de Facebook / Instagram): Pixel + Conversions API. Vacío = apagado ---
META_PIXEL_ID = env("META_PIXEL_ID")  # Administrador de eventos → Orígenes de datos → tu dataset/píxel
META_CAPI_TOKEN = env("META_CAPI_TOKEN")  # mismo lugar → Configuración → Generar token de acceso
META_TEST_EVENT_CODE = env("META_TEST_EVENT_CODE")  # solo para probar en «Probar eventos»; vacío en producción
META_GRAPH_VERSION = env("META_GRAPH_VERSION", "v26.0")

# --- Datos legales (aparecen en Términos, Privacidad y en los botones de arrepentimiento y baja) ---
LEGAL_RAZON_SOCIAL = env("LEGAL_RAZON_SOCIAL")
LEGAL_CUIT = env("LEGAL_CUIT")
LEGAL_DOMICILIO = env("LEGAL_DOMICILIO")
LEGAL_EMAIL = env("LEGAL_EMAIL")
# Adonde llegan las solicitudes de arrepentimiento, baja y borrado (además se abre un ticket en el Hub)
SOPORTE_EMAIL = env("SOPORTE_EMAIL", "soporterumbo@corexit.tech")
LEGAL_ACTUALIZADO = env("LEGAL_ACTUALIZADO", "29 de noviembre de 2026")

# --- Email ---
if env("EMAIL_HOST"):
    EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
    EMAIL_HOST = env("EMAIL_HOST")
    EMAIL_PORT = int(env("EMAIL_PORT", "587"))
    EMAIL_HOST_USER = env("EMAIL_HOST_USER")
    EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD")
    EMAIL_USE_TLS = True
else:
    EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", f"{APP_NAME} <no-reply@corexit.tech>")

# Errores 500 de producción por mail (ADMINS=mail1,mail2 en el .env)
ADMINS = [(e, e) for e in env_list("ADMINS")]
SERVER_EMAIL = DEFAULT_FROM_EMAIL

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {"require_debug_false": {"()": "django.utils.log.RequireDebugFalse"}},
    "handlers": {
        "console": {"class": "logging.StreamHandler"},
        "mail_admins": {"class": "django.utils.log.AdminEmailHandler", "level": "ERROR", "filters": ["require_debug_false"]},
    },
    "loggers": {
        "apps": {"handlers": ["console", "mail_admins"], "level": "INFO"},
        "django.request": {"handlers": ["console", "mail_admins"], "level": "ERROR", "propagate": False},
    },
}
