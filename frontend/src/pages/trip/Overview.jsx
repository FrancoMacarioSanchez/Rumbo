import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Plane, Hotel, Car, Ticket, UtensilsCrossed, MapPin, Sparkles, Users, Pencil, Trash2, Lightbulb, CheckCircle2,
  CalendarDays, Wallet, ListChecks, FileText, Info, LogOut, Crown, Share2, Copy, Pin, ThumbsUp, Bell,
} from 'lucide-react'
import { api } from '../../lib/api'
import { fmtRange, relTime, tripPhase } from '../../lib/dates'
import { money } from '../../lib/format'
import { NOTE_CATS } from '../../lib/constants'
import { RouteDeco } from '../../components/TripCover'
import FlightCard from '../../components/FlightCard'
import AdCard from '../../components/AdCard'
import { EventDetail, EventRow } from '../../components/events'
import { AvatarStack, CountUp, Skeleton, useAsync, useUi } from '../../components/ui'
import { useTrip } from './TripLayout'

export const FEED_ICONS = {
  plane: Plane, hotel: Hotel, car: Car, ticket: Ticket, food: UtensilsCrossed, pin: MapPin, sparkles: Sparkles,
  users: Users, edit: Pencil, trash: Trash2, idea: Lightbulb, check: CheckCircle2, calendar: CalendarDays,
  money: Wallet, list: ListChecks, file: FileText, info: Info, logout: LogOut, crown: Crown,
}

export function shareInvite(trip, toast) {
  const text = `¡Sumate a «${trip.name}» en Rumbo! Ahí organizamos vuelos, alojamiento, ideas y gastos del viaje.`
  if (navigator.share) {
    navigator.share({ title: trip.name, text, url: trip.invite_url }).catch(() => {})
  } else {
    navigator.clipboard?.writeText(`${text} ${trip.invite_url}`).then(() => toast('Link copiado', 'ok'))
  }
}

