import { useState } from 'react'
import { Plus, ListChecks, Trash2, Lock, MoreHorizontal } from 'lucide-react'
import { api } from '../../lib/api'
import { CHECKLIST_KINDS } from '../../lib/constants'
import AdCard from '../../components/AdCard'
import { Avatar, Check, Empty, Field, Modal, Skeleton, Toggle, useAsync, useUi } from '../../components/ui'
import { useTrip } from './TripLayout'

const SUGGESTIONS = {
  packing: ['Cargadores', 'Adaptador de enchufe', 'Botiquín', 'Protector solar', 'Abrigo', 'Traje de baño', 'Lentes de sol'],
  docs: ['DNI / pasaporte', 'Tarjeta de embarque', 'Seguro de viaje', 'Licencia de conducir', 'Reservas impresas'],
  todo: ['Hacer el check-in online', 'Avisar al banco del viaje', 'Comprar moneda', 'Reservar traslado'],
  shared: [],
}

export default function Lists() {
  const { trip, members, canEdit, me } = useTrip()
  const { toast, confirm } = useUi()
  const { data: lists, loading, setData } = useAsync(() => api.get(`trips/${trip.id}/checklists/`), [trip.id])
  const [creating, setCreating] = useState(false)
  const [drafts, setDrafts] = useState({})
  const [menu, setMenu] = useState(null)

  const updateList = (id, fn) => setData((ls) => ls.map((l) => (l.id === id ? fn(l) : l)))
  const memberById = Object.fromEntries(members.map((m) => [m.id, m]))

  const toggle = async (list, item) => {
    updateList(list.id, (l) => ({ ...l, items: l.items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)) }))
    try {
      const r = await api.post(`trips/${trip.id}/checklist-items/${item.id}/toggle/`)
      updateList(list.id, (l) => ({ ...l, items: l.items.map((i) => (i.id === item.id ? r : i)) }))
    } catch (e) {
      updateList(list.id, (l) => ({ ...l, items: l.items.map((i) => (i.id === item.id ? item : i)) }))
      toast(e.message, 'error')
    }
  }

  const addItem = async (list, text) => {
    text = (text ?? drafts[list.id] ?? '').trim()
    if (!text) return
    setDrafts((d) => ({ ...d, [list.id]: '' }))
    try {
      const r = await api.post(`trips/${trip.id}/checklist-items/`, { checklist: list.id, text, order: list.items.length })
      updateList(list.id, (l) => ({ ...l, items: [...l.items, r] }))
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const assign = async (list, item, memberId) => {
    const r = await api.patch(`trips/${trip.id}/checklist-items/${item.id}/`, { assigned_to: memberId })
    updateList(list.id, (l) => ({ ...l, items: l.items.map((i) => (i.id === item.id ? r : i)) }))
    setMenu(null)
  }

  const removeItem = async (list, item) => {
    await api.del(`trips/${trip.id}/checklist-items/${item.id}/`)
    updateList(list.id, (l) => ({ ...l, items: l.items.filter((i) => i.id !== item.id) }))
    setMenu(null)
  }

  const removeList = async (list) => {
    if (!(await confirm({ title: `¿Borrar «${list.title}»?`, text: 'Se borran todos sus ítems.', ok: 'Borrar', danger: true }))) return
    await api.del(`trips/${trip.id}/checklists/${list.id}/`)
    setData((ls) => ls.filter((l) => l.id !== list.id))
  }

  const visible = (lists || []).filter((l) => !l.owner || l.owner === me?.id)

  return (
    <main className="page">
      <div className="row between">
        <div>
          <h1>Listas</h1>
          <p className="muted small mt-4">Equipaje, pendientes y lo que lleva cada uno.</p>
        </div>
        {canEdit && <button className="btn primary hide-mobile" onClick={() => setCreating(true)}><Plus size={18} /> Nueva lista</button>}
      </div>

      {loading && !lists ? (
        <div className="trip-grid mt-16"><Skeleton h={220} /><Skeleton h={220} /></div>
      ) : !visible.length ? (
        <div className="card mt-16"><Empty icon={ListChecks} title="Sin listas" action={canEdit && <button className="btn primary" onClick={() => setCreating(true)}>Crear lista</button>} /></div>
      ) : (
        <div className="mt-16" style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', alignItems: 'start' }}>
          {visible.map((list) => {
            const done = list.items.filter((i) => i.done).length
            const sugg = (SUGGESTIONS[list.kind] || []).filter((s) => !list.items.some((i) => i.text.toLowerCase() === s.toLowerCase())).slice(0, 4)
            return (
              <section key={list.id} className="card pad">
                <div className="row between">
                  <div className="row gap-6">
                    <span style={{ fontSize: 22 }}>{list.emoji || CHECKLIST_KINDS[list.kind]?.emoji}</span>
                    <h3>{list.title}</h3>
                    {list.owner && <Lock size={14} className="muted" title="Solo la ves vos" />}
                  </div>
                  {canEdit && <button className="iconbtn" onClick={() => removeList(list)} aria-label="Borrar lista"><Trash2 size={16} /></button>}
                </div>
                <div className="row mt-8">
                  <div className="progress green grow"><span style={{ width: `${list.items.length ? (done / list.items.length) * 100 : 0}%` }} /></div>
                  <span className="tiny muted bold">{done}/{list.items.length}</span>
                </div>
                <div className="mt-8">
                  {list.items.map((item) => {
                    const who = memberById[item.assigned_to]
                    return (
                      <div key={item.id} className={`list-item ${item.done ? 'done' : ''}`}>
                        <Check checked={item.done} onChange={() => toggle(list, item)}>
                          <span className="txt small">{item.text}{item.quantity > 1 ? ` ×${item.quantity}` : ''}</span>
                        </Check>
                        <span className="grow" />
                        {who && <Avatar person={who} size={24} title={`Lo lleva ${who.name}`} />}
                        {canEdit && <button className="iconbtn" style={{ width: 30, height: 30 }} onClick={() => setMenu({ list, item })} aria-label="Opciones"><MoreHorizontal size={16} /></button>}
                      </div>
                    )
                  })}
                </div>
                {canEdit && (
                  <>
                    <form className="row mt-8" onSubmit={(e) => { e.preventDefault(); addItem(list) }}>
                      <input className="input" style={{ height: 40 }} placeholder="Agregar ítem…" value={drafts[list.id] || ''}
                        onChange={(e) => setDrafts((d) => ({ ...d, [list.id]: e.target.value }))} />
                      <button className="btn icon sm dark" style={{ height: 40, width: 40 }} aria-label="Agregar"><Plus size={18} /></button>
                    </form>
                    {sugg.length > 0 && (
                      <div className="chips mt-8" style={{ flexWrap: 'wrap' }}>
                        {sugg.map((s) => <button key={s} className="chip click" onClick={() => addItem(list, s)}>+ {s}</button>)}
                      </div>
                    )}
                  </>
                )}
              </section>
            )
          })}
        </div>
      )}

      <AdCard ubicacion="listas" />
      {canEdit && <button className="fab hide-desktop" onClick={() => setCreating(true)} aria-label="Nueva lista"><Plus size={28} /></button>}
      {creating && <NewList onClose={() => setCreating(false)} onSaved={(l) => { setData((ls) => [...ls, l]); setCreating(false) }} />}
      {menu && (
        <Modal title={menu.item.text} subtitle="¿Quién se encarga?" onClose={() => setMenu(null)}
          footer={<button className="btn danger grow" onClick={() => removeItem(menu.list, menu.item)}><Trash2 size={16} /> Borrar ítem</button>}>
          <div className="col gap-6">
            <button className={`card pad row ${!menu.item.assigned_to ? 'on' : ''}`} style={{ cursor: 'pointer' }} onClick={() => assign(menu.list, menu.item, null)}>
              <span className="grow bold small" style={{ textAlign: 'left' }}>Nadie en particular</span>{!menu.item.assigned_to && '✓'}
            </button>
            {members.map((m) => (
              <button key={m.id} className="card pad row" style={{ cursor: 'pointer' }} onClick={() => assign(menu.list, menu.item, m.id)}>
                <Avatar person={m} size={28} /><span className="grow bold small" style={{ textAlign: 'left' }}>{m.name}</span>{menu.item.assigned_to === m.id && '✓'}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </main>
  )
}

function NewList({ onClose, onSaved }) {
  const { trip, me } = useTrip()
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState('shared')
  const [personal, setPersonal] = useState(false)
  const [error, setError] = useState('')
  const save = async () => {
    try {
      onSaved(await api.post(`trips/${trip.id}/checklists/`, { title, kind, emoji: CHECKLIST_KINDS[kind].emoji, owner: personal ? me.id : null }))
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <Modal title="Nueva lista" onClose={onClose} footer={<button className="btn primary block" disabled={!title.trim()} onClick={save}>Crear</button>}>
      <div className="col gap-16">
        <Field label="Nombre"><input className="input big" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Compras para el asado" autoFocus /></Field>
        <div className="chips" style={{ flexWrap: 'wrap' }}>
          {Object.entries(CHECKLIST_KINDS).map(([k, v]) => (
            <button key={k} type="button" className={`chip click ${kind === k ? 'sel' : ''}`} onClick={() => setKind(k)}>{v.emoji} {v.label}</button>
          ))}
        </div>
        <Toggle checked={personal} onChange={setPersonal} label="Lista personal (solo la ves vos)" />
        {error && <div className="form-error">{error}</div>}
      </div>
    </Modal>
  )
}
