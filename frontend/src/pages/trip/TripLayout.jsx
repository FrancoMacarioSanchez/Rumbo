import { createContext, useContext, useState } from 'react'
import { NavLink, Outlet, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, Home, CalendarDays, Lightbulb, Wallet, Menu, Map as MapIcon, ListChecks, FileText, Info, Users,
} from 'lucide-react'
import { api } from '../../lib/api'
import { fmtRange } from '../../lib/dates'
import TopBar from '../../components/TopBar'
import { Empty, Loading, Modal, useAsync } from '../../components/ui'

const TripCtx = createContext(null)
export const useTrip = () => useContext(TripCtx)

const NAV = [
  ['', 'Resumen', Home],
  ['itinerario', 'Itinerario', CalendarDays],
  ['ideas', 'Ideas', Lightbulb],
  ['gastos', 'Gastos', Wallet],
  ['mapa', 'Mapa', MapIcon],
  ['listas', 'Listas', ListChecks],
  ['documentos', 'Documentos', FileText],
  ['info', 'Info útil', Info],
  ['grupo', 'Grupo y ajustes', Users],
]
const BOTTOM = NAV.slice(0, 4)
const MORE = NAV.slice(4)

export default function TripLayout() {
  const { tripId } = useParams()
  const navigate = useNavigate()
  const [more, setMore] = useState(false)
  const { data: trip, loading, error, reload, setData } = useAsync(() => api.get(`trips/${tripId}/`), [tripId])

  if (loading && !trip) return <Loading />
  if (error && !trip) {
    return (
      <div className="app-shell">
        <TopBar />
        <main className="page narrow">
          <div className="card mt-24">
            <Empty icon={MapIcon} title="No encontramos el viaje" text="Puede que te hayan quitado o que el link esté mal."
              action={<button className="btn" onClick={() => navigate('/')}>Mis viajes</button>} />
          </div>
        </main>
      </div>
    )
  }

  const me = trip.members.find((m) => m.id === trip.my_member_id)
  const canEdit = ['owner', 'editor'].includes(trip.my_role)
  const ctx = { trip, reload, setTrip: setData, me, members: trip.members, canEdit, isOwner: trip.my_role === 'owner', base: `/viaje/${trip.id}` }
  const to = (p) => (p ? `/viaje/${trip.id}/${p}` : `/viaje/${trip.id}`)

  return (
    <TripCtx.Provider value={ctx}>
      <div className="trip-layout">
        <aside className="sidebar">
          <NavLink to="/" className="row" style={{ padding: '6px 10px 14px', fontWeight: 700, color: 'var(--muted)' }} end>
            <ArrowLeft size={18} /> Mis viajes
          </NavLink>
          <div className={`cover cover-${trip.cover}`} style={{ borderRadius: 18, padding: 14, marginBottom: 12 }}>
            <div style={{ fontSize: 28 }}>{trip.emoji}</div>
            <div className="bold mt-8" style={{ fontSize: 16, lineHeight: 1.2 }}>{trip.name}</div>
            <div className="tiny mt-4" style={{ opacity: 0.9 }}>{fmtRange(trip.start_date, trip.end_date)}</div>
          </div>
          {NAV.map(([p, label, Icon]) => (
            <NavLink key={p} to={to(p)} end={!p} className={({ isActive }) => (isActive ? 'on' : '')}>
              <Icon size={19} /> {label}
            </NavLink>
          ))}
        </aside>

        <div style={{ minWidth: 0 }}>
          <TopBar
            left={<button className="iconbtn hide-desktop" onClick={() => navigate('/')} aria-label="Mis viajes"><ArrowLeft size={22} /></button>}
            title={<span className="row gap-6"><span>{trip.emoji}</span><span className="truncate">{trip.name}</span></span>}
          />
          <Outlet />
        </div>
      </div>

      <nav className="bottomnav">
        {BOTTOM.map(([p, label, Icon]) => (
          <NavLink key={p} to={to(p)} end={!p} className={({ isActive }) => (isActive ? 'on' : '')}>
            <Icon size={22} /> {label}
          </NavLink>
        ))}
        <button onClick={() => setMore(true)}><Menu size={22} /> Más</button>
      </nav>

      {more && (
        <Modal title="Más del viaje" onClose={() => setMore(false)}>
          <div className="grid3">
            {MORE.map(([p, label, Icon]) => (
              <button key={p} className="card pad col" style={{ alignItems: 'center', gap: 8, cursor: 'pointer' }}
                onClick={() => { setMore(false); navigate(to(p)) }}>
                <Icon size={24} color="var(--brand-2)" />
                <span className="small bold center">{label}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </TripCtx.Provider>
  )
}
