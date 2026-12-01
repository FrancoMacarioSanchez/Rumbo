import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Share2, Copy, RefreshCw, UserPlus, Crown, Trash2, Pencil, Archive, LogOut, MoreHorizontal, ArchiveRestore } from 'lucide-react'
import { api } from '../../lib/api'
import { ROLES } from '../../lib/constants'
import TripForm from '../../components/TripForm'
import { Avatar, Field, Modal, Segmented, Toggle, useUi } from '../../components/ui'
import { shareInvite } from './Overview'
import { useTrip } from './TripLayout'

export default function Group() {
  const { trip, members, canEdit, isOwner, me, reload, setTrip } = useTrip()
  const { toast, confirm } = useUi()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [guest, setGuest] = useState(false)
  const [menu, setMenu] = useState(null)

  const patchTrip = async (body, msg) => {
    try {
      setTrip(await api.patch(`trips/${trip.id}/`, body))
      if (msg) toast(msg, 'ok')
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const regenerate = async () => {
    if (!(await confirm({ title: '¿Generar un link nuevo?', text: 'El link anterior deja de funcionar.', ok: 'Generar' }))) return
    setTrip(await api.post(`trips/${trip.id}/regenerate_invite/`))
    toast('Link nuevo listo', 'ok')
  }

  const memberAction = async (fn, msg) => {
    try {
      await fn()
      if (msg) toast(msg, 'ok')
      setMenu(null)
      reload()
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const leave = async () => {
    if (!(await confirm({ title: '¿Salir del viaje?', text: 'Vas a dejar de verlo. Te pueden volver a invitar.', ok: 'Salir', danger: true }))) return
    try {
      await api.post(`trips/${trip.id}/leave/`)
      navigate('/')
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const destroy = async () => {
    if (!(await confirm({ title: `¿Borrar «${trip.name}»?`, text: 'Se borra todo: itinerario, gastos, ideas y archivos, para todo el grupo. No se puede deshacer.', ok: 'Borrar para siempre', danger: true }))) return
    await api.del(`trips/${trip.id}/`)
    navigate('/')
  }

  return (
    <main className="page narrow">
      <h1>Grupo y ajustes</h1>

      {canEdit && (
        <section className="card pad mt-16 col gap-12">
          <div className="row between">
            <h3>Link de invitación</h3>
            <span className="grow" />
            <Toggle checked={trip.invite_enabled} onChange={(v) => patchTrip({ invite_enabled: v }, v ? 'Invitaciones activadas' : 'Invitaciones pausadas')} />
          </div>
          {trip.invite_enabled && trip.invite_url ? (
            <>
              <div className="row">
                <input className="input mono small grow" readOnly value={trip.invite_url} onFocus={(e) => e.target.select()} />
                <button className="btn icon" aria-label="Copiar" onClick={() => navigator.clipboard?.writeText(trip.invite_url).then(() => toast('Link copiado', 'ok'))}><Copy size={17} /></button>
              </div>
              <div className="row wrap">
                <button className="btn primary grow" onClick={() => shareInvite(trip, toast)}><Share2 size={17} /> Compartir</button>
                <button className="btn" onClick={regenerate}><RefreshCw size={16} /> Nuevo link</button>
              </div>
              {isOwner && (
                <Field label="Los que entran con el link pueden">
                  <Segmented value={trip.invite_role} onChange={(v) => patchTrip({ invite_role: v })} options={[['editor', 'Editar'], ['viewer', 'Solo ver']]} />
                </Field>
              )}
            </>
          ) : (
            <p className="small muted">El link está pausado: nadie nuevo puede sumarse.</p>
          )}
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>Integrantes · {members.length}</h2>
          {canEdit && <button className="link row gap-4" onClick={() => setGuest(true)}><UserPlus size={16} /> Sumar sin cuenta</button>}
        </div>
        <div className="card">
          {members.map((m) => (
            <div key={m.id} className="list-item" style={{ padding: '12px 14px' }}>
              <Avatar person={m} size={40} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="bold truncate">{m.name}{m.id === me?.id ? ' (vos)' : ''}</div>
                <div className="tiny muted truncate">{m.user ? m.user.email : 'Sin cuenta · se usa para gastos y listas'}</div>
              </div>
              <span className={`chip ${m.role === 'owner' ? 'amber' : m.role === 'viewer' ? '' : 'sky'}`}>
                {m.role === 'owner' && <Crown size={13} />} {ROLES[m.role]}
              </span>
              {canEdit && m.role !== 'owner' && m.id !== me?.id && (
                <button className="iconbtn" onClick={() => setMenu(m)} aria-label="Opciones"><MoreHorizontal size={18} /></button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head"><h2>El viaje</h2></div>
        <div className="card">
          {canEdit && (
            <button className="list-item" style={{ width: '100%', padding: '14px', border: 0, background: 'none', cursor: 'pointer', textAlign: 'left' }} onClick={() => setEditing(true)}>
              <Pencil size={18} /> <span className="grow bold small">Editar nombre, fechas, destino y portada</span>
            </button>
          )}
          {canEdit && (
            <button className="list-item" style={{ width: '100%', padding: '14px', border: 0, background: 'none', cursor: 'pointer', textAlign: 'left' }}
              onClick={() => patchTrip({ archived: !trip.archived }, trip.archived ? 'Viaje restaurado' : 'Viaje archivado')}>
              {trip.archived ? <ArchiveRestore size={18} /> : <Archive size={18} />}
              <span className="grow bold small">{trip.archived ? 'Sacar de archivados' : 'Archivar (ya terminó)'}</span>
            </button>
          )}
          {!isOwner && (
            <button className="list-item" style={{ width: '100%', padding: '14px', border: 0, background: 'none', cursor: 'pointer', textAlign: 'left', color: 'var(--red)' }} onClick={leave}>
              <LogOut size={18} /> <span className="grow bold small">Salir del viaje</span>
            </button>
          )}
          {isOwner && (
            <button className="list-item" style={{ width: '100%', padding: '14px', border: 0, background: 'none', cursor: 'pointer', textAlign: 'left', color: 'var(--red)' }} onClick={destroy}>
              <Trash2 size={18} /> <span className="grow bold small">Borrar el viaje</span>
            </button>
          )}
        </div>
      </section>

      {editing && <TripForm trip={trip} onClose={() => setEditing(false)} onSaved={(t) => { setTrip(t); setEditing(false) }} />}
      {guest && <GuestModal onClose={() => setGuest(false)} onSaved={() => { setGuest(false); reload() }} />}
      {menu && (
        <Modal title={menu.name} onClose={() => setMenu(null)}>
          <div className="col gap-12">
            {isOwner && menu.user && (
              <Field label="Permisos">
                <Segmented value={menu.role} onChange={(role) => memberAction(() => api.patch(`trips/${trip.id}/members/${menu.id}/`, { role }), 'Permisos actualizados')}
                  options={[['editor', 'Puede editar'], ['viewer', 'Solo ver']]} />
              </Field>
            )}
            {isOwner && menu.user && (
              <button className="btn" onClick={async () => {
                if (await confirm({ title: `¿Transferir el viaje a ${menu.name}?`, text: 'Pasa a ser el organizador y vos quedás como editor.', ok: 'Transferir' })) {
                  memberAction(() => api.post(`trips/${trip.id}/members/${menu.id}/transfer/`), 'Viaje transferido')
                }
              }}>
                <Crown size={16} /> Hacer organizador
              </button>
            )}
            {(isOwner || !menu.user) && (
              <button className="btn danger" onClick={async () => {
                if (await confirm({ title: `¿Quitar a ${menu.name}?`, ok: 'Quitar', danger: true })) {
                  memberAction(() => api.del(`trips/${trip.id}/members/${menu.id}/`), 'Integrante quitado')
                }
              }}>
                <Trash2 size={16} /> Quitar del viaje
              </button>
            )}
          </div>
        </Modal>
      )}
    </main>
  )
}

function GuestModal({ onClose, onSaved }) {
  const { trip } = useTrip()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const save = async () => {
    try {
      await api.post(`trips/${trip.id}/members/`, { guest_name: name, role: 'viewer' })
      onSaved()
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <Modal title="Sumar sin cuenta" subtitle="Para chicos, abuelos o quien no use la app: cuenta en gastos, listas y asientos." onClose={onClose}
      footer={<button className="btn primary block" disabled={!name.trim()} onClick={save}>Sumar</button>}>
      <Field label="Nombre"><input className="input big" value={name} onChange={(e) => setName(e.target.value)} placeholder="Abuela Marta" autoFocus /></Field>
      {error && <div className="form-error mt-12">{error}</div>}
    </Modal>
  )
}
