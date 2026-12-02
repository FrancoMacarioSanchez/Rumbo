# Rumbo — planificador de viajes en grupo (CoreX)

> «Rumbo» es un nombre provisorio: se cambia con `APP_NAME` en el `.env` (y en `frontend/index.html` / `public/manifest.webmanifest`).

Un grupo de amigos o una familia organiza el viaje en conjunto: **vuelos con seguimiento en vivo** (horario, puerta de embarque, cinta de equipaje), itinerario por día, alojamientos, traslados y rutas, mapa, **ideas con votación**, **gastos compartidos** (quién le debe a quién), listas de equipaje y pendientes, documentos e info útil. Se entra y se registra **con Google**.

```
rumbo/
├── backend/            Django 5.2 + DRF + django-allauth (sesión, sin JWT)
│   ├── config/         settings, urls
│   └── apps/
│       ├── accounts/   Usuario (= cuenta / tenant del Hub), planes, login con Google, sirve la PWA en /app/
│       ├── trips/      Viajes, integrantes, itinerario, ideas, gastos, listas, documentos, info, novedades
│       ├── flights/    Cliente AeroDataBox, sincronización y refresco programado
│       └── corex_hub/  API /corex/v1/ para el CoreX Hub + envío de métricas
└── frontend/           PWA React + Vite (compila a backend/pwa_dist → Django la sirve en /app/)
```

## Landing pública

`backend/templates/landing.html` se sirve en `/` (quien ya tiene sesión va directo a `/app/`; con `/?ver` se ve igual). Es HTML + CSS + JS sin dependencias ni build:
diorama isométrico en vóxeles generado por código (isla con aeropuerto, hotel y cerro, avión que recorre la ruta), tablero de partidas con efecto split-flap y tres tarjetas 3D que se inclinan con el mouse o el dedo y se pueden usar (cambio de puerta con aviso, votación de una idea, división de una cuenta). Respeta «reducir movimiento» del sistema.
El precio de Plus dice «Pronto»: cambialo en la sección `#planes` cuando lo definas.

## Planes y anuncios

Dos planes (`python manage.py seed_planes` los crea y pasa a Plus las cuentas de los planes viejos Viajero/Familia):

| | Gratis | Plus |
|---|---|---|
| Viajes en marcha | 2 | sin límite |
| Personas por viaje | 8 | 30 |
| Vuelos en vivo por mes | 6 | 60 |
| Documentos | 200 MB | 5 GB |
| Anuncios | sí, discretos | no |

Los límites y los anuncios dependen del plan de **quien organiza** el viaje. En el Hub, crear los planes con los nombres **Gratis** y **Plus**; el Hub puede forzar `limites={"anuncios": false}` para una cuenta.

**Anuncios** (admin → Anuncios): anunciante, título, texto, imagen, link, pantalla (resumen, itinerario, ideas, listas o todas), palabras de destino para segmentar por contexto (por ejemplo `bariloche, patagonia`), vigencia y peso. Cuenta impresiones, clics y CTR. Reglas en la app: uno por pantalla como máximo, marcado «Anuncio · anunciante», nunca en ventanas emergentes ni en vuelos o gastos, y cada persona los oculta hasta el día siguiente. Al anunciante no se le pasa ningún dato personal.

### Google AdSense (opcional)

Si un viaje del plan Gratis no tiene anuncio propio para mostrar, aparece un bloque de AdSense en el mismo lugar y con las mismas reglas (marcado «Anuncio», se oculta hasta mañana, se esconde si Google no tiene anuncio). Se piden anuncios **no personalizados**. No carga con `DEBUG=1`.

1. Creá la cuenta en AdSense y agregá tu dominio (por ejemplo `enrumbo.com.ar`). Google revisa el sitio: la landing, los términos y la privacidad son públicos y le sirven para aprobarlo.
2. En el `.env`: `ADSENSE_CLIENT=ca-pub-…` (tu ID de editor) y reiniciá. `https://<dominio>/ads.txt` ya responde con la línea que pide Google.
3. En AdSense → Anuncios → Por bloque de anuncios, creá un bloque **de display** y copiá su `data-ad-slot` en `ADSENSE_SLOT`.
4. La app está detrás del login de Google y el robot de AdSense no puede usarlo. Definí `ADSENSE_CRAWLER_TOKEN` (una clave larga), entrá una vez a `https://<dominio>/accounts/crawler/?token=<clave>` para que se cree la cuenta del robot y corré `python manage.py demo_trip --email adsense-crawler@rumbo.local` para que tenga un viaje de ejemplo.
5. En AdSense → Cuenta → Acceso y autorización → Acceso del rastreador: URL restringida `https://<dominio>/app/`, URL de acceso `https://<dominio>/accounts/crawler/`, método GET, parámetro `token` con tu clave. Google pide verificar el dominio en Search Console.
6. No hagas clic en tus propios anuncios (Google lo prohíbe); para probar usá `DEBUG=1`, donde no se cargan.