export default function Overview() {
  const { trip, base, members, canEdit } = useTrip()
  const { toast } = useUi()
  const { data, loading, reload } = useAsync(() => api.get(`trips/${trip.id}/overview/`), [trip.id])
  const [open, setOpen] = useState(null)
  const p = tripPhase(trip)

  return (
    <main className="page">
      <section className={`cover cover-${trip.cover} hero-trip`}>
        <RouteDeco width={280} />
        <div className="row between top">
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontSize: 30 }}>{trip.name}</h1>
            <div className="mt-4" style={{ opacity: 0.92, fontWeight: 600 }}>
              {fmtRange(trip.start_date, trip.end_date)}{trip.destination ? ` · ${trip.destination}` : ''}
            </div>
          </div>
          <span className="emoji">{trip.emoji}</span>
        </div>
        <div className="row between mt-16 wrap">
          <div className="countdown">
            {p.phase === 'before' && <div className="n"><b>{p.days}</b><span>{p.days === 1 ? 'día' : 'días'} para salir</span></div>}
            {p.phase === 'during' && <div className="n"><b>{p.day}/{p.total}</b><span>día del viaje</span></div>}
            {p.phase === 'after' && <div className="n"><b>✓</b><span>terminado</span></div>}
            <div className="n"><b>{members.length}</b><span>viajeros</span></div>
          </div>
          <Link to={`${base}/grupo`}><AvatarStack people={members} max={5} size={34} /></Link>
        </div>
      </section>

      {trip.description && <p className="ink2 mt-16" style={{ whiteSpace: 'pre-wrap' }}>{trip.description}</p>}

      {members.length < 2 && canEdit && trip.invite_url && (
        <div className="card pad mt-16 row" style={{ background: 'var(--sky-soft)', borderColor: 'transparent' }}>
          <Users size={22} color="var(--sky)" />
          <div className="grow">
            <div className="bold">Invitá al grupo</div>
            <div className="small ink2">Mandales el link y se suman con su cuenta de Google.</div>
          </div>
          <button className="btn sm dark" onClick={() => shareInvite(trip, toast)}>
            {navigator.share ? <Share2 size={15} /> : <Copy size={15} />} Invitar
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="col mt-24"><Skeleton h={220} /><Skeleton h={90} /><Skeleton h={90} /></div>
      ) : data && (
        <div style={{ display: 'grid', gap: 24, gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', alignItems: 'start' }} className="mt-8">
          <div>
            {data.flights.length > 0 && (
              <div className="section">
                <div className="section-head"><h2>Vuelos</h2><Link to={`${base}/itinerario`}>Ver todos</Link></div>
                <div className="col gap-16">
                  {data.flights.map((e) => (
                    <FlightCard key={e.id} event={e} tripId={trip.id} onChange={reload} onOpen={() => setOpen(e)} />
                  ))}
                </div>
              </div>
            )}

            <div className="section">
              <div className="section-head"><h2>Lo que viene</h2><Link to={`${base}/itinerario`}>Itinerario</Link></div>
              {data.upcoming.filter((e) => e.kind !== 'flight').length ? (
                <div className="col">
                  {data.upcoming.filter((e) => e.kind !== 'flight').map((e) => <EventRow key={e.id} event={e} onOpen={() => setOpen(e)} />)}
                </div>
              ) : (
                <Link to={`${base}/itinerario`} className="card pad row" style={{ textDecoration: 'none' }}>
                  <CalendarDays size={22} color="var(--brand-2)" />
                  <span className="grow ink2 small">Todavía no hay nada próximo. Sumá vuelos, alojamiento y actividades.</span>
                </Link>
              )}
            </div>

            <AdCard ubicacion="resumen" />

            {data.top_ideas.length > 0 && (
              <div className="section">
                <div className="section-head"><h2>Ideas más votadas</h2><Link to={`${base}/ideas`}>Votar</Link></div>
                <div className="card">
                  {data.top_ideas.map((i) => (
                    <Link key={i.id} to={`${base}/ideas`} className="list-item" style={{ padding: '12px 16px', textDecoration: 'none' }}>
                      <Lightbulb size={18} color="var(--amber)" />
                      <span className="grow bold small truncate">{i.title}</span>
                      <span className="chip green"><ThumbsUp size={13} /> {i.score}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            {Object.keys(data.my_balance).length > 0 && (
              <div className="section">
                <Link to={`${base}/gastos`} className="card pad row" style={{ textDecoration: 'none' }}>
                  <Wallet size={22} color="var(--brand-2)" />
                  <div className="grow">
                    <div className="small muted bold">Tu saldo</div>
                    {Object.entries(data.my_balance).map(([cur, v]) => (
                      <div key={cur} className={`money ${Number(v) >= 0 ? 'pos' : 'neg'}`} style={{ fontSize: 18 }}>
                        {Number(v) >= 0 ? 'Te deben ' : 'Debés '}<CountUp value={Math.abs(Number(v))} format={(x) => money(Math.round(x), cur)} />
                      </div>
                    ))}
                  </div>
                </Link>
              </div>
            )}

            {data.pinned.length > 0 && (
              <div className="section">
                <div className="section-head"><h2>Info importante</h2><Link to={`${base}/info`}>Ver todo</Link></div>
                <div className="col">
                  {data.pinned.map((n) => {
                    const C = NOTE_CATS[n.category] || NOTE_CATS.general
                    return (
                      <div key={n.id} className="card pad">
                        <div className="row gap-6"><span className={`chip ${C.color}`}><C.icon size={13} /> {C.label}</span><Pin size={14} className="muted" /></div>
                        <div className="bold mt-8">{n.title}</div>
                        {n.body && <div className="note-body mt-4">{n.body}</div>}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="section">
              <div className="section-head"><h2>Novedades</h2><Bell size={18} className="muted" /></div>
              <div className="card pad">
                {data.activity.length === 0 && <p className="muted small">Sin novedades todavía.</p>}
                {data.activity.map((a) => {
                  const I = FEED_ICONS[a.icon] || Info
                  return (
                    <div key={a.id} className={`feed-item ${a.important ? 'important' : ''}`}>
                      <span className="fi"><I size={16} /></span>
                      <div className="grow">
                        <div className={`small ${a.important ? 'bold' : ''}`}>{a.text}</div>
                        <div className="tiny muted">{relTime(a.created_at)}</div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {open && <EventDetail event={open} onClose={() => setOpen(null)} onChanged={reload} onDeleted={reload} />}
    </main>
  )
}
