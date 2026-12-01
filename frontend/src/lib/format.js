export function money(value, currency = 'ARS', opts = {}) {
  const n = Number(value || 0)
  try {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency', currency, maximumFractionDigits: Number.isInteger(n) && !opts.cents ? 0 : 2, minimumFractionDigits: 0,
    }).format(n)
  } catch {
    return `${currency} ${n.toFixed(2)}`
  }
}

export function fileSize(bytes) {
  if (!bytes) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function mapsUrl({ lat, lng, q }) {
  if (lat != null && lng != null) return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q || '')}`
}

export function linkify(text) {
  if (!text) return []
  const re = /(https?:\/\/[^\s]+)/g
  const out = []
  let last = 0
  let m
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push({ url: m[1] })
    last = m.index + m[1].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
