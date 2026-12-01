import { useRef, useState } from 'react'
import { Upload, FileText, Image as ImageIcon, FileArchive, File as FileIcon, Trash2, ExternalLink, FolderOpen } from 'lucide-react'
import { api } from '../../lib/api'
import { fileSize } from '../../lib/format'
import { relTime } from '../../lib/dates'
import { Empty, Field, Modal, Skeleton, Spinner, useAsync, useUi } from '../../components/ui'
import { useTrip } from './TripLayout'

function iconFor(type = '') {
  if (type.startsWith('image/')) return [ImageIcon, '#8b5cf6']
  if (type === 'application/pdf') return [FileText, '#e5484d']
  if (type.includes('zip')) return [FileArchive, '#f2994a']
  return [FileIcon, '#2f80ed']
}

export default function Docs() {
  const { trip, canEdit } = useTrip()
  const { toast, confirm } = useUi()
  const docs = useAsync(() => api.get(`trips/${trip.id}/documents/`), [trip.id])
  const events = useAsync(() => api.get(`trips/${trip.id}/events/`), [trip.id])
  const [pending, setPending] = useState(null)
  const input = useRef()

  const remove = async (d) => {
    if (!(await confirm({ title: '¿Borrar el archivo?', text: d.title, ok: 'Borrar', danger: true }))) return
    await api.del(`trips/${trip.id}/documents/${d.id}/`)
    docs.setData((l) => l.filter((x) => x.id !== d.id))
    toast('Archivo borrado', 'ok')
  }

  const evTitle = (id) => events.data?.find((e) => e.id === id)?.title

  return (
    <main className="page narrow">
      <div className="row between">
        <div>
          <h1>Documentos</h1>
          <p className="muted small mt-4">Pasajes, reservas, seguros y vouchers — disponibles para todo el grupo.</p>
        </div>
        {canEdit && <button className="btn primary" onClick={() => input.current.click()}><Upload size={18} /> <span className="hide-mobile">Subir</span></button>}
      </div>
      <input ref={input} type="file" hidden onChange={(e) => { if (e.target.files[0]) setPending(e.target.files[0]); e.target.value = '' }} />

      {docs.loading && !docs.data ? (
        <div className="col mt-16"><Skeleton h={70} /><Skeleton h={70} /></div>
      ) : !docs.data?.length ? (
        <div className="card mt-16">
          <Empty icon={FolderOpen} title="Sin documentos" text="Subí los PDFs de reservas y pasajes para tenerlos a mano en el viaje."
            action={canEdit && <button className="btn primary" onClick={() => input.current.click()}><Upload size={18} /> Subir archivo</button>} />
        </div>
      ) : (
        <div className="card mt-16">
          {docs.data.map((d) => {
            const [I, color] = iconFor(d.content_type)
            return (
              <div key={d.id} className="list-item" style={{ padding: '12px 14px' }}>
                <span className="ev-icon" style={{ width: 42, height: 42, background: `color-mix(in srgb, ${color} 13%, white)`, color }}><I size={20} /></span>
                <a href={d.url} target="_blank" rel="noreferrer" className="grow" style={{ minWidth: 0, textDecoration: 'none' }}>
                  <div className="bold small truncate">{d.title}</div>
                  <div className="tiny muted truncate">
                    {fileSize(d.size)} · {d.uploaded_by?.name || '—'} · {relTime(d.created_at)}{d.event && evTitle(d.event) ? ` · ${evTitle(d.event)}` : ''}
                  </div>
                </a>
                <a className="iconbtn" href={d.url} target="_blank" rel="noreferrer" aria-label="Abrir"><ExternalLink size={17} /></a>
                {canEdit && <button className="iconbtn" onClick={() => remove(d)} aria-label="Borrar"><Trash2 size={17} /></button>}
              </div>
            )
          })}
        </div>
      )}

      {pending && (
        <UploadModal file={pending} events={events.data || []} onClose={() => setPending(null)}
          onDone={(d) => { docs.setData((l) => [d, ...(l || [])]); setPending(null); toast('Archivo subido', 'ok') }} />
      )}
    </main>
  )
}

function UploadModal({ file, events, onClose, onDone }) {
  const { trip } = useTrip()
  const [title, setTitle] = useState(file.name.replace(/\.[^.]+$/, ''))
  const [event, setEvent] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const send = async () => {
    setBusy(true)
    const fd = new FormData()
    fd.append('file', file)
    fd.append('title', title)
    if (event) fd.append('event', event)
    try {
      onDone(await api.post(`trips/${trip.id}/documents/`, fd))
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }
  return (
    <Modal title="Subir archivo" subtitle={`${file.name} · ${fileSize(file.size)}`} onClose={onClose}
      footer={<button className="btn primary block" disabled={busy || !title.trim()} onClick={send}>{busy ? <><Spinner size={16} /> Subiendo…</> : 'Subir'}</button>}>
      <div className="col gap-16">
        <Field label="Nombre"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="¿Es de algo del itinerario?" hint="Opcional: aparece también en el detalle de ese vuelo, hotel o actividad">
          <select className="select" value={event} onChange={(e) => setEvent(e.target.value)}>
            <option value="">— Ninguno —</option>
            {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
          </select>
        </Field>
        {error && <div className="form-error">{error}</div>}
      </div>
    </Modal>
  )
}
