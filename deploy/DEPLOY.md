# Subir Rumbo a enrumbo.com.ar (VPS Hostinger)

Rumbo corre como **servicio propio** (`rumbo`), con su base y su carpeta `/opt/rumbo`.
No toca `corexit-web` (Hub) ni `corexit-retail`. Nginx decide por dominio.

Archivos de esta carpeta:

| Archivo | Va en el VPS |
|---|---|
| `env.production.example` | `/opt/rumbo/backend/.env` (completado) |
| `nginx/enrumbo.conf` | `/etc/nginx/sites-available/enrumbo.conf` |
| `systemd/rumbo.service` | `/etc/systemd/system/rumbo.service` |
| `cron/rumbo.cron` | `crontab -e` del usuario `deploy` |
| `deploy.sh` | se corre en cada actualización |
| `backup.sh` | lo corre el cron todos los días 04:30 |

---

## 0. Antes de empezar (fuera del servidor)

1. **DNS.** NIC.ar no carga registros A: solo delega a servidores DNS.
   Opción simple: Cloudflare gratis → agregar `enrumbo.com.ar` → crear
   `A  enrumbo.com.ar → 177.7.60.4` y `A  www → 177.7.60.4` (nube **gris**, "solo DNS", para que certbot funcione)
   → en NIC.ar, Delegaciones, poner los 2 nameservers que te da Cloudflare.
   (Si `corexit.com.ar` ya está en algún DNS, usá el mismo.) Puede tardar unas horas.
   Verificar: `nslookup enrumbo.com.ar` → 177.7.60.4.
2. **Repositorio git** (GitHub privado) con el proyecto subido. Ver "Git" al final.
3. **Google Cloud → Credenciales → tu cliente OAuth**: agregar
   `https://enrumbo.com.ar/accounts/google/login/callback/` en URIs de redirección y
   `https://enrumbo.com.ar` en orígenes autorizados.
   **Pantalla de consentimiento**: dominio autorizado `enrumbo.com.ar`, página principal
   `https://enrumbo.com.ar/`, privacidad `https://enrumbo.com.ar/privacidad/`,
   términos `https://enrumbo.com.ar/terminos/` → **Publicar app** (pasar a Producción).
4. Una casilla de mail para `no-reply@enrumbo.com.ar` (o usar una existente) con sus datos SMTP.

## 1. Instalación (una sola vez)

```bash
ssh deploy@177.7.60.4

# paquetes (si faltan)
sudo apt update
sudo apt install -y python3-venv python3-dev postgresql nginx certbot python3-certbot-nginx
node -v || { curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs; }

# base de datos propia
sudo -u postgres psql -c "CREATE USER rumbo WITH PASSWORD 'ELEGI-UNA-PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE rumbo OWNER rumbo;"

# código
sudo mkdir -p /opt/rumbo && sudo chown deploy:www-data /opt/rumbo
git clone git@github.com:<usuario>/rumbo.git /opt/rumbo     # o https con token
mkdir -p /opt/rumbo/logs /opt/rumbo/backups /opt/rumbo/backend/media
chmod 750 /opt/rumbo/backend/media

# .env
cp /opt/rumbo/deploy/env.production.example /opt/rumbo/backend/.env
nano /opt/rumbo/backend/.env          # completar todo lo que tiene <>
chmod 600 /opt/rumbo/backend/.env

# servicio
sudo cp /opt/rumbo/deploy/systemd/rumbo.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable rumbo

# primera puesta (instala, compila, migra, arranca)
bash /opt/rumbo/deploy/deploy.sh
cd /opt/rumbo/backend
.venv/bin/python manage.py seed_planes
.venv/bin/python manage.py createsuperuser

# nginx + https
sudo cp /opt/rumbo/deploy/nginx/enrumbo.conf /etc/nginx/sites-available/
sudo ln -s /etc/nginx/sites-available/enrumbo.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d enrumbo.com.ar -d www.enrumbo.com.ar

# cron
crontab -e        # pegar el contenido de deploy/cron/rumbo.cron
```

`deploy.sh` usa `sudo systemctl restart rumbo`: para que no pida contraseña,
`sudo visudo -f /etc/sudoers.d/rumbo` y agregar:
`deploy ALL=(root) NOPASSWD: /bin/systemctl restart rumbo`

Nginx necesita leer `staticfiles/` y `media/anuncios/`: el grupo `www-data` de `/opt/rumbo`
alcanza; si da 403, `sudo chmod -R g+rX /opt/rumbo/backend/staticfiles /opt/rumbo/backend/media/anuncios`.

## 2. Actualizar (cada vez que cambies algo)

En tu PC: `git push`. En el VPS: `bash /opt/rumbo/deploy/deploy.sh`.

## 3. Verificar después de subir

- `https://enrumbo.com.ar/` → landing; `/terminos/` y `/privacidad/` sin el aviso amarillo de datos faltantes.
- Ingresar con Google desde el celu (y desde otra cuenta que no sea de prueba).
- Crear un viaje, agregar un vuelo real → se completan horarios.
- `https://enrumbo.com.ar/ads.txt` responde.
- Formulario `/baja/` de prueba → llega el mail con el código `RB-…`.
- Instalar la PWA en Android e iPhone y abrirla en modo avión.
- `sudo journalctl -u rumbo -n 50` sin errores; `tail /opt/rumbo/logs/flights.log`.
- Al día siguiente: hay archivos en `/opt/rumbo/backups/`. Copiarlos fuera del VPS de vez en cuando.

## Git

En tu PC, desde la carpeta `rumbo` (la que tiene `backend/` y `frontend/`):

```powershell
git init
git add .
git status          # confirmar que NO aparecen .env, db.sqlite3, .venv ni node_modules
git commit -m "Rumbo 1.0"
git branch -M main
git remote add origin https://github.com/<usuario>/rumbo.git
git push -u origin main
```
