import { useState } from 'react'
import { Plus, Lightbulb, ThumbsUp, ThumbsDown, ExternalLink, MapPin, CalendarPlus, Check, X, Pencil, Trash2, RotateCcw } from 'lucide-react'
import { api } from '../../lib/api'
import { CURRENCIES, IDEA_CATS } from '../../lib/constants'
import { todayIn, zonedInputToIso } from '../../lib/dates'
import { money } from '../../lib/format'
import PlaceInput from '../../components/PlaceInput'
import AdCard from '../../components/AdCard'
import { Avatar, Empty, Field, Modal, Skeleton, useAsync, useUi } from '../../components/ui'
import { useTrip } from './TripLayout'

const TABS = [['open', 'En votación'], ['approved', 'Aprobadas'], ['discarded', 'Descartadas']]

export default function Ideas() {
  const { trip, canEdit, members } = useTrip()
  const { toast, confirm } = useUi()
  const { data: ideas, loading, setData } = useAsync(() => api.get(`trips/${trip.id}/ideas/`), [trip.id])
  const [tab, setTab] = useState('open')
  const [cat, setCat] = useState('')
  const [form, setForm] = useState(null)
  const [scheduling, setScheduling] = useState(null)

  const replace = (i) => setData((l) => l.map((x) => (x.id === i.id ? i : x)))
  const list = (ideas || [])
    .filter((i) => i.status === tab && (!cat || i.category === cat))
    .sort((a, b) => b.score - a.score || b.created_at.localeCompare(a.created_at))
  const count = (s) => (ideas || []).filter((i) => i.status === s).length

  const vote = async (idea, value) => {
    const v = idea.my_vote === value ? 0 : value
    replace({ ...idea, my_vote: v, score: idea.score - idea.my_vote + v })
    try {
      replace(await api.post(`trips/${trip.id}/ideas/${idea.id}/vote/`, { value: v }))
    } catch (e) {
      replace(idea)
      toast(e.message, 'error')
    }
  }

  const setStatus = async (idea, status) => {
    try {
      replace(await api.patch(`trips/${trip.id}/ideas/${idea.id}/`, { status }))
      toast(status === 'approved' ? 'Idea aprobada ✅' : status === 'discarded' ? 'Idea descartada' : 'Vuelve a votación', 'ok')
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const remove = async (idea) => {
    if (!(await confirm({ title: '¿Borrar la idea?', text: idea.title, ok: 'Borrar', danger: true }))) return
    await api.del(`trips/${trip.id}/ideas/${idea.id}/`)
    setData((l) => l.filter((x) => x.id !== idea.id))
  }

  return (
    <main className="page narrow">
      <div className="row between">
        <div>
          <h1>Ideas</h1>
          <p className="muted small mt-4">Propongan planes y voten. Lo más votado pasa al itinerario.</p>
        </div>
        {canEdit && <button className="btn primary hide-mobile" onClick={() => setForm({})}><Plus size={18} /> Proponer</button>}
      </div>

      <div className="segmented mt-16">
        {TABS.map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l} {count(k) > 0 && <span className="muted">· {count(k)}</span>}</button>
        ))}
      </div>
      <div className="chips mt-12">
        <button className={`chip click ${!cat ? 'sel' : ''}`} onClick={() => setCat('')}>Todas</button>
        {Object.entries(IDEA_CATS).map(([k, v]) => (
          <button key={k} className={`chip click ${cat === k ? 'sel' : ''}`} onClick={() => setCat(cat === k ? '' : k)}>{v.emoji} {v.label}</button>
        ))}
      </div>

      {loading && !ideas ? (
        <div className="col mt-16"><Skeleton h={130} /><Skeleton h={130} /></div>
      ) : !list.length ? (
        <div className="card mt-16">
          <Empty icon={Lightbulb} title={tab === 'open' ? 'Sin ideas en votación' : 'Nada por acá'}
            text={tab === 'open' ? '¿Una excursión, un restaurante, un lugar para la foto? Proponelo y que el grupo vote.' : ''}
            action={tab === 'open' && canEdit && <button className="btn primary" onClick={() => setForm({})}><Plus size={18} /> Proponer una idea</button>} />
        </div>
      ) : (
        <div className="col gap-16 mt-16">
          {list.map((i, idx) => {
            const ups = i.voters.filter((v) => v.value > 0)
            const downs = i.voters.filter((v) => v.value < 0)
            return (
              <article key={i.id} className="card pad">
                <div className="row between top">
                  <div className="row gap-6 wrap">
                    {tab === 'open' && idx === 0 && i.score > 0 && <span className="chip amber">🏆 Favorita</span>}
                    <span className="chip">{IDEA_CATS[i.category]?.emoji} {IDEA_CATS[i.category]?.label}</span>
                    {i.event && <span className="chip green"><Check size={13} /> En el itinerario</span>}
                  </div>
                  {canEdit && (
                    <div className="row gap-4">
                      <button className="iconbtn" onClick={() => setForm(i)} aria-label="Editar"><Pencil size={16} /></button>
                      <button className="iconbtn" onClick={() => remove(i)} aria-label="Borrar"><Trash2 size={16} /></button>
                    </div>
                  )}
                </div>
                <h3 className="mt-8" style={{ fontSize: 18 }}>{i.title}</h3>
                {i.description && <p className="note-body mt-4">{i.description}</p>}
                <div className="row wrap gap-6 mt-8">
                  {i.location_name && <span className="chip"><MapPin size={13} /> {i.location_name}</span>}
                  {i.estimated_cost != null && <span className="chip">~ {money(i.estimated_cost, i.currency || trip.currency)} c/u</span>}
                  {i.url && <a className="chip click" href={i.url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Ver link</a>}
                </div>
                <div className="row between mt-16 wrap">
                  <div className="vote">
                    <button className={`up ${i.my_vote > 0 ? 'on' : ''}`} onClick={() => vote(i, 1)}><ThumbsUp size={16} /> {ups.length}</button>
                    <button className={`down ${i.my_vote < 0 ? 'on' : ''}`} onClick={() => vote(i, -1)}><ThumbsDown size={16} /> {downs.length}</button>
                  </div>
                  <div className="row gap-4">
                    {ups.slice(0, 6).map((v) => <Avatar key={v.user.id} person={v.user} size={24} title={`${v.user.name} 👍`} />)}
                    <span className="tiny muted">{ups.length}/{members.length} a favor</span>
                  </div>
                </div>
                {canEdit && (
                  <div className="row wrap gap-6 mt-16">
                    {!i.event && i.status !== 'discarded' && (
                      <button className="btn sm soft" onClick={() => setScheduling(i)}><CalendarPlus size={15} /> Al itinerario</button>
                    )}
                    {i.status === 'open' && <button className="btn sm" onClick={() => setStatus(i, 'approved')}><Check size={15} /> Aprobar</button>}
                    {i.status === 'open' && <button className="btn sm ghost" onClick={() => setStatus(i, 'discarded')}><X size={15} /> Descartar</button>}
                    {i.status !== 'open' && <button className="btn sm ghost" onClick={() => setStatus(i, 'open')}><RotateCcw size={15} /> Volver a votación</button>}
                  </div>
                )}
                <p className="tiny muted mt-12">Propuesta por {i.created_by?.name || 'alguien'}</p>
              </article>
            )
          })}
        </div>
      )}

      <AdCard ubicacion="ideas" />
      {canEdit && <button className="fab hide-desktop" onClick={() => setForm({})} aria-label="Proponer idea"><Plus size={28} /></button>}
      {form && (
        <IdeaForm idea={form.id ? form : null} onClose={() => setForm(null)}
          onSaved={(i) => { setForm(null); setData((l) => (l.some((x) => x.id === i.id) ? l.map((x) => (x.id === i.id ? i : x)) : [i, ...l])); setTab(i.status) }} />
      )}
      {scheduling && <ScheduleIdea idea={scheduling} onClose={() => setScheduling(null)} onDone={(i) => { replace(i); setScheduling(null) }} />}
    </main>
  )
}

