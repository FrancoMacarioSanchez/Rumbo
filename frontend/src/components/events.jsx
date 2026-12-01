import { useEffect, useState } from 'react'
import { Search, Navigation, Phone, Link as LinkIcon, Copy, Pencil, Trash2, Users, Clock, MapPin, Hash, FileText, ChevronDown } from 'lucide-react'
import { api } from '../lib/api'
import { CURRENCIES, KINDS, MODES } from '../lib/constants'
import { COMMON_TZ, durationLabel, fmtDateTime, fmtTime, isoToZonedInput, todayIn, tzLabel, zonedInputToIso } from '../lib/dates'
import { mapsUrl, money } from '../lib/format'
import { useTrip } from '../pages/trip/TripLayout'
import FlightCard from './FlightCard'
import PlaceInput from './PlaceInput'
import { Avatar, AvatarStack, Field, Modal, Spinner, useUi } from './ui'

export function KindIcon({ kind, size = 42, mode }) {
  const Icon = (kind === 'transport' && mode && MODES[mode]?.icon) || KINDS[kind]?.icon || MapPin
  return (
    <span className={`ev-icon k-${kind} k-bg`} style={{ width: size, height: size, borderRadius: size / 3 }}>
      <Icon size={size * 0.48} />
    </span>
  )
}

const LABELS = {
  lodging: { start: 'Check-in', end: 'Check-out', place: 'Dirección', title: 'Nombre del alojamiento', provider: 'Reservado en (Booking, Airbnb…)' },
  transport: { start: 'Sale', end: 'Llega', place: 'Desde', title: 'Título', provider: 'Empresa' },
  activity: { start: 'Empieza', end: 'Termina', place: 'Lugar', title: '¿Qué van a hacer?', provider: 'Organiza / operador' },
  food: { start: 'Hora', end: 'Hasta', place: 'Lugar', title: 'Restaurante o plan', provider: '' },
  other: { start: 'Empieza', end: 'Termina', place: 'Lugar', title: 'Título', provider: '' },
  flight: { start: 'Sale', end: 'Llega', place: 'Aeropuerto', title: '', provider: 'Aerolínea' },
}

