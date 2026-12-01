import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Compass, Archive, CalendarDays, MapPin } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmtRange, tripPhase } from '../lib/dates'
import { plural } from '../lib/format'
import TopBar from '../components/TopBar'
import TripForm from '../components/TripForm'
import { RouteDeco } from '../components/TripCover'
import { AvatarStack, Empty, Skeleton, useAsync } from '../components/ui'

function phaseLabel(trip) {
  const p = tripPhase(trip)
  if (p.phase === 'before') return p.days === 1 ? '¡Mañana!' : `Faltan ${p.days} días`
  if (p.phase === 'during') return `Día ${p.day} de ${p.total}`
  if (p.phase === 'after') return 'Terminado'
  return 'Sin fecha'
}

export function TripCard({ trip }) {
  return (
    <Link to={`/viaje/${trip.id}`} className="trip-card">
      <div className={`cover cover-${trip.cover}`}>
        <RouteDeco width={150} />
        <div className="row between top">
          <span className="emoji">{trip.emoji}</span>
          <span className="status-pill">{phaseLabel(trip)}</span>
        </div>
        <div className="bold truncate" style={{ fontSize: 19 }}>{trip.name}</div>
      </div>
      <div className="body">
        <div className="row between">
          <div className="col gap-4 grow" style={{ minWidth: 0 }}>
            <span className="row gap-6 small ink2"><CalendarDays size={15} /> {fmtRange(trip.start_date, trip.end_date)}</span>
            {trip.destination && <span className="row gap-6 small muted truncate"><MapPin size={15} /> <span className="truncate">{trip.destination}</span></span>}
          </div>
          <AvatarStack people={trip.members} max={4} size={28} />
        </div>
      </div>
    </Link>
  )
}

function NextTripHero({ trip }) {
  const p = tripPhase(trip)
  return (
    <Link to={`/viaje/${trip.id}`} className={`cover cover-${trip.cover} hero-trip`} style={{ textDecoration: 'none' }}>
      <RouteDeco width={260} />
      <div className="row between top">
        <div>
          <div className="small bold" style={{ opacity: 0.9 }}>{p.phase === 'during' ? 'Estás de viaje' : 'Tu próximo viaje'}</div>
          <h1 className="mt-8" style={{ fontSize: 30 }}>{trip.name}</h1>
          <div className="mt-4" style={{ opacity: 0.9, fontWeight: 600 }}>{fmtRange(trip.start_date, trip.end_date)}{trip.destination ? ` · ${trip.destination}` : ''}</div>
        </div>
        <span className="emoji">{trip.emoji}</span>
      </div>
      <div className="row between mt-16">
        {p.phase === 'before' ? (
          <div className="countdown">
            <div className="n"><b>{p.days}</b><span>{p.days === 1 ? 'día' : 'días'}</span></div>
            <div className="n"><b>{trip.members.length}</b><span>viajeros</span></div>
          </div>
        ) : p.phase === 'during' ? (
          <div className="countdown"><div className="n"><b>{p.day}/{p.total}</b><span>día</span></div></div>
        ) : <span />}
        <AvatarStack people={trip.members} max={5} size={34} />
      </div>
    </Link>
  )
}

export default function Trips() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [showArchived, setShowArchived] = useState(false)
  const [creating, setCreating] = useState(false)
  const { data: trips, loading } = useAsync(() => api.get(`trips/${showArchived ? '?archived=1' : ''}`), [showArchived])

  const list = trips || []
  const active = list.filter((t) => !t.archived)
  const upcoming = active
    .filter((t) => ['before', 'during'].includes(tripPhase(t).phase))
    .sort((a, b) => (a.start_date || '').localeCompare(b.start_date || ''))
  const hero = upcoming[0]
  const rest = active.filter((t) => t !== hero)
  const archived = list.filter((t) => t.archived)
  const firstName = (user?.name || '').split(' ')[0]

  return (
    <div className="app-shell">
      <TopBar />
      <main className="page">
        <div className="row between">
          <div>
            <h1>Hola{firstName ? `, ${firstName}` : ''} 👋</h1>
            <p className="muted mt-4">{active.length ? `Tenés ${plural(active.length, 'viaje', 'viajes')} en marcha` : '¿A dónde se van?'}</p>
          </div>
          <button className="btn primary hide-mobile" onClick={() => setCreating(true)}><Plus size={18} /> Nuevo viaje</button>
        </div>

        {loading && !trips ? (
          <div className="col mt-24"><Skeleton h={190} /><div className="trip-grid"><Skeleton h={200} /><Skeleton h={200} /></div></div>
        ) : !active.length && !showArchived ? (
          <div className="card mt-24">
            <Empty icon={Compass} title="Tu primer viaje empieza acá"
              text="Creá el viaje, invitá al grupo con un link y empiecen a cargar vuelos, alojamientos, ideas y gastos."
              action={<button className="btn primary" onClick={() => setCreating(true)}><Plus size={18} /> Crear un viaje</button>} />
          </div>
        ) : (
          <>
            {hero && <div className="mt-24"><NextTripHero trip={hero} /></div>}
            {rest.length > 0 && (
              <div className="section">
                <div className="section-head"><h2>{hero ? 'Otros viajes' : 'Tus viajes'}</h2></div>
                <div className="trip-grid">{rest.map((t) => <TripCard key={t.id} trip={t} />)}</div>
              </div>
            )}
          </>
        )}

        <div className="section center">
          <button className="btn ghost sm" onClick={() => setShowArchived((v) => !v)}>
            <Archive size={16} /> {showArchived ? 'Ocultar archivados' : 'Ver viajes archivados'}
          </button>
        </div>
        {showArchived && (
          <div className="section">
            {archived.length ? (
              <div className="trip-grid" style={{ opacity: 0.85 }}>{archived.map((t) => <TripCard key={t.id} trip={t} />)}</div>
            ) : (
              <p className="muted center small">No hay viajes archivados.</p>
            )}
          </div>
        )}
      </main>
      <button className="fab hide-desktop" style={{ bottom: 'calc(24px + var(--safe-bottom))' }} onClick={() => setCreating(true)} aria-label="Nuevo viaje"><Plus size={28} /></button>
      {creating && <TripForm onClose={() => setCreating(false)} onSaved={(t) => navigate(`/viaje/${t.id}`)} />}
    </div>
  )
}
