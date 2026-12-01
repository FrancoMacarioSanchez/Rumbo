import { useEffect, useRef, useState } from 'react'
import { MapPin, Check } from 'lucide-react'
import { api } from '../lib/api'

/** Campo de lugar con autocompletado (OpenStreetMap vía el backend). value = {name, address, lat, lng} */
export default function PlaceInput({ value, onChange, placeholder = 'Buscá un lugar o dirección' }) {
  const [text, setText] = useState(value?.name || '')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const timer = useRef()
  const wrap = useRef()

  useEffect(() => setText(value?.name || ''), [value?.name])

  useEffect(() => {
    const onDoc = (e) => wrap.current && !wrap.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const search = (q) => {
    clearTimeout(timer.current)
    if (q.trim().length < 3) {
      setResults([])
      return
    }
    timer.current = setTimeout(async () => {
      try {
        const r = await api.get(`geo/search/?q=${encodeURIComponent(q)}`)
        setResults(r || [])
        setActive(0)
        setOpen(true)
      } catch {
        setResults([])
      }
    }, 350)
  }

  const pick = (r) => {
    onChange({ name: r.name, address: r.address, lat: r.lat, lng: r.lng })
    setText(r.name)
    setOpen(false)
  }

  const onType = (e) => {
    const v = e.target.value
    setText(v)
    // Texto libre sin coordenadas hasta que elija una sugerencia
    onChange({ name: v, address: '', lat: null, lng: null })
    search(v)
  }

  const onKey = (e) => {
    if (!open || !results.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    if (e.key === 'Enter') { e.preventDefault(); pick(results[active]) }
  }

  return (
    <div className="ac" ref={wrap}>
      <div style={{ position: 'relative' }}>
        <input className="input" value={text} onChange={onType} onKeyDown={onKey} onFocus={() => results.length && setOpen(true)}
          placeholder={placeholder} style={{ paddingLeft: 40, paddingRight: 40 }} autoComplete="off" />
        <MapPin size={18} style={{ position: 'absolute', left: 13, top: 14, color: 'var(--muted)' }} />
        {value?.lat != null && <Check size={18} style={{ position: 'absolute', right: 13, top: 14, color: 'var(--green)' }} />}
      </div>
      {open && results.length > 0 && (
        <div className="ac-list">
          {results.map((r, i) => (
            <button type="button" key={`${r.lat},${r.lng},${i}`} className={i === active ? 'active' : ''} onMouseDown={(e) => { e.preventDefault(); pick(r) }}>
              <MapPin size={16} style={{ marginTop: 3, flex: 'none', color: 'var(--brand-2)' }} />
              <span className="grow">
                <span className="bold small" style={{ display: 'block' }}>{r.name}</span>
                <span className="tiny muted" style={{ display: 'block' }}>{r.address}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