function IdeaForm({ idea, onClose, onSaved }) {
  const { trip } = useTrip()
  const [f, setF] = useState({
    title: idea?.title || '', description: idea?.description || '', url: idea?.url || '', category: idea?.category || 'activity',
    place: { name: idea?.location_name || '', lat: idea?.lat ?? null, lng: idea?.lng ?? null },
    estimated_cost: idea?.estimated_cost ?? '', currency: idea?.currency || trip.currency,
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v?.target ? v.target.value : v }))
  const submit = async () => {
    setSaving(true)
    const body = {
      title: f.title, description: f.description, url: f.url, category: f.category,
      location_name: f.place.name || '', lat: f.place.lat, lng: f.place.lng,
      estimated_cost: f.estimated_cost === '' ? null : f.estimated_cost, currency: f.estimated_cost === '' ? '' : f.currency,
    }
    try {
      onSaved(idea ? await api.patch(`trips/${trip.id}/ideas/${idea.id}/`, body) : await api.post(`trips/${trip.id}/ideas/`, body))
    } catch (e) {
      setError(e.message)
      setSaving(false)
    }
  }
  return (
    <Modal title={idea ? 'Editar idea' : 'Nueva idea'} onClose={onClose}
      footer={<button className="btn primary block" disabled={!f.title.trim() || saving} onClick={submit}>{idea ? 'Guardar' : 'Proponer'}</button>}>
      <div className="col gap-16">
        <div className="chips" style={{ flexWrap: 'wrap' }}>
          {Object.entries(IDEA_CATS).map(([k, v]) => (
            <button type="button" key={k} className={`chip click ${f.category === k ? 'sel' : ''}`} onClick={() => set('category')(k)}>{v.emoji} {v.label}</button>
          ))}
        </div>
        <Field label="¿Qué proponés?"><input className="input big" value={f.title} onChange={set('title')} autoFocus placeholder="Kayak en el lago" maxLength={160} /></Field>
        <Field label="Contá un poco más"><textarea className="textarea" value={f.description} onChange={set('description')} placeholder="Por qué está bueno, cuánto dura, si hay que reservar…" /></Field>
        <Field label="Lugar"><PlaceInput value={f.place} onChange={set('place')} /></Field>
        <Field label="Link (Instagram, Google Maps, web…)"><input className="input" type="url" value={f.url} onChange={set('url')} placeholder="https://" /></Field>
        <div className="grid2">
          <Field label="Costo aprox. por persona"><input className="input" type="number" min="0" value={f.estimated_cost} onChange={set('estimated_cost')} /></Field>
          <Field label="Moneda"><select className="select" value={f.currency} onChange={set('currency')}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        </div>
        {error && <div className="form-error">{error}</div>}
      </div>
    </Modal>
  )
}

function ScheduleIdea({ idea, onClose, onDone }) {
  const { trip } = useTrip()
  const { toast } = useUi()
  const d0 = trip.start_date && trip.start_date > todayIn(trip.timezone) ? trip.start_date : todayIn(trip.timezone)
  const [start, setStart] = useState(`${d0}T10:00`)
  const [end, setEnd] = useState('')
  const go = async () => {
    try {
      const r = await api.post(`trips/${trip.id}/ideas/${idea.id}/schedule/`, {
        start: zonedInputToIso(start, trip.timezone),
        end: end ? zonedInputToIso(end, trip.timezone) : null,
      })
      toast('¡Agregada al itinerario!', 'ok')
      onDone(r.idea)
    } catch (e) {
      toast(e.message, 'error')
    }
  }
  return (
    <Modal title="Pasar al itinerario" subtitle={idea.title} onClose={onClose}
      footer={<button className="btn primary block" onClick={go}>Agregar</button>}>
      <div className="grid2">
        <Field label="Empieza"><input type="datetime-local" className="input" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        <Field label="Termina (opcional)"><input type="datetime-local" className="input" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}