/* ============================================================ formulario */
export function EventForm({ event, initialKind, defaultDate, onClose, onSaved }) {
  const { trip, members } = useTrip()
  const { toast } = useUi()
  const [kind, setKind] = useState(event?.kind || initialKind || null)
  const tz0 = event?.timezone || trip.timezone
  const fl = event?.flight || {}
  const baseDate = defaultDate || (trip.start_date && trip.start_date > todayIn(trip.timezone) ? trip.start_date : todayIn(trip.timezone))
  const [f, setF] = useState(() => ({
    title: event?.title || '',
    start: event ? isoToZonedInput(event.start, tz0) : `${baseDate}T10:00`,
    end: event?.end ? isoToZonedInput(event.end, tz0) : '',
    timezone: tz0,
    place: { name: event?.location_name || '', address: event?.address || '', lat: event?.lat ?? null, lng: event?.lng ?? null },
    endPlace: { name: event?.end_location_name || '', lat: event?.end_lat ?? null, lng: event?.end_lng ?? null },
    transport_mode: event?.transport_mode || 'car',
    provider: event?.provider || '',
    confirmation_code: event?.confirmation_code || '',
    phone: event?.phone || '',
    url: event?.url || '',
    notes: event?.notes || '',
    cost: event?.cost ?? '',
    cost_currency: event?.cost_currency || trip.currency,
    participants: event?.participants || [],
    flight_number: fl.flight_number || '',
    flight_date: fl.flight_date || baseDate,
    manual: { dep_iata: fl.dep_iata || '', arr_iata: fl.arr_iata || '', dep_terminal: fl.dep_terminal || '', dep_gate: fl.dep_gate || '', arr_baggage: fl.arr_baggage || '', airline_name: fl.airline_name || '' },
  }))
  const [preview, setPreview] = useState(null)
  const [searching, setSearching] = useState(false)
  const [apiEnabled, setApiEnabled] = useState(null)
  const [showMore, setShowMore] = useState(!!event)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v?.target ? v.target.value : v }))
  const setManual = (k) => (e) => setF((s) => ({ ...s, manual: { ...s.manual, [k]: e.target.value.toUpperCase() } }))
  const L = LABELS[kind] || LABELS.other

  useEffect(() => {
    if (kind === 'flight' && apiEnabled === null) api.get('flights/status/').then((r) => setApiEnabled(r.enabled)).catch(() => setApiEnabled(false))
  }, [kind, apiEnabled])

  const lookup = async () => {
    setSearching(true)
    setPreview(null)
    try {
      const r = await api.get(`flights/preview/?number=${encodeURIComponent(f.flight_number)}&date=${f.flight_date}`)
      setApiEnabled(r.enabled)
      setPreview(r)
    } catch (e) {
      setPreview({ found: false, detail: e.message })
    } finally {
      setSearching(false)
    }
  }

  const manualFlight = kind === 'flight' && (apiEnabled === false || (event && !fl.last_synced_at))

  const submit = async () => {
    setSaving(true)
    setError('')
    const tz = f.timezone || trip.timezone
    const body = {
      kind,
      title: f.title,
      timezone: f.timezone === trip.timezone ? '' : f.timezone,
      location_name: f.place.name || '',
      address: f.place.address || '',
      lat: f.place.lat,
      lng: f.place.lng,
      end_location_name: kind === 'transport' ? f.endPlace.name || '' : '',
      end_lat: kind === 'transport' ? f.endPlace.lat : null,
      end_lng: kind === 'transport' ? f.endPlace.lng : null,
      transport_mode: kind === 'transport' ? f.transport_mode : '',
      provider: f.provider,
      confirmation_code: f.confirmation_code,
      phone: f.phone,
      url: f.url,
      notes: f.notes,
      cost: f.cost === '' ? null : f.cost,
      cost_currency: f.cost === '' ? '' : f.cost_currency,
      participants: f.participants,
    }
    if (kind === 'flight') {
      body.flight_number = f.flight_number
      body.flight_date = f.flight_date
      if (!body.title) delete body.title
      if (manualFlight || !event) {
        if (manualFlight && f.start) body.start = zonedInputToIso(f.start, tz)
        if (manualFlight) body.end = f.end ? zonedInputToIso(f.end, tz) : null
      }
      if (!manualFlight) {
        // Ubicaciones y horarios los completa el seguimiento en vivo
        for (const k of ['location_name', 'address', 'lat', 'lng', 'end_location_name', 'end_lat', 'end_lng', 'timezone']) delete body[k]
      }
    } else {
      body.start = zonedInputToIso(f.start, tz)
      body.end = f.end ? zonedInputToIso(f.end, tz) : null
    }
    try {
      let saved = event ? await api.patch(`trips/${trip.id}/events/${event.id}/`, body) : await api.post(`trips/${trip.id}/events/`, body)
      if (kind === 'flight' && manualFlight && Object.values(f.manual).some(Boolean)) {
        saved = await api.patch(`trips/${trip.id}/events/${saved.id}/flight/`, f.manual)
      }
      toast(event ? 'Guardado' : 'Agregado al itinerario', 'ok')
      onSaved(saved)
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  if (!kind) {
    return (
      <Modal title="¿Qué querés agregar?" onClose={onClose}>
        <div className="kind-tiles">
          {Object.entries(KINDS).map(([k, v]) => (
            <button key={k} className={`kind-tile k-${k}`} onClick={() => setKind(k)}>
              <KindIcon kind={k} size={46} />
              {v.label}
            </button>
          ))}
        </div>
      </Modal>
    )
  }

  const toggleParticipant = (id) =>
    setF((s) => ({ ...s, participants: s.participants.includes(id) ? s.participants.filter((x) => x !== id) : [...s.participants, id] }))
  const tzs = COMMON_TZ.includes(f.timezone) ? COMMON_TZ : [f.timezone, ...COMMON_TZ]
  const canSave = kind === 'flight' ? f.flight_number && f.flight_date : f.title.trim() && f.start

  return (
    <Modal
      title={`${event ? 'Editar' : 'Agregar'} ${KINDS[kind].label.toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          {!event && <button className="btn" onClick={() => setKind(null)}>Atrás</button>}
          <button className="btn primary grow" disabled={!canSave || saving} onClick={submit}>{saving ? 'Guardando…' : 'Guardar'}</button>
        </>
      }>
      <div className="col gap-16">
        {kind === 'flight' ? (
          <>
            <div className="grid2">
              <Field label="Número de vuelo">
                <input className="input big mono" value={f.flight_number} placeholder="AR1302" autoFocus={!event}
                  onChange={(e) => { set('flight_number')(e.target.value.toUpperCase()); setPreview(null) }} />
              </Field>
              <Field label="Fecha de salida">
                <input type="date" className="input big" style={{ fontSize: 16 }} value={f.flight_date} onChange={(e) => { set('flight_date')(e.target.value); setPreview(null) }} />
              </Field>
            </div>
            {apiEnabled !== false && (
              <button type="button" className="btn soft" onClick={lookup} disabled={!f.flight_number || !f.flight_date || searching}>
                {searching ? <Spinner size={16} /> : <Search size={17} />} Buscar vuelo
              </button>
            )}
            {preview && (preview.found ? (
              preview.legs.map((leg, i) => (
                <div key={i} className="card pad row" style={{ borderColor: 'var(--sky)' }}>
                  <KindIcon kind="flight" size={40} />
                  <div className="grow">
                    <div className="bold">{leg.dep.iata} → {leg.arr.iata} <span className="muted small">· {leg.airline}</span></div>
                    <div className="small ink2">
                      Sale {fmtTime(leg.dep.scheduled, leg.dep.tz)} ({leg.dep.city || leg.dep.name}) · llega {fmtTime(leg.arr.scheduled, leg.arr.tz)} ({leg.arr.city || leg.arr.name})
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="form-error">{preview.detail || 'No encontramos el vuelo.'}</div>
            ))}
            {apiEnabled === false && !event && (
              <p className="small muted">El seguimiento en vivo no está activo: cargá los horarios a mano.</p>
            )}
            {apiEnabled && !event && (
              <p className="small muted">Al guardarlo seguimos el vuelo solos: horario, puerta de embarque y cinta de equipaje se actualizan y avisamos al grupo de cada cambio.</p>
            )}
            {manualFlight && (
              <>
                <div className="grid2">
                  <Field label="Sale (hora local)"><input type="datetime-local" className="input" value={f.start} onChange={set('start')} /></Field>
                  <Field label="Llega (hora local)"><input type="datetime-local" className="input" value={f.end} onChange={set('end')} /></Field>
                </div>
                <div className="grid3">
                  <Field label="Origen (IATA)"><input className="input mono" maxLength={4} value={f.manual.dep_iata} onChange={setManual('dep_iata')} placeholder="AEP" /></Field>
                  <Field label="Destino (IATA)"><input className="input mono" maxLength={4} value={f.manual.arr_iata} onChange={setManual('arr_iata')} placeholder="BRC" /></Field>
                  <Field label="Terminal"><input className="input mono" value={f.manual.dep_terminal} onChange={setManual('dep_terminal')} /></Field>
                  <Field label="Puerta"><input className="input mono" value={f.manual.dep_gate} onChange={setManual('dep_gate')} /></Field>
                  <Field label="Cinta"><input className="input mono" value={f.manual.arr_baggage} onChange={setManual('arr_baggage')} /></Field>
                </div>
              </>
            )}
            <Field label="Código de reserva"><input className="input mono" value={f.confirmation_code} onChange={(e) => set('confirmation_code')(e.target.value.toUpperCase())} placeholder="XYZ123" /></Field>
          </>
        ) : (
          <>
            <Field label={L.title}>
              <input className="input big" value={f.title} onChange={set('title')} autoFocus={!event} maxLength={160}
                placeholder={{ lodging: 'Hotel Patagonia', transport: 'Traslado al hotel', activity: 'Cerro Catedral', food: 'Cena en El Boliche', other: '' }[kind]} />
            </Field>
            {kind === 'transport' && (
              <div className="chips">
                {Object.entries(MODES).map(([k, m]) => (
                  <button type="button" key={k} className={`chip click ${f.transport_mode === k ? 'sel' : ''}`} onClick={() => set('transport_mode')(k)}>
                    <m.icon size={14} /> {m.label}
                  </button>
                ))}
              </div>
            )}
            <div className="grid2">
              <Field label={L.start}><input type="datetime-local" className="input" value={f.start} onChange={set('start')} /></Field>
              <Field label={L.end}><input type="datetime-local" className="input" value={f.end} min={f.start} onChange={set('end')} /></Field>
            </div>
            <Field label={L.place}><PlaceInput value={f.place} onChange={set('place')} /></Field>
            {kind === 'transport' && <Field label="Hasta"><PlaceInput value={f.endPlace} onChange={set('endPlace')} /></Field>}
          </>
        )}

        <button type="button" className="link row gap-4" onClick={() => setShowMore((v) => !v)} style={{ alignSelf: 'flex-start' }}>
          <ChevronDown size={16} style={{ transform: showMore ? 'rotate(180deg)' : 'none', transition: '.2s' }} /> Más datos
        </button>
        {showMore && (
          <div className="col gap-16">
            {kind !== 'flight' && (
              <div className="grid2">
                {L.provider && <Field label={L.provider}><input className="input" value={f.provider} onChange={set('provider')} /></Field>}
                <Field label="Código de reserva"><input className="input mono" value={f.confirmation_code} onChange={set('confirmation_code')} /></Field>
              </div>
            )}
            <div className="grid2">
              <Field label="Teléfono"><input className="input" type="tel" value={f.phone} onChange={set('phone')} /></Field>
              <Field label="Link"><input className="input" type="url" value={f.url} onChange={set('url')} placeholder="https://" /></Field>
            </div>
            <div className="grid2">
              <Field label="Costo total"><input className="input" type="number" min="0" step="0.01" value={f.cost} onChange={set('cost')} placeholder="0" /></Field>
              <Field label="Moneda">
                <select className="select" value={f.cost_currency} onChange={set('cost_currency')}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
              </Field>
            </div>
            <Field label="¿Quiénes van?" hint={f.participants.length ? '' : 'Sin marcar = todo el grupo'}>
              <div className="chips" style={{ flexWrap: 'wrap' }}>
                {members.map((m) => (
                  <button type="button" key={m.id} className={`chip click ${f.participants.includes(m.id) ? 'sel' : ''}`} onClick={() => toggleParticipant(m.id)}>
                    <Avatar person={m} size={20} /> {m.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </Field>
            {(kind !== 'flight' || manualFlight) && (
              <Field label="Zona horaria del lugar" hint="Los horarios se muestran en la hora local del lugar">
                <select className="select" value={f.timezone} onChange={set('timezone')}>{tzs.map((t) => <option key={t} value={t}>{tzLabel(t)}</option>)}</select>
              </Field>
            )}
            <Field label="Notas"><textarea className="textarea" value={f.notes} onChange={set('notes')} placeholder="Lo que haya que saber" /></Field>
          </div>
        )}
        {error && <div className="form-error">{error}</div>}
      </div>
    </Modal>
  )
}

/* ============================================================ fila del itinerario */
export function EventRow({ event, onOpen }) {
  const { trip, members } = useTrip()
  const tz = event.timezone || trip.timezone
  const people = event.participants?.length ? members.filter((m) => event.participants.includes(m.id)) : null
  const sub =
    event.kind === 'transport' && event.end_location_name
      ? `${event.location_name || '?'} → ${event.end_location_name}`
      : event.kind === 'lodging' && event.end
        ? `Hasta ${fmtDateTime(event.end, tz)}`
        : event.location_name
  return (
    <div className={`card hover ev k-${event.kind}`} onClick={onOpen}>
      <KindIcon kind={event.kind} mode={event.transport_mode} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row between gap-6">
          <span className="ev-time">{fmtTime(event.start, tz)}{event.end && event.kind !== 'lodging' ? ` – ${fmtTime(event.end, tz)}` : ''}</span>
          {tz !== trip.timezone && <span className="tiny muted">{tzLabel(tz).split(' (')[1]?.replace(')', '')}</span>}
        </div>
        <div className="bold mt-4" style={{ lineHeight: 1.25 }}>{event.title}</div>
        {sub && <div className="small muted truncate mt-4">{sub}</div>}
        {(people || event.confirmation_code || event.document_count > 0) && (
          <div className="row mt-8 gap-6 wrap">
            {people && <AvatarStack people={people} size={22} max={4} />}
            {event.confirmation_code && <span className="chip mono" style={{ height: 24 }}>{event.confirmation_code}</span>}
            {event.document_count > 0 && <span className="chip" style={{ height: 24 }}><FileText size={13} /> {event.document_count}</span>}
          </div>
        )}
      </div>
    </div>
  )
}

/* ============================================================ detalle */
export function EventDetail({ event: initial, onClose, onChanged, onDeleted }) {
  const { trip, members, canEdit } = useTrip()
  const { toast, confirm } = useUi()
  const [event, setEvent] = useState(initial)
  const [editing, setEditing] = useState(false)
  const [docs, setDocs] = useState([])
  const tz = event.timezone || trip.timezone

  useEffect(() => {
    api.get(`trips/${trip.id}/documents/`).then((d) => setDocs(d.filter((x) => x.event === event.id))).catch(() => {})
  }, [trip.id, event.id])

  const update = (e) => {
    setEvent(e)
    onChanged?.(e)
  }

  const remove = async () => {
    if (!(await confirm({ title: '¿Borrar del itinerario?', text: event.title, ok: 'Borrar', danger: true }))) return
    try {
      await api.del(`trips/${trip.id}/events/${event.id}/`)
      toast('Borrado', 'ok')
      onDeleted?.(event)
      onClose()
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const people = event.participants?.length ? members.filter((m) => event.participants.includes(m.id)) : members
  const copy = (t) => navigator.clipboard?.writeText(t).then(() => toast('Copiado', 'ok'))

  if (editing) {
    return <EventForm event={event} onClose={() => setEditing(false)} onSaved={(e) => { update(e); setEditing(false) }} />
  }

  return (
    <Modal onClose={onClose} title={event.kind === 'flight' ? 'Vuelo' : event.title}
      subtitle={event.kind !== 'flight' ? KINDS[event.kind]?.label : null}
      footer={canEdit && (
        <>
          <button className="btn danger" onClick={remove}><Trash2 size={17} /></button>
          <button className="btn grow" onClick={() => setEditing(true)}><Pencil size={17} /> Editar</button>
        </>
      )}>
      <div className="col gap-16">
        {event.kind === 'flight' && event.flight && <FlightCard event={event} tripId={trip.id} onChange={update} />}
        {event.kind === 'flight' && event.flight && <SeatsEditor event={event} onChange={update} />}

        <div className="card pad col gap-10">
          <InfoRow icon={Clock} label={event.kind === 'lodging' ? 'Check-in' : 'Cuándo'}>
            {fmtDateTime(event.start, tz)}
            {event.end && <> {event.kind === 'lodging' ? <><br /><span className="muted">Check-out</span> {fmtDateTime(event.end, tz)}</> : <> → {fmtTime(event.end, tz)} <span className="muted small">({durationLabel(event.start, event.end)})</span></>}</>}
            {tz !== trip.timezone && <div className="tiny muted">Hora local · {tzLabel(tz)}</div>}
          </InfoRow>
          {event.location_name && (
            <InfoRow icon={MapPin} label={event.kind === 'transport' ? 'Desde' : 'Dónde'}>
              <div>{event.location_name}</div>
              {event.address && event.address !== event.location_name && <div className="tiny muted">{event.address}</div>}
              <a className="link small" href={mapsUrl({ lat: event.lat, lng: event.lng, q: event.address || event.location_name })} target="_blank" rel="noreferrer">
                <Navigation size={13} /> Cómo llegar
              </a>
            </InfoRow>
          )}
          {event.kind === 'transport' && event.end_location_name && (
            <InfoRow icon={MapPin} label="Hasta">
              {event.end_location_name}
              <div><a className="link small" href={mapsUrl({ lat: event.end_lat, lng: event.end_lng, q: event.end_location_name })} target="_blank" rel="noreferrer"><Navigation size={13} /> Cómo llegar</a></div>
            </InfoRow>
          )}
          {event.confirmation_code && (
            <InfoRow icon={Hash} label="Reserva">
              <button className="chip click mono" onClick={() => copy(event.confirmation_code)}>{event.confirmation_code} <Copy size={13} /></button>
            </InfoRow>
          )}
          {event.provider && event.kind !== 'flight' && <InfoRow icon={Hash} label="Empresa">{event.provider}</InfoRow>}
          {event.phone && <InfoRow icon={Phone} label="Teléfono"><a className="link" href={`tel:${event.phone}`}>{event.phone}</a></InfoRow>}
          {event.url && <InfoRow icon={LinkIcon} label="Link"><a className="link truncate" style={{ display: 'block' }} href={event.url} target="_blank" rel="noreferrer">{event.url}</a></InfoRow>}
          {event.cost != null && <InfoRow icon={Hash} label="Costo"><span className="money">{money(event.cost, event.cost_currency || trip.currency)}</span></InfoRow>}
          <InfoRow icon={Users} label="Van">
            <div className="row wrap gap-6">{people.map((m) => <span key={m.id} className="chip"><Avatar person={m} size={18} /> {m.name.split(' ')[0]}</span>)}</div>
          </InfoRow>
        </div>

        {event.notes && <div className="card pad note-body">{event.notes}</div>}

        {docs.length > 0 && (
          <div className="card pad">
            <div className="upper muted">Archivos</div>
            {docs.map((d) => (
              <a key={d.id} href={d.url} target="_blank" rel="noreferrer" className="list-item" style={{ textDecoration: 'none' }}>
                <FileText size={18} color="var(--brand-2)" /> <span className="grow truncate bold small">{d.title}</span>
              </a>
            ))}
          </div>
        )}
        {event.created_by && <p className="tiny muted center">Lo cargó {event.created_by.name}</p>}
      </div>
    </Modal>
  )
}

function InfoRow({ icon: Icon, label, children }) {
  return (
    <div className="row top" style={{ gap: 12 }}>
      <Icon size={18} style={{ marginTop: 2, color: 'var(--muted)', flex: 'none' }} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="tiny muted bold">{label}</div>
        <div>{children}</div>
      </div>
    </div>
  )
}

function SeatsEditor({ event, onChange }) {
  const { trip, members, canEdit } = useTrip()
  const { toast } = useUi()
  const [seats, setSeats] = useState(event.flight.seats || {})
  const [open, setOpen] = useState(false)
  const travellers = event.participants?.length ? members.filter((m) => event.participants.includes(m.id)) : members
  const save = async () => {
    try {
      const r = await api.patch(`trips/${trip.id}/events/${event.id}/flight/`, { seats })
      onChange(r)
      setOpen(false)
      toast('Asientos guardados', 'ok')
    } catch (e) {
      toast(e.message, 'error')
    }
  }
  const filled = Object.keys(event.flight.seats || {}).length
  return (
    <div className="card pad">
      <div className="row between">
        <span className="bold">Asientos</span>
        {canEdit && <button className="link" onClick={() => (open ? save() : setOpen(true))}>{open ? 'Guardar' : filled ? 'Editar' : 'Cargar'}</button>}
      </div>
      <div className="col gap-6 mt-8">
        {travellers.map((m) => (
          <div key={m.id} className="row between">
            <span className="row gap-6 small"><Avatar person={m} size={24} /> {m.name}</span>
            {open ? (
              <input className="input mono" style={{ width: 90, height: 36 }} value={seats[m.id] || ''} maxLength={5}
                onChange={(e) => setSeats((s) => ({ ...s, [m.id]: e.target.value.toUpperCase() }))} placeholder="14A" />
            ) : (
              <span className="mono bold">{event.flight.seats?.[m.id] || '—'}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
