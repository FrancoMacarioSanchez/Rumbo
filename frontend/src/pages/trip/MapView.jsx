import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { Map as MapIcon } from 'lucide-react'
import { api } from '../../lib/api'
import { IDEA_CATS, KINDS } from '../../lib/constants'
import { EventDetail } from '../../components/events'
import { Empty, Skeleton, useAsync } from '../../components/ui'
import { useTrip } from './TripLayout'
import { useAuth } from '../../lib/auth'

const COLORS = { flight: '#2f80ed', lodging: '#8b5cf6', transport: '#f2994a', activity: '#ff6b4a', food: '#e0457b', other: '#16a085', idea: '#f2c94c' }

function pinIcon(color, emoji) {
  return L.divIcon({
    className: '',
    html: `<div class="pin" style="background:${color}"><span>${emoji}</span></div>`,
    iconSize: [34, 34],
    iconAnchor: [6, 34],
    popupAnchor: [10, -30],
  })
}

/** Arco suave entre dos puntos (para que los vuelos se vean como vuelos) */
function arc(from, to, n = 32) {
  const [la1, lo1] = from
  const [la2, lo2] = to
  const dx = lo2 - lo1, dy = la2 - la1
  const dist = Math.sqrt(dx * dx + dy * dy)
  const pts = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const bulge = Math.sin(Math.PI * t) * dist * 0.15
    pts.push([la1 + dy * t + (-dx / (dist || 1)) * bulge, lo1 + dx * t + (dy / (dist || 1)) * bulge])
  }
  return pts
}

export default function MapView() {
  const { trip } = useTrip()
  const { data, loading } = useAsync(() => api.get(`trips/${trip.id}/map/`), [trip.id])
  const ref = useRef(null)
  const mapRef = useRef(null)
  const [open, setOpen] = useState(null)
  const { config } = useAuth()
  const tiles = {
    url: config?.map?.tiles || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: config?.map?.attribution || '&copy; OpenStreetMap',
  }

  useEffect(() => {
    if (!data || !ref.current || (!data.points.length && !data.center)) return
    const map = L.map(ref.current, { zoomControl: true, attributionControl: true })
    mapRef.current = map
    L.tileLayer(tiles.url, {
      maxZoom: 19,
      attribution: tiles.attribution,
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(map)

    const bounds = []
    for (const line of data.lines) {
      const color = COLORS[line.kind] || '#888'
      L.polyline(line.kind === 'flight' ? arc(line.from, line.to) : [line.from, line.to], {
        color, weight: 3, opacity: 0.85, dashArray: line.kind === 'flight' ? '6 8' : null,
      }).addTo(map)
    }
    const seen = new Set()
    for (const p of data.points) {
      const key = `${p.lat.toFixed(4)},${p.lng.toFixed(4)},${p.type}`
      if (seen.has(key)) continue
      seen.add(key)
      const isIdea = p.type === 'idea'
      const emoji = isIdea ? '💡' : p.type === 'airport' ? '✈️' : KINDS[p.kind]?.emoji || '📍'
      const m = L.marker([p.lat, p.lng], { icon: pinIcon(isIdea ? COLORS.idea : COLORS[p.kind] || '#888', emoji) }).addTo(map)
      const el = document.createElement('div')
      el.style.fontFamily = 'inherit'
      el.innerHTML = `<b></b><div style="color:#8a8f9c;font-size:12px"></div>`
      el.querySelector('b').textContent = p.label
      el.querySelector('div').textContent = isIdea ? `Idea · ${IDEA_CATS[p.kind]?.label || ''}` : p.sub || ''
      if (p.event) {
        const btn = document.createElement('button')
        btn.textContent = 'Ver detalle →'
        btn.style.cssText = 'margin-top:6px;border:0;background:none;padding:0;color:#f0475c;font-weight:700;cursor:pointer;font-family:inherit'
        btn.onclick = () => setOpen(p.event)
        el.appendChild(btn)
      }
      m.bindPopup(el)
      bounds.push([p.lat, p.lng])
    }
    if (bounds.length > 1) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 })
    else if (bounds.length === 1) map.setView(bounds[0], 13)
    else map.setView(data.center, 11)
    setTimeout(() => map.invalidateSize(), 200)
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [data])

  const empty = data && !data.points.length && !data.center

  return (
    <main className="page">
      <div className="row between">
        <h1>Mapa</h1>
        <div className="chips hide-mobile">
          {Object.entries(KINDS).map(([k, v]) => (
            <span key={k} className="chip"><span style={{ width: 10, height: 10, borderRadius: 5, background: COLORS[k] }} /> {v.label}</span>
          ))}
          <span className="chip"><span style={{ width: 10, height: 10, borderRadius: 5, background: COLORS.idea }} /> Ideas</span>
        </div>
      </div>
      {loading && !data ? (
        <Skeleton h={420} className="mt-16" />
      ) : empty ? (
        <div className="card mt-16">
          <Empty icon={MapIcon} title="Nada para mostrar todavía"
            text="Cuando carguen lugares con dirección (alojamientos, actividades, traslados) o vuelos, aparecen acá con sus rutas." />
        </div>
      ) : (
        <div className="map-wrap mt-16" ref={ref} />
      )}
      {open && <EventFromId id={open} onClose={() => setOpen(null)} />}
    </main>
  )
}

function EventFromId({ id, onClose }) {
  const { trip } = useTrip()
  const { data } = useAsync(() => api.get(`trips/${trip.id}/events/${id}/`), [id])
  if (!data) return null
  return <EventDetail event={data} onClose={onClose} />
}
