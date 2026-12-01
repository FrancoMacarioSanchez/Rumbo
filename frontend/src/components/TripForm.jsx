import { useState } from 'react'
import { api } from '../lib/api'
import { COVERS, CURRENCIES, TRIP_EMOJIS } from '../lib/constants'
import { BROWSER_TZ, COMMON_TZ, tzLabel } from '../lib/dates'
import PlaceInput from './PlaceInput'
import { Field, Modal, useUi } from './ui'

export default function TripForm({ trip, onClose, onSaved }) {
  const { toast } = useUi()
  const [f, setF] = useState(() => ({
    name: trip?.name || '',
    description: trip?.description || '',
    destination: { name: trip?.destination || '', lat: trip?.dest_lat ?? null, lng: trip?.dest_lng ?? null },
    emoji: trip?.emoji || '✈️',
    cover: trip?.cover || COVERS[Math.floor(Math.random() * COVERS.length)],
    start_date: trip?.start_date || '',
    end_date: trip?.end_date || '',
    timezone: trip?.timezone || BROWSER_TZ || 'America/Argentina/Buenos_Aires',
    currency: trip?.currency || 'ARS',
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v?.target ? v.target.value : v }))
  const tzs = COMMON_TZ.includes(f.timezone) ? COMMON_TZ : [f.timezone, ...COMMON_TZ]

  const submit = async (e) => {
    e?.preventDefault()
    setSaving(true)
    setError('')
    const body = {
      ...f,
      destination: f.destination.name || '',
      dest_lat: f.destination.lat,
      dest_lng: f.destination.lng,
      start_date: f.start_date || null,
      end_date: f.end_date || null,
    }
    try {
      const saved = trip ? await api.patch(`trips/${trip.id}/`, body) : await api.post('trips/', body)
      toast(trip ? 'Viaje actualizado' : '¡Viaje creado! 🎉', 'ok')
      onSaved(saved)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={trip ? 'Editar viaje' : 'Nuevo viaje'} onClose={onClose}
      footer={<button className="btn primary block" onClick={submit} disabled={saving || !f.name.trim()}>{saving ? 'Guardando…' : trip ? 'Guardar cambios' : 'Crear viaje'}</button>}>
      <form className="col gap-16" onSubmit={submit}>
        <div className={`cover cover-${f.cover} hero-trip`} style={{ minHeight: 120 }}>
          <div className="emoji">{f.emoji}</div>
          <div className="bold" style={{ fontSize: 20 }}>{f.name || 'Nombre del viaje'}</div>
        </div>
        <Field label="¿Cómo se llama el viaje?">
          <input className="input big" value={f.name} onChange={set('name')} placeholder="Bariloche con amigos" autoFocus={!trip} maxLength={120} />
        </Field>
        <Field label="Destino">
          <PlaceInput value={f.destination} onChange={set('destination')} placeholder="Ciudad, país o región" />
        </Field>
        <div className="grid2">
          <Field label="Ida"><input type="date" className="input" value={f.start_date} onChange={set('start_date')} /></Field>
          <Field label="Vuelta"><input type="date" className="input" value={f.end_date} min={f.start_date || undefined} onChange={set('end_date')} /></Field>
        </div>
        <Field label="Ícono">
          <div className="picker">
            {TRIP_EMOJIS.map((e) => (
              <button type="button" key={e} className={f.emoji === e ? 'on' : ''} onClick={() => set('emoji')(e)}>{e}</button>
            ))}
          </div>
        </Field>
        <Field label="Portada">
          <div className="row wrap">
            {COVERS.map((c) => (
              <button type="button" key={c} onClick={() => set('cover')(c)} className={`cover-${c}`} aria-label={c}
                style={{ width: 44, height: 44, borderRadius: 14, border: f.cover === c ? '3px solid var(--ink)' : '3px solid transparent', cursor: 'pointer' }} />
            ))}
          </div>
        </Field>
        <div className="grid2">
          <Field label="Moneda principal" hint="La de los gastos por defecto">
            <select className="select" value={f.currency} onChange={set('currency')}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Zona horaria del destino">
            <select className="select" value={f.timezone} onChange={set('timezone')}>
              {tzs.map((t) => <option key={t} value={t}>{tzLabel(t)}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Descripción (opcional)">
          <textarea className="textarea" value={f.description} onChange={set('description')} placeholder="La idea del viaje, presupuesto, lo que quieran…" />
        </Field>
        {error && <div className="form-error">{error}</div>}
      </form>
    </Modal>
  )
}
