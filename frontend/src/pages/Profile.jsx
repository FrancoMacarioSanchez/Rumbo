import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, LogOut, Download } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { getConsent, setConsent } from '../lib/meta'
import TopBar from '../components/TopBar'
import { Avatar, Field, useUi } from '../components/ui'

const LIMIT_LABELS = {
  viajes_activos: 'Viajes activos',
  vuelos_mes: 'Vuelos con seguimiento este mes',
  miembros_por_viaje: 'Integrantes por viaje',
  almacenamiento_mb: 'Espacio para archivos (MB)',
}

export default function Profile() {
  const { user, logout, updateMe, config } = useAuth()
  const navigate = useNavigate()
  const { toast } = useUi()
  const [first, setFirst] = useState(user.first_name)
  const [last, setLast] = useState(user.last_name)
  const plan = user.plan || {}
  const [metaOn, setMetaOn] = useState(() => getConsent() === 'todas')

  const save = async () => {
    try {
      await updateMe({ first_name: first, last_name: last })
      toast('Listo', 'ok')
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const canInstall = typeof window !== 'undefined' && window.__rumboInstall

  return (
    <div className="app-shell">
      <TopBar left={<button className="iconbtn" onClick={() => navigate(-1)} aria-label="Volver"><ArrowLeft size={22} /></button>} title="Mi cuenta" />
      <main className="page narrow">
        <div className="card pad row gap-16">
          <Avatar person={user} size={64} />
          <div className="grow" style={{ minWidth: 0 }}>
            <h2 className="truncate">{user.name}</h2>
            <div className="muted small truncate">{user.email}</div>
            {user.estado !== 'activo' && <span className="chip red mt-8">Cuenta suspendida</span>}
          </div>
        </div>

        <div className="card pad mt-16 col gap-16">
          <h3>Tus datos</h3>
          <div className="grid2">
            <Field label="Nombre"><input className="input" value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
            <Field label="Apellido"><input className="input" value={last} onChange={(e) => setLast(e.target.value)} /></Field>
          </div>
          <button className="btn dark" onClick={save}>Guardar</button>
        </div>

        <div className="card pad mt-16">
          <div className="row between">
            <h3>Tu plan</h3>
            <span className="chip brand">{plan.nombre || 'Sin plan'}</span>
          </div>
          <div className="col gap-16 mt-16">
            {Object.entries(LIMIT_LABELS).map(([k, label]) => {
              const limit = plan.limites?.[k]
              const used = plan.uso?.[k]
              return (
                <div key={k}>
                  <div className="row between small">
                    <span className="ink2">{label}</span>
                    <span className="bold">{used != null ? `${used} / ` : ''}{limit == null ? 'Sin límite' : limit}</span>
                  </div>
                  {used != null && limit != null && (
                    <div className={`progress mt-4 ${used / limit < 0.8 ? 'green' : ''}`}><span style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} /></div>
                  )}
                </div>
              )
            })}
          </div>
          {plan.anuncios ? (
            <div className="card pad mt-16" style={{ background: 'var(--yellow-soft)', borderColor: 'transparent' }}>
              <div className="bold small">Tus viajes muestran anuncios discretos</div>
              <div className="small ink2 mt-4">Con Plus no hay anuncios para nadie del grupo y tenés viajes sin límite.</div>
            </div>
          ) : (
            <p className="small mt-16 pos bold">Sin anuncios en los viajes que organizás.</p>
          )}
          <p className="tiny muted mt-16">Los límites y los anuncios dependen del plan de quien organiza cada viaje.</p>
        </div>

        {config?.meta && (
          <div className="card pad mt-16 row between gap-12">
            <div style={{ minWidth: 0 }}>
              <div className="bold small">Cookies de publicidad de Meta</div>
              <div className="tiny muted mt-4">Miden nuestras publicidades en Facebook e Instagram. No cambian lo que ves en la app.</div>
            </div>
            {metaOn ? (
              <button className="btn sm" onClick={() => setConsent('necesarias')}>Desactivar</button>
            ) : (
              <button className="btn sm dark" onClick={() => { setConsent('todas'); setMetaOn(true); toast('Activadas', 'ok') }}>Activar</button>
            )}
          </div>
        )}

        {canInstall && (
          <button className="btn block mt-16" onClick={() => window.__rumboInstall()}><Download size={18} /> Instalar la app</button>
        )}
        <button className="btn danger block mt-16" onClick={async () => { await logout(); navigate('/login') }}>
          <LogOut size={18} /> Cerrar sesión
        </button>
        <div className="row wrap center mt-24" style={{ justifyContent: 'center', gap: 14 }}>
          <a className="link tiny" href="/terminos/">Términos</a>
          <a className="link tiny" href="/privacidad/">Privacidad</a>
          <a className="link tiny" href="/baja/">Botón de baja</a>
          <a className="link tiny" href="/arrepentimiento/">Botón de arrepentimiento</a>
          <a className="link tiny" href="/borrar-cuenta/">Borrar mi cuenta</a>
        </div>
        <p className="tiny muted center mt-12">{config?.app_name} {config?.version} · CoreX</p>
      </main>
    </div>
  )
}
