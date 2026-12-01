import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { api } from '../lib/api'
import { useTrip } from '../pages/trip/TripLayout'
import { useAuth } from '../lib/auth'

const KEY = 'rumbo_ads_hidden_until'

let adsenseLoaded = false
function loadAdSense(client) {
  if (adsenseLoaded) return
  adsenseLoaded = true
  window.adsbygoogle = window.adsbygoogle || []
  // Anuncios no personalizados: se eligen por el contenido, no por el perfil de la persona
  window.adsbygoogle.requestNonPersonalizedAds = 1
  const s = document.createElement('script')
  s.async = true
  s.crossOrigin = 'anonymous'
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`
  document.head.appendChild(s)
}

/** Bloque de Google AdSense. En una PWA cada bloque nuevo se pide una sola vez al montarse. */
function AdSenseUnit({ client, slot, onEmpty }) {
  const ref = useRef(null)
  const emptyRef = useRef(onEmpty)
  emptyRef.current = onEmpty
  useEffect(() => {
    const onEmpty = () => emptyRef.current?.()
    loadAdSense(client)
    try {
      ;(window.adsbygoogle = window.adsbygoogle || []).push({})
    } catch {
      onEmpty()
    }
    // Si Google no tiene anuncio para mostrar, ocultamos el recuadro
    const ins = ref.current
    const obs = new MutationObserver(() => {
      if (ins?.getAttribute('data-ad-status') === 'unfilled') onEmpty()
    })
    if (ins) obs.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] })
    return () => obs.disconnect()
  }, [client, slot])
  return (
    <ins ref={ref} className="adsbygoogle" style={{ display: 'block', minHeight: 90 }}
      data-ad-client={client} data-ad-slot={slot} data-ad-format="horizontal" data-full-width-responsive="true" />
  )
}

function hiddenToday() {
  try {
    return Number(localStorage.getItem(KEY) || 0) > Date.now()
  } catch {
    return false
  }
}

/**
 * Anuncio discreto del plan Gratis: uno por pantalla, siempre marcado, sin ventanas emergentes,
 * y se puede ocultar hasta mañana. No se muestra si quien organiza el viaje tiene un plan sin anuncios.
 */
export default function AdCard({ ubicacion, className = '' }) {
  const { trip } = useTrip()
  const { config } = useAuth()
  const [ad, setAd] = useState(undefined) // undefined = cargando, null = no hay anuncio propio
  const [googleEmpty, setGoogleEmpty] = useState(false)
  const [hidden, setHidden] = useState(hiddenToday)

  useEffect(() => {
    if (!trip.ads || hidden) return
    let alive = true
    api.get(`anuncios/?trip=${trip.id}&ubicacion=${ubicacion}`).then((a) => alive && setAd(a)).catch(() => {})
    return () => {
      alive = false
    }
  }, [trip.id, trip.ads, ubicacion, hidden])

  if (!trip.ads || hidden || ad === undefined) return null

  const hide = () => {
    const tomorrow = new Date()
    tomorrow.setHours(24, 0, 0, 0)
    try {
      localStorage.setItem(KEY, String(tomorrow.getTime()))
    } catch {}
    setHidden(true)
  }

  // Sin anuncio propio para este viaje: si AdSense está configurado, usamos un bloque de Google
  if (!ad) {
    if (!config?.adsense || googleEmpty) return null
    return (
      <aside className={`ad-card ad-google ${className}`} aria-label="Anuncio">
        <span className="ad-meta" style={{ padding: '10px 12px 0' }}>Anuncio</span>
        <div style={{ padding: '4px 12px 12px' }}>
          <AdSenseUnit client={config.adsense.client} slot={config.adsense.slot} onEmpty={() => setGoogleEmpty(true)} />
        </div>
        <button className="ad-x" onClick={hide} aria-label="Ocultar anuncios hasta mañana" title="Ocultar hasta mañana">
          <X size={14} />
        </button>
      </aside>
    )
  }

  return (
    <aside className={`ad-card ${className}`} aria-label={`Anuncio de ${ad.anunciante}`}>
      <a href={ad.url} target="_blank" rel="noopener sponsored" className="ad-link">
        {ad.imagen ? <img src={ad.imagen} alt="" className="ad-img" /> : <span className="ad-img ad-ph">{ad.anunciante.slice(0, 1)}</span>}
        <span className="grow" style={{ minWidth: 0 }}>
          <span className="ad-meta">Anuncio · {ad.anunciante}</span>
          <span className="ad-title">{ad.titulo}</span>
          {ad.texto && <span className="ad-text">{ad.texto}</span>}
        </span>
        <span className="ad-cta">{ad.boton}</span>
      </a>
      <button className="ad-x" onClick={hide} aria-label="Ocultar anuncios hasta mañana" title="Ocultar hasta mañana">
        <X size={14} />
      </button>
    </aside>
  )
}