### Publicidad de Rumbo en Facebook e Instagram (Meta)

Sirve para **hacer campañas** de Rumbo y medir qué funcionan. No muestra anuncios de Meta dentro de la app: Meta no le da anuncios a sitios web, así que esos espacios siguen siendo de los anuncios propios y AdSense.

- **Pixel** en la landing y en la app: `PageView` en cada pantalla.
- **Conversions API** desde el servidor (no la frenan los bloqueadores) y repetida por el Pixel con el mismo `eventID`, así Meta la cuenta una sola vez: `CompleteRegistration` (primer ingreso con Google), `CrearViaje` y `UnirseViaje` (personalizados).
- Solo se mide a quien tocó **Aceptar** en el aviso de cookies (cookie `rumbo_cookies=todas`). Se puede cambiar en Mi cuenta. Con `DEBUG=1`, sin `META_PIXEL_ID` o para cuentas `@rumbo.local` no sale nada hacia Meta. Email e id de cuenta viajan hasheados.
- La política de privacidad suma la sección de Meta sola cuando está configurado.

1. En [Meta Business](https://business.facebook.com) → Configuración del negocio → Seguridad de la marca → **Dominios**: agregá `enrumbo.com.ar` y verificalo con el registro TXT en el DNS.
2. **Administrador de eventos** → Conectar orígenes de datos → Web: creá el dataset/píxel y copiá el ID en `META_PIXEL_ID`.
3. En el mismo dataset → Configuración → API de conversiones → **Generar token de acceso** → `META_CAPI_TOKEN`. Reiniciá.
4. Para probar: poné el código de «Probar eventos» en `META_TEST_EVENT_CODE`, entrá a la landing, aceptá cookies, registrate con una cuenta nueva y creá un viaje. Tienen que verse los eventos del navegador y del servidor marcados como deduplicados. Después vaciá `META_TEST_EVENT_CODE`.
5. En el Administrador de eventos creá **conversiones personalizadas** con `CrearViaje` y `UnirseViaje` para optimizar las campañas.

## Legales y consumidor

- `/terminos/`, `/privacidad/` y los formularios sin login `/arrepentimiento/`, `/baja/` y `/borrar-cuenta/`. Cada pedido genera un **código de gestión** (`RB-XXXXXX`), le manda copia a la persona, avisa por mail a `SOPORTE_EMAIL` (por defecto `soporterumbo@corexit.tech`; respondiendo ese mail le contestás a la persona) y **abre un ticket en el CoreX Hub** (arrepentimiento urgente; baja y borrado alta). Si el Hub no responde, el cron `hub_tickets` lo reintenta cada 5 minutos. Se gestionan en admin → Solicitudes, donde figura el número de ticket.
- Los botones de arrepentimiento y de baja están en el pie de la landing, en Mi cuenta y en las páginas legales.
- Completar en el `.env`: `LEGAL_RAZON_SOCIAL`, `LEGAL_CUIT`, `LEGAL_DOMICILIO`, `LEGAL_EMAIL` (mientras falten, las páginas lo avisan arriba).
- Google pide las URL de privacidad y términos en la pantalla de consentimiento OAuth para publicar la app: usar `https://<dominio>/privacidad/` y `/terminos/`.
- En nginx servir públicamente solo `/media/anuncios/`; los documentos de los viajes (`/media/trips/`) se descargan únicamente por la API, que controla que seas integrante.
- Los textos legales son un borrador: conviene que los revise un abogado antes de lanzar.

## Identidad visual

Señalética de aeropuerto: cielo `#EEF3FB`, azul pista `#0F1F4B`, azul vuelo `#3563FF`, amarillo cartel `#FFC233`, menta `#14B88F`, coral `#FF5A67`. Títulos en Bricolage Grotesque, texto en Instrument Sans, códigos en JetBrains Mono.
Animaciones en la app (todas responden a lo que hace el usuario): entrada de cada pantalla, hojas con resorte y salida, barra inferior flotante con indicador, tilde que se dibuja, votos que saltan, montos que cuentan, puerta/cinta resaltadas como cartel. Se apagan con «reducir movimiento».

## Puesta en marcha (local)

Puerto **8083** (8000/8080/8081/8082 ya los usan Hub, FacturAR, GestionAR y EntrenAR). Postgres opcional en **5436**; sin `DATABASE_URL` usa SQLite.

```powershell
cd rumbo\backend
python -m venv .venv
.venv\Scripts\activate                  # Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                  # completar GOOGLE_CLIENT_ID / SECRET
# docker compose up -d                  # si querés PostgreSQL (y descomentá DATABASE_URL)

python manage.py migrate
python manage.py seed_planes            # Gratis / Plus
python manage.py createsuperuser        # admin en /corex-admin/
python manage.py runserver 0.0.0.0:8083
```

```bash
cd rumbo/frontend
npm install
npm run dev      # http://localhost:5173/app/  (proxy a Django en :8083)
npm run build    # compila en backend/pwa_dist → http://localhost:8083/app/
```

**Datos de ejemplo**: entrá una vez (con Google o con el ingreso de desarrollo que aparece con `DEBUG=1`) y corré
`python manage.py demo_trip --email tu@email.com` → crea «Bariloche con amigos» con vuelos, cabaña, ideas votadas, gastos, listas e info.

## Login con Google

1. [console.cloud.google.com](https://console.cloud.google.com) → APIs y servicios → **Pantalla de consentimiento OAuth** (tipo externo, scopes `email` y `profile`).
2. **Credenciales → Crear ID de cliente OAuth → Aplicación web**. URIs de redirección autorizados:
   - `http://localhost:8083/accounts/google/login/callback/`
   - `http://localhost:5173/accounts/google/login/callback/` (si usás `npm run dev`)
   - `https://<tu-dominio>/accounts/google/login/callback/` (producción)
3. Pegá el ID y el secreto en `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.

El primer ingreso crea la cuenta (registro = ingreso). El registro con email/contraseña está cerrado. La foto y el nombre salen de Google y la foto se actualiza en cada ingreso. La sesión dura 60 días (pensado para no pedir login en pleno viaje).

## Vuelos en vivo (AeroDataBox)

1. Suscribite a **AeroDataBox** en RapidAPI (tiene plan gratis chico) y copiá la key en `AERODATABOX_KEY`.
2. Al agregar un vuelo se pone **número + fecha**; «Buscar vuelo» muestra la ruta antes de guardar. Al guardar se completan aerolínea, aeropuertos, horarios programados/estimados/reales, terminal, puerta, mostrador de check-in y cinta de equipaje.
3. Cron cada 5 minutos: `python manage.py refresh_flights`. Consulta según cercanía para cuidar el cupo: cada 24 h (>3 días), 8 h, 2 h, 30 min y **cada 10 min** en las últimas 2 horas y mientras vuela. Deja de consultar al aterrizar.
4. Cada cambio de **puerta, terminal, cinta, estado u horario (≥10 min)** queda en «Novedades» del viaje, destacado.
5. Botón «Actualizar» manual (máx. una vez cada `FLIGHT_MANUAL_REFRESH_MINUTES` por vuelo).
6. Sin key, los vuelos se cargan a mano (horarios, IATA, terminal, puerta, cinta).

Límite de plan: `vuelos_mes` cuenta **vuelos nuevos con seguimiento** del organizador del viaje (las actualizaciones no cuentan). Todas las consultas quedan en admin → Flight lookups (para ver el costo real de la API).

## Qué incluye

- **Viajes**: portada con color y emoji, cuenta regresiva / «día 3 de 6», moneda y zona horaria del destino, archivar.
- **Grupo**: invitación por link (compartir nativo en el celular), entrar como «editar» o «solo ver», integrantes **sin cuenta** (chicos, abuelos) que cuentan para gastos, listas y asientos; transferir organizador; salir del viaje.
- **Itinerario** por día con línea de tiempo: vuelos (tarjeta de embarque), alojamiento (check-in/out y «duermen en…» los días intermedios), traslados con modo y origen → destino, actividades, comidas. Cada evento: lugar con buscador (OpenStreetMap) y «Cómo llegar», código de reserva copiable, teléfono, link, costo, quiénes van, notas, archivos adjuntos, **hora local del lugar**. Asientos por persona en cada vuelo.
- **Mapa** (Leaflet + OSM) con todos los puntos, arcos de vuelos, líneas de traslados e ideas.
- **Ideas**: categorías, votar 👍/👎, ranking, aprobar/descartar, **pasar al itinerario** en un toque.
- **Gastos**: varias monedas, dividir en partes iguales / montos / proporciones (una pareja = 2), saldos, **sugerencia de pagos mínimos** y «Pagado» para registrarlos, gasto por categoría.
- **Listas**: equipaje, pendientes, documentación o compartidas; asignar quién lleva cada cosa; sugerencias; listas personales (solo las ve su dueño).
- **Documentos**: PDFs e imágenes (hasta 20 MB c/u), vinculables a un evento.
- **Info útil**: contactos, emergencias, Wi-Fi, plata, salud; fijables en el resumen.
- **Novedades**: feed de todo lo que hace el grupo y los cambios de los vuelos.
- **PWA**: instalable, abre **sin señal** con lo último que vio (útil en el aeropuerto o el avión); al cerrar sesión se borra lo guardado.

Permisos: organizador (todo + borrar viaje y cambiar permisos) · editor (cargar y editar) · solo ver (ve todo, vota ideas y tilda lo que le asignaron).

## CoreX Hub

Rumbo no usa django-tenants (es una app de consumo): **cada cuenta de usuario es un «tenant»** para el Hub, con su plan y límites. Implementa el contrato común `/corex/v1/` (token `COREX_AGENT_TOKEN`):

```
GET  health/
GET  tenants/                          todas las cuentas (?plan=Viajero)
POST tenants/   {"email","nombre","plan":{"nombre"}}    alta idempotente por email → 201/200; la persona entra con Google con ese email
GET  tenants/<ref>/                    ref = hub_ref (ej. u3f9a…) o email
GET  tenants/<ref>/metricas/?desde&hasta
POST tenants/<ref>/suspender/  {"motivo"}     → la cuenta queda en solo lectura
POST tenants/<ref>/reactivar/
POST tenants/<ref>/plan/  {"plan":{"nombre"}, "limites":{"viajes_activos","miembros_por_viaje","vuelos_mes","almacenamiento_mb"}}
```

En el Hub: `python manage.py corex_setup rumbo --api-url https://<dominio>/corex/v1/ --api-token <COREX_AGENT_TOKEN>` y crear los planes **Gratis / Plus** con el mismo nombre. Métricas por cuenta y día: `viajes_activos`, `viajes_total`, `integrantes`, `almacenamiento_mb` (nivel) y `viajes_creados`, `eventos_creados`, `gastos_cargados`, `vuelos_seguidos`, `consultas_vuelos` (contadores). Envío: `python manage.py hub_sync` (cron cada hora; `--ping` para probar).

⚠️ El formato del POST a `/api/v1/metricas/` y `/api/v1/tenants/estado/` está en `apps/corex_hub/client.py` (`servicio`, `tenant`, `fecha`, `metricas`). Verificalo contra `docs/API_SAAS.md` del Hub antes de activarlo: no tenía el código del Hub a mano.

## Producción (VPS Hostinger)

Dominio: **enrumbo.com.ar**, en el mismo VPS que corexit.tech, como servicio propio `rumbo`
(no tocar `corexit-web` ni `corexit-retail`). Paso a paso, archivos de nginx/systemd/cron,
`.env` de producción, script de actualización y backups: **[`deploy/DEPLOY.md`](deploy/DEPLOY.md)**.

## Notas

- La búsqueda de lugares usa Nominatim (OpenStreetMap) desde el backend con caché de 7 días y límite de 60/min por usuario; para mucho tráfico conviene pasar a un proveedor pago.
- Ideas para después: notificaciones push de cambios de puerta, conversión de monedas en gastos, exportar itinerario a Google Calendar / PDF.
#   R u m b o 
 
 