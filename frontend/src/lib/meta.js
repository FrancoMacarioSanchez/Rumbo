// Pixel de Meta (campañas de Facebook / Instagram). Solo se carga si la persona aceptó las cookies de publicidad.
// Las conversiones (registro, crear viaje, sumarse) las registra el servidor por Conversions API y acá se repiten
// con el mismo eventID para que Meta las deduplique.
import { api } from './api'

export const CONSENT_COOKIE = 'rumbo_cookies' // 'todas' | 'necesarias'
const MAX_AGE = 180 * 24 * 3600

let cfg = null
let loaded = false

export function getConsent() {
  const m = document.cookie.match(new RegExp('(?:^|; )' + CONSENT_COOKIE + '=([^;]*)'))
  return m ? decodeURIComponent(m[1]) : ''
}

export function setConsent(value) {
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`
  if (value === 'todas') {
    initMeta(cfg)
    pageView()
  } else if (loaded) {
    // Para sacar el Pixel ya cargado hay que recargar; borramos sus cookies
    for (const c of ['_fbp', '_fbc']) document.cookie = `${c}=; Path=/; Max-Age=0; Domain=.${location.hostname.replace(/^www\./, '')}`
    location.reload()
  }
}

/** meta = config.meta del backend: { pixel_id, external_id } o null si está apagado. */
export function initMeta(meta) {
  cfg = meta || null
  if (!cfg?.pixel_id || loaded || getConsent() !== 'todas') return
  loaded = true
  /* eslint-disable */
  !(function (f, b, e, v, n, t, s) {
    if (f.fbq) return
    n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments) }
    if (!f._fbq) f._fbq = n
    n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []
    t = b.createElement(e); t.async = !0; t.src = v
    s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s)
  })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js')
  /* eslint-enable */
  window.fbq('init', cfg.pixel_id, cfg.external_id ? { external_id: cfg.external_id } : {})
}

export const metaActive = () => loaded

export function pageView() {
  if (loaded) window.fbq('track', 'PageView')
}

/** Repite en el navegador las conversiones que el servidor ya mandó (mismo eventID). */
export async function flushMeta() {
  if (!loaded) return
  try {
    const events = await api.post('meta/pendientes/')
    for (const e of events || []) {
      window.fbq(e.standard ? 'track' : 'trackCustom', e.name, e.data || {}, { eventID: e.id })
    }
  } catch {}
}
