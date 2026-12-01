// Cliente de la API de Django (sesión + CSRF, mismo origen).

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message)
    this.status = status
    this.data = data
  }
}

function getCookie(name) {
  const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'))
  return m ? decodeURIComponent(m[1]) : ''
}

export const csrfToken = () => getCookie('rumbo_csrftoken')

const FIELD_LABELS = {
  non_field_errors: '',
  detail: '',
}

export function errorMessage(data, fallback = 'Algo salió mal') {
  if (!data) return fallback
  if (typeof data === 'string') return data
  if (Array.isArray(data)) return errorMessage(data[0], fallback)
  if (data.detail) return errorMessage(data.detail, fallback)
  const key = Object.keys(data)[0]
  if (!key) return fallback
  const msg = errorMessage(data[key], fallback)
  const label = FIELD_LABELS[key] ?? ''
  return label ? `${label}: ${msg}` : msg
}

async function request(method, url, body, opts = {}) {
  const headers = { Accept: 'application/json' }
  let payload = body
  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  if (method !== 'GET') headers['X-CSRFToken'] = csrfToken()
  let res
  try {
    res = await fetch(url.startsWith('/') ? url : `/api/${url}`, {
      method,
      headers,
      body: payload,
      credentials: 'same-origin',
      signal: opts.signal,
    })
  } catch (e) {
    if (e.name === 'AbortError') throw e
    throw new ApiError('Sin conexión. Probá de nuevo cuando tengas señal.', 0)
  }
  if (res.status === 204) return null
  const isJson = (res.headers.get('content-type') || '').includes('json')
  const data = isJson ? await res.json().catch(() => null) : null
  if (!res.ok) {
    if (res.status === 403 && data?.detail?.includes?.('credenciales')) {
      window.dispatchEvent(new Event('rumbo:logout'))
    }
    if (res.status === 401) window.dispatchEvent(new Event('rumbo:logout'))
    const msg = data?.offline ? 'Sin conexión: estás viendo lo último guardado.' : errorMessage(data, `Error ${res.status}`)
    throw new ApiError(msg, res.status, data)
  }
  return data
}

export const api = {
  get: (url, opts) => request('GET', url, undefined, opts),
  post: (url, body) => request('POST', url, body ?? {}),
  patch: (url, body) => request('PATCH', url, body),
  put: (url, body) => request('PUT', url, body),
  del: (url) => request('DELETE', url),
}

/** Envía un formulario real (POST) — lo usa el ingreso con Google de allauth. */
export function postForm(action, fields = {}) {
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = action
  const all = { csrfmiddlewaretoken: csrfToken(), ...fields }
  for (const [k, v] of Object.entries(all)) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = k
    input.value = v
    form.appendChild(input)
  }
  document.body.appendChild(form)
  form.submit()
}
