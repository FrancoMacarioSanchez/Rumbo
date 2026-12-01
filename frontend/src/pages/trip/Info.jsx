import { useState } from 'react'
import { Plus, Info, Pin, Pencil, Trash2, Copy } from 'lucide-react'
import { api } from '../../lib/api'
import { NOTE_CATS } from '../../lib/constants'
import { linkify } from '../../lib/format'
import { Empty, Field, Modal, Skeleton, Toggle, useAsync, useUi } from '../../components/ui'
import { useTrip } from './TripLayout'

function Body({ text }) {
  return (
    <div className="note-body">
      {linkify(text).map((p, i) => (typeof p === 'string' ? p : <a key={i} href={p.url} target="_blank" rel="noreferrer" className="link">{p.url}</a>))}
    </div>
  )
}

export default function InfoPage() {
  const { trip, canEdit } = useTrip()
  const { toast, confirm } = useUi()
  const { data: notes, loading, setData, reload } = useAsync(() => api.get(`trips/${trip.id}/notes/`), [trip.id])
  const [form, setForm] = useState(null)

  const groups = Object.keys(NOTE_CATS)
    .map((k) => [k, (notes || []).filter((n) => n.category === k)])
    .filter(([, l]) => l.length)

  const remove = async (n) => {
    if (!(await confirm({ title: '¿Borrar esta info?', text: n.title, ok: 'Borrar', danger: true }))) return
    await api.del(`trips/${trip.id}/notes/${n.id}/`)
    setData((l) => l.filter((x) => x.id !== n.id))
  }

  return (
    <main className="page">
      <div className="row between">
        <div>
          <h1>Info útil</h1>
          <p className="muted small mt-4">Contactos, emergencias, claves de Wi-Fi, direcciones… lo que todos tienen que tener a mano.</p>
        </div>
        {canEdit && <button className="btn primary hide-mobile" onClick={() => setForm({})}><Plus size={18} /> Agregar</button>}
      </div>

      {loading && !notes ? (
        <div className="trip-grid mt-16"><Skeleton h={120} /><Skeleton h={120} /></div>
      ) : !groups.length ? (
        <div className="card mt-16">
          <Empty icon={Info} title="Todavía no hay info"
            text="Por ejemplo: el teléfono del hotel, el seguro de viaje, la clave del Wi-Fi o el número de emergencias del país."
            action={canEdit && <button className="btn primary" onClick={() => setForm({})}><Plus size={18} /> Agregar info</button>} />
        </div>
      ) : (
        groups.map(([k, list]) => {
          const C = NOTE_CATS[k]
          return (
            <section key={k} className="section">
              <div className="section-head"><h2 className="row gap-6"><C.icon size={20} /> {C.label}</h2></div>
              <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
                {list.map((n) => (
                  <article key={n.id} className="card pad">
                    <div className="row between top">
                      <h3 className="row gap-6">{n.pinned && <Pin size={15} color="var(--brand-2)" />} {n.title}</h3>
                      <div className="row gap-4">
                        {n.body && <button className="iconbtn" style={{ width: 32, height: 32 }} aria-label="Copiar" onClick={() => navigator.clipboard?.writeText(n.body).then(() => toast('Copiado', 'ok'))}><Copy size={15} /></button>}
                        {canEdit && <button className="iconbtn" style={{ width: 32, height: 32 }} aria-label="Editar" onClick={() => setForm(n)}><Pencil size={15} /></button>}
                        {canEdit && <button className="iconbtn" style={{ width: 32, height: 32 }} aria-label="Borrar" onClick={() => remove(n)}><Trash2 size={15} /></button>}
                      </div>
                    </div>
                    {n.body && <div className="mt-8"><Body text={n.body} /></div>}
                  </article>
                ))}
              </div>
            </section>
          )
        })
      )}

      {canEdit && <button className="fab hide-desktop" onClick={() => setForm({})} aria-label="Agregar info"><Plus size={28} /></button>}
      {form && <NoteForm note={form.id ? form : null} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload() }} />}
    </main>
  )
}

function NoteForm({ note, onClose, onSaved }) {
  const { trip } = useTrip()
  const [f, setF] = useState({ title: note?.title || '', body: note?.body || '', category: note?.category || 'general', pinned: note?.pinned || false })
  const [error, setError] = useState('')
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v?.target ? v.target.value : v }))
  const save = async () => {
    try {
      if (note) await api.patch(`trips/${trip.id}/notes/${note.id}/`, f)
      else await api.post(`trips/${trip.id}/notes/`, f)
      onSaved()
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <Modal title={note ? 'Editar info' : 'Nueva info'} onClose={onClose} footer={<button className="btn primary block" disabled={!f.title.trim()} onClick={save}>Guardar</button>}>
      <div className="col gap-16">
        <div className="chips" style={{ flexWrap: 'wrap' }}>
          {Object.entries(NOTE_CATS).map(([k, c]) => (
            <button key={k} type="button" className={`chip click ${f.category === k ? 'sel' : ''}`} onClick={() => set('category')(k)}><c.icon size={14} /> {c.label}</button>
          ))}
        </div>
        <Field label="Título"><input className="input" value={f.title} onChange={set('title')} placeholder="Wi-Fi de la cabaña" autoFocus /></Field>
        <Field label="Detalle"><textarea className="textarea" style={{ minHeight: 140 }} value={f.body} onChange={set('body')} placeholder={'Red: Cabaña_Lago\nClave: …'} /></Field>
        <Toggle checked={f.pinned} onChange={set('pinned')} label="Fijar en el resumen del viaje" />
        {error && <div className="form-error">{error}</div>}
      </div>
    </Modal>
  )
}
