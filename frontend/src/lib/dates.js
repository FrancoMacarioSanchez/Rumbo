// Fechas con zona horaria: cada evento se muestra en la hora local del lugar.

const LOCALE = 'es-AR'
export const BROWSER_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone

function parts(date, tz) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23',
  })
  const o = {}
  for (const p of f.formatToParts(date)) o[p.type] = p.value
  return o
}

function tzOffsetMs(date, tz) {
  const p = parts(date, tz)
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
  return asUtc - Math.floor(date.getTime() / 1000) * 1000
}

/** "2026-12-20T14:30" (hora de pared en tz) → ISO UTC */
export function zonedInputToIso(value, tz) {
  if (!value) return null
  const [d, t = '00:00'] = value.split('T')
  const [y, m, day] = d.split('-').map(Number)
  const [hh, mm] = t.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, day, hh, mm)
  let off = tzOffsetMs(new Date(guess), tz)
  let ts = guess - off
  const off2 = tzOffsetMs(new Date(ts), tz)
  if (off2 !== off) ts = guess - off2
  return new Date(ts).toISOString()
}

/** ISO → "2026-12-20T14:30" en tz (para <input type="datetime-local">) */
export function isoToZonedInput(iso, tz) {
  if (!iso) return ''
  const p = parts(new Date(iso), tz)
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

/** ISO → "2026-12-20" en tz */
export function isoToZonedDate(iso, tz) {
  if (!iso) return ''
  const p = parts(new Date(iso), tz)
  return `${p.year}-${p.month}-${p.day}`
}

export function fmtTime(iso, tz) {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(LOCALE, { timeZone: tz || undefined, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))
}

export function fmtDateTime(iso, tz) {
  if (!iso) return '—'
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: tz || undefined, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(iso))
}

/** "2026-12-20" → Date a mediodía UTC (evita corrimientos de día) */
export const dateOnly = (s) => (s ? new Date(`${s}T12:00:00Z`) : null)

export function fmtDay(s, opts = {}) {
  if (!s) return ''
  return new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', ...opts }).format(dateOnly(s))
}

export function fmtShort(s) {
  if (!s) return ''
  return new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(dateOnly(s)).replace('.', '')
}

export function fmtRange(a, b) {
  if (!a && !b) return 'Fechas a definir'
  if (a && !b) return `Desde el ${fmtShort(a)}`
  if (!a && b) return `Hasta el ${fmtShort(b)}`
  const y1 = a.slice(0, 4), y2 = b.slice(0, 4)
  const thisYear = String(new Date().getFullYear())
  const suffix = y2 !== thisYear ? ` ${y2}` : ''
  if (a === b) return fmtShort(a) + suffix
  return `${fmtShort(a)}${y1 !== y2 ? ' ' + y1 : ''} – ${fmtShort(b)}${suffix}`
}

export function todayIn(tz) {
  return isoToZonedDate(new Date().toISOString(), tz || BROWSER_TZ)
}

export function daysBetween(a, b) {
  return Math.round((dateOnly(b) - dateOnly(a)) / 86400000)
}

/** Estado del viaje respecto de hoy */
export function tripPhase(trip) {
  const today = todayIn(trip.timezone)
  if (!trip.start_date) return { phase: 'undated' }
  const end = trip.end_date || trip.start_date
  if (today < trip.start_date) return { phase: 'before', days: daysBetween(today, trip.start_date) }
  if (today > end) return { phase: 'after', days: daysBetween(end, today) }
  return { phase: 'during', day: daysBetween(trip.start_date, today) + 1, total: daysBetween(trip.start_date, end) + 1 }
}

export function relTime(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' })
  if (Math.abs(diff) < 60) return 'recién'
  if (Math.abs(diff) < 3600) return rtf.format(-Math.round(diff / 60), 'minute')
  if (Math.abs(diff) < 86400) return rtf.format(-Math.round(diff / 3600), 'hour')
  if (Math.abs(diff) < 86400 * 30) return rtf.format(-Math.round(diff / 86400), 'day')
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' }).format(new Date(iso))
}

export function durationLabel(aIso, bIso) {
  if (!aIso || !bIso) return ''
  const mins = Math.round((new Date(bIso) - new Date(aIso)) / 60000)
  if (mins <= 0) return ''
  const h = Math.floor(mins / 60), m = mins % 60
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`
}

export const COMMON_TZ = [
  'America/Argentina/Buenos_Aires', 'America/Santiago', 'America/Montevideo', 'America/Sao_Paulo', 'America/Asuncion',
  'America/Lima', 'America/Bogota', 'America/Mexico_City', 'America/Cancun', 'America/New_York', 'America/Chicago',
  'America/Los_Angeles', 'America/Panama', 'America/Punta_Cana', 'Europe/Madrid', 'Europe/Lisbon', 'Europe/London',
  'Europe/Paris', 'Europe/Rome', 'Europe/Berlin', 'Europe/Amsterdam', 'Europe/Athens', 'Europe/Istanbul', 'Asia/Dubai',
  'Asia/Bangkok', 'Asia/Tokyo', 'Australia/Sydney', 'UTC',
]

export function tzLabel(tz) {
  if (!tz) return ''
  const city = tz.split('/').pop().replace(/_/g, ' ')
  try {
    const off = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' })
      .formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value
    return `${city} (${off})`
  } catch {
    return city
  }
}
