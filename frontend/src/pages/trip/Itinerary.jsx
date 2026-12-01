import { useMemo, useState } from 'react'
import { Plus, CalendarDays, Hotel } from 'lucide-react'
import { api } from '../../lib/api'
import { KINDS } from '../../lib/constants'
import { daysBetween, fmtDay, isoToZonedDate, todayIn } from '../../lib/dates'
import FlightCard from '../../components/FlightCard'
import AdCard from '../../components/AdCard'
import { EventDetail, EventForm, EventRow } from '../../components/events'
import { Empty, Skeleton, useAsync } from '../../components/ui'
import { useTrip } from './TripLayout'

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

function addDays(d, n) {
  const x = new Date(`${d}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}

export default function Itinerary() {
  const { trip, canEdit } = useTrip()
  const { data: events, loading, reload, setData } = useAsync(() => api.get(`trips/${trip.id}/events/`), [trip.id])
  const [filter, setFilter] = useState('')
  const [adding, setAdding] = useState(null) // {date}
  const [open, setOpen] = useState(null)

  const days = useMemo(() => {
    const list = (events || []).filter((e) => !filter || e.kind === filter)
    const map = {}
    for (const e of list) {
      const d = isoToZonedDate(e.start, e.timezone || trip.timezone)
      ;(map[d] ||= []).push(e)
    }
    // Días del viaje sin nada cargado también se muestran (para planear)
    if (!filter && trip.start_date && trip.end_date && daysBetween(trip.start_date, trip.end_date) <= 60) {
      for (let d = trip.start_date; d <= trip.end_date; d = addDays(d, 1)) map[d] ||= []
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b))
  }, [events, filter, trip])

  const lodgings = (events || []).filter((e) => e.kind === 'lodging' && e.end)
  const sleepingAt = (day) =>
    lodgings.find((l) => {
      const tz = l.timezone || trip.timezone
      return isoToZonedDate(l.start, tz) < day && isoToZonedDate(l.end, tz) > day
    })

  const today = todayIn(trip.timezone)
  const replace = (e) => setData((list) => list.map((x) => (x.id === e.id ? e : x)))

  return (
    <main className="page narrow">
      <div className="row between">
        <h1>Itinerario</h1>
        {canEdit && <button className="btn primary hide-mobile" onClick={() => setAdding({})}><Plus size={18} /> Agregar</button>}
      </div>
      <div className="chips mt-16">
        <button className={`chip click ${!filter ? 'sel' : ''}`} onClick={() => setFilter('')}>Todo</button>
        {Object.entries(KINDS).map(([k, v]) => (
          <button key={k} className={`chip click ${filter === k ? 'sel' : ''}`} onClick={() => setFilter(filter === k ? '' : k)}>
            <v.icon size={14} /> {v.label}
          </button>
        ))}
      </div>

      {loading && !events ? (
        <div className="col mt-24"><Skeleton h={90} /><Skeleton h={90} /><Skeleton h={90} /></div>
      ) : !days.length ? (
        <div className="card mt-24">
          <Empty icon={CalendarDays} title={filter ? `No hay ${KINDS[filter].label.toLowerCase()}s cargados` : 'El itinerario está vacío'}
            text="Agregá vuelos, alojamientos, traslados y actividades. Todo el grupo lo ve al instante."
            action={canEdit && <button className="btn primary" onClick={() => setAdding({})}><Plus size={18} /> Agregar algo</button>} />
        </div>
      ) : (
        days.map(([day, list], dayIndex) => {
          const n = trip.start_date ? daysBetween(trip.start_date, day) + 1 : null
          const stay = sleepingAt(day)
          const adHere = dayIndex === Math.min(1, days.length - 1)
          return (
            <section key={day} className="day" id={`d-${day}`}>
              <div className="day-head">
                {n > 0 && (!trip.end_date || day <= trip.end_date) && <span className="dnum">Día {n}</span>}
                <h3>{cap(fmtDay(day))}</h3>
                {day === today && <span className="chip brand">Hoy</span>}
              </div>
              {stay && (
                <button className="chip click mt-4" style={{ marginBottom: 8 }} onClick={() => setOpen(stay)}>
                  <Hotel size={14} /> Duermen en {stay.title}
                </button>
              )}
              {list.length ? (
                <div className="timeline">
                  {list.map((e) => (
                    <div key={e.id} className={`tl-item k-${e.kind}`}>
                      <span className="tl-dot k-dot" />
                      {e.kind === 'flight' && e.flight ? (
                        <FlightCard event={e} tripId={trip.id} onChange={replace} onOpen={() => setOpen(e)} />
                      ) : (
                        <EventRow event={e} onOpen={() => setOpen(e)} />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                canEdit && (
                  <button className="card pad row" style={{ width: '100%', borderStyle: 'dashed', cursor: 'pointer', background: 'transparent' }}
                    onClick={() => setAdding({ date: day })}>
                    <Plus size={18} color="var(--muted)" /> <span className="muted small bold">Agregar algo para este día</span>
                  </button>
                )
              )}
              {adHere && <AdCard ubicacion="itinerario" />}
            </section>
          )
        })
      )}

      {canEdit && <button className="fab hide-desktop" onClick={() => setAdding({})} aria-label="Agregar"><Plus size={28} /></button>}
      {adding && (
        <EventForm defaultDate={adding.date} onClose={() => setAdding(null)}
          onSaved={(e) => { setAdding(null); setData((l) => [...(l || []), e]); reload() }} />
      )}
      {open && (
        <EventDetail event={open} onClose={() => setOpen(null)} onChanged={replace}
          onDeleted={(e) => setData((l) => l.filter((x) => x.id !== e.id))} />
      )}
    </main>
  )
}
