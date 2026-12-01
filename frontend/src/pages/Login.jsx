import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { Plane, Users, Wallet, Lightbulb } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { Loading, useUi } from '../components/ui'

export function GoogleG({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

function RouteArt() {
  return (
    <svg viewBox="0 0 420 260" width="100%" style={{ maxWidth: 520 }} className="floaty" aria-hidden="true">
      <path d="M30 210 C 110 120, 190 250, 260 140 S 380 60, 395 40" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 14" opacity=".85" />
      <circle cx="30" cy="210" r="12" fill="#fff" />
      <circle cx="30" cy="210" r="22" fill="#fff" opacity=".25" />
      <g transform="translate(250 112)">
        <rect x="-38" y="-24" width="76" height="48" rx="14" fill="#FFC233" />
        <text x="0" y="7" textAnchor="middle" fontSize="20" fontWeight="800" fill="#0F1F4B" fontFamily="Plus Jakarta Sans, sans-serif">BRC</text>
      </g>
      <g transform="translate(395 40) rotate(-30)">
        <path d="M0 0 L-30 -10 L-26 0 L-30 10 Z" fill="#fff" />
      </g>
      <g transform="translate(120 70)">
        <circle r="26" fill="#fff" opacity=".18" />
        <text y="9" textAnchor="middle" fontSize="26">🏔️</text>
      </g>
      <g transform="translate(330 200)">
        <circle r="26" fill="#fff" opacity=".18" />
        <text y="9" textAnchor="middle" fontSize="26">🏖️</text>
      </g>
    </svg>
  )
}

const FEATURES = [
  [Plane, 'Vuelos en vivo', 'Horario, puerta de embarque y cinta de equipaje, actualizados solos.'],
  [Users, 'Todo el grupo en un lugar', 'Itinerario, hoteles, traslados, documentos e info importante.'],
  [Lightbulb, 'Ideas y votación', 'Propongan planes y decidan entre todos.'],
  [Wallet, 'Gastos compartidos', 'Quién pagó qué y cuánto debe cada uno, en cualquier moneda.'],
]

export default function Login() {
  const { user, loading, config, loginWithGoogle, devLogin } = useAuth()
  const [params] = useSearchParams()
  const { toast } = useUi()
  const [email, setEmail] = useState('')
  const next = params.get('next') || '/app/'
  const appName = config?.app_name || 'Rumbo'

  if (loading) return <Loading />
  if (user) return <Navigate to={next.replace(/^\/app/, '') || '/'} replace />

  return (
    <div className="login">
      <div className="login-art cover cover-night">
        <div className="brand" style={{ color: '#fff' }}>
          <img src="/app/icons/icon.svg" alt="" style={{ borderRadius: 10, boxShadow: '0 6px 16px rgba(0,0,0,.18)' }} />
          {appName}
        </div>
        <RouteArt />
        <div>
          <h1>Planeen el viaje juntos.</h1>
          <p className="mt-12" style={{ fontSize: 17, opacity: 0.92, maxWidth: 460 }}>
            Vuelos, hoteles, rutas, ideas y gastos del grupo en una sola app — también sin señal.
          </p>
        </div>
      </div>

      <div className="login-panel">
        <h2 style={{ fontSize: 26 }}>Empezá a organizar</h2>
        <p className="muted mt-8">Entrá o creá tu cuenta en un toque, con tu cuenta de Google.</p>

        <div className="mt-24">
          <button className="gbtn" onClick={() => loginWithGoogle(next)} disabled={config && !config.google_enabled}>
            <GoogleG size={22} /> Continuar con Google
          </button>
          {config && !config.google_enabled && (
            <p className="form-error mt-12">Falta configurar GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el servidor.</p>
          )}
          <p className="tiny muted center mt-12">
            Si es tu primera vez, la cuenta se crea sola. Al continuar aceptás los{' '}
            <a href="/terminos/" className="link tiny">Términos y condiciones</a> y la{' '}
            <a href="/privacidad/" className="link tiny">Política de privacidad</a>.
          </p>
        </div>

        {config?.dev_login && (
          <form
            className="card pad mt-24"
            style={{ borderStyle: 'dashed' }}
            onSubmit={async (e) => {
              e.preventDefault()
              try {
                await devLogin(email)
              } catch (err) {
                toast(err.message, 'error')
              }
            }}>
            <div className="upper muted">Modo desarrollo</div>
            <div className="row mt-8">
              <input className="input grow" type="email" placeholder="email@prueba.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <button className="btn dark">Entrar</button>
            </div>
          </form>
        )}

        <div className="col gap-16 mt-24">
          {FEATURES.map(([Icon, title, text]) => (
            <div className="feature" key={title}>
              <div className="fi"><Icon size={19} /></div>
              <div>
                <div className="bold">{title}</div>
                <div className="muted small">{text}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
