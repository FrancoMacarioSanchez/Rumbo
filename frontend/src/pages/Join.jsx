import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Users, CalendarDays, MapPin, Link2Off } from 'lucide-react'
import { api } from '../lib/api'
import { fmtRange } from '../lib/dates'
import TopBar from '../components/TopBar'
import { RouteDeco } from '../components/TripCover'
import { Empty, Loading, useAsync, useUi } from '../components/ui'

export default function Join() {
  const { code } = useParams()
  const navigate = useNavigate()
  const { toast } = useUi()
  const [joining, setJoining] = useState(false)
  const { data: trip, loading, error } = useAsync(() => api.get(`join/${code}/`), [code])

  if (loading) return <Loading />

  const join = async () => {
    setJoining(true)
    try {
      const r = await api.post(`join/${code}/`)
      toast('¡Te sumaste al viaje! 🎉', 'ok')
      navigate(`/viaje/${r.id}`, { replace: true })
    } catch (e) {
      toast(e.message, 'error')
      setJoining(false)
    }
  }

  return (
    <div className="app-shell">
      <TopBar />
      <main className="page narrow">
        {error || !trip ? (
          <div className="card mt-24">
            <Empty icon={Link2Off} title="Invitación no válida" text={error?.message || 'El link expiró o el organizador lo desactivó. Pedile uno nuevo.'}
              action={<button className="btn" onClick={() => navigate('/')}>Ir a mis viajes</button>} />
          </div>
        ) : (
          <div className="card mt-24" style={{ overflow: 'hidden' }}>
            <div className={`cover cover-${trip.cover} hero-trip`} style={{ borderRadius: 0, boxShadow: 'none' }}>
              <RouteDeco width={240} />
              <span className="emoji">{trip.emoji}</span>
              <div>
                <div className="small bold" style={{ opacity: 0.9 }}>{trip.owner} te invitó a</div>
                <h1 className="mt-8">{trip.name}</h1>
              </div>
            </div>
            <div className="pad col gap-16" style={{ padding: 20 }}>
              <div className="col gap-6 ink2">
                <span className="row gap-6"><CalendarDays size={17} /> {fmtRange(trip.start_date, trip.end_date)}</span>
                {trip.destination && <span className="row gap-6"><MapPin size={17} /> {trip.destination}</span>}
                <span className="row gap-6"><Users size={17} /> {trip.members} {trip.members === 1 ? 'integrante' : 'integrantes'}</span>
              </div>
              {trip.already_member ? (
                <button className="btn primary block" onClick={() => navigate(`/viaje/${trip.id}`)}>Ya estás en este viaje · Abrir</button>
              ) : (
                <button className="btn primary block" disabled={joining} onClick={join}>{joining ? 'Sumándote…' : 'Sumarme al viaje'}</button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
