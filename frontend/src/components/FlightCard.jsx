import { useState } from 'react'
import { Plane, RefreshCw, AlertTriangle } from 'lucide-react'
import { api } from '../lib/api'
import { FLIGHT_STATUS } from '../lib/constants'
import { durationLabel, fmtDay, fmtTime, isoToZonedDate, relTime } from '../lib/dates'
import { useUi } from './ui'

function TimeBlock({ label, scheduled, estimated, actual, tz }) {
  const shown = actual || estimated
  const diff = shown && scheduled ? (new Date(shown) - new Date(scheduled)) / 60000 : 0
  return (
    <div>
      <div className="upper muted">{label}</div>
      <div className="t">
        {shown && Math.abs(diff) >= 5 ? (
          <>
            <span className={diff > 0 ? 'late' : 'ontime'}>{fmtTime(shown, tz)}</span>
            <s>{fmtTime(scheduled, tz)}</s>
          </>
        ) : (
          fmtTime(scheduled || shown, tz)
        )}
      </div>
      {scheduled && <div className="tiny muted">{fmtDay(isoToZonedDate(scheduled, tz), { weekday: 'short', month: 'short' })}</div>}
      {diff >= 15 && <div className="tiny late bold">+{Math.round(diff)} min</div>}
    </div>
  )
}

export default function FlightCard({ event, tripId, onChange, onOpen }) {
  const f = event.flight || {}
  const { toast } = useUi()
  const [busy, setBusy] = useState(false)
  const st = FLIGHT_STATUS[f.status] || null
  const depTz = f.dep_tz || event.timezone
  const arrTz = f.arr_tz || event.timezone

  const refresh = async (e) => {
    e.stopPropagation()
    setBusy(true)
    try {
      const updated = await api.post(`trips/${tripId}/events/${event.id}/flight/refresh/`)
      onChange?.(updated)
      toast(updated.flight?.sync_error ? updated.flight.sync_error : 'Vuelo actualizado', updated.flight?.sync_error ? 'error' : 'ok')
    } catch (err) {
      toast(err.status === 429 ? 'Se actualizó hace muy poco. Probá en unos minutos.' : err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const cell = (k, v, highlight) => (
    <div>
      <div className="k">{k}</div>
      <div className={`v ${v ? '' : 'blank'} ${highlight && v ? 'changed' : ''}`}>{v || '—'}</div>
    </div>
  )

  return (
    <div className="bpass" onClick={onOpen} style={{ cursor: onOpen ? 'pointer' : 'default' }}>
      <div className="bpass-top">
        <div className="row between">
          <div className="row gap-6 bold" style={{ minWidth: 0 }}>
            <Plane size={17} style={{ flex: 'none' }} /> <span className="mono">{f.flight_number}</span>
            <span className="truncate" style={{ opacity: 0.85, fontWeight: 600 }}>· {f.airline_name || event.provider || 'Vuelo'}</span>
          </div>
          {st && (
            <span className={`status-pill ${st.tone === 'live' ? 'live' : ''}`} style={st.tone === 'bad' ? { background: '#fff', color: 'var(--red)' } : undefined}>
              <i /> {st.label}
            </span>
          )}
        </div>
        <div className="bpass-route">
          <div>
            <div className="iata">{f.dep_iata || '···'}</div>
            <div className="city truncate">{f.dep_city || f.dep_name || event.location_name || 'Origen'}</div>
          </div>
          <div className="plane">
            <Plane size={18} />
            <div className="line" />
            <span>{durationLabel(f.dep_scheduled || event.start, f.arr_scheduled || event.end)}</span>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="iata">{f.arr_iata || '···'}</div>
            <div className="city truncate">{f.arr_city || f.arr_name || event.end_location_name || 'Destino'}</div>
          </div>
        </div>
      </div>

      <div className="times">
        <TimeBlock label="Sale" scheduled={f.dep_scheduled || event.start} estimated={f.dep_estimated} actual={f.dep_actual} tz={depTz} />
        <div style={{ textAlign: 'right' }}>
          <TimeBlock label="Llega" scheduled={f.arr_scheduled || event.end} estimated={f.arr_estimated} actual={f.arr_actual} tz={arrTz} />
        </div>
      </div>

      <div className="bpass-tear" style={{ marginTop: 10 }} />
      <div className="bpass-grid">
        {cell('Terminal', f.dep_terminal)}
        {cell('Puerta', f.dep_gate, true)}
        {cell('Llegada', f.arr_terminal ? `T ${f.arr_terminal}` : '')}
        {cell('Cinta', f.arr_baggage, true)}
      </div>

      <div className="bpass-foot">
        <span className="tiny muted">
          {f.sync_error ? (
            <span className="row gap-4" style={{ color: 'var(--amber)' }}><AlertTriangle size={14} /> {f.sync_error}</span>
          ) : f.last_synced_at ? (
            <>En vivo · actualizado {relTime(f.last_synced_at)}{f.dep_checkin ? ` · check-in ${f.dep_checkin}` : ''}</>
          ) : (
            'Datos cargados a mano'
          )}
        </span>
        {f.tracking !== false && !f.finished && (
          <button className="btn sm" onClick={refresh} disabled={busy}>
            <RefreshCw size={15} className={busy ? 'spin' : ''} style={busy ? { animation: 'spin .8s linear infinite' } : undefined} /> Actualizar
          </button>
        )}
      </div>
    </div>
  )
}
