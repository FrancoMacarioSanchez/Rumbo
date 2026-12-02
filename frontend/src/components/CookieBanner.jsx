import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { getConsent, setConsent } from '../lib/meta'

/** Aviso de cookies de publicidad. Solo aparece si el Pixel de Meta está configurado y la persona todavía no eligió. */
export default function CookieBanner() {
  const { config } = useAuth()
  const [open, setOpen] = useState(() => !getConsent())
  if (!config?.meta?.pixel_id || !open) return null
  const choose = (v) => {
    setConsent(v)
    setOpen(false)
  }
  return (
    <div className="cookie-banner" role="dialog" aria-live="polite" aria-label="Cookies">
      <p className="small">
        Usamos cookies propias para que funcione la app y, si aceptás, cookies de Meta para medir nuestras publicidades en
        Facebook e Instagram. No cambian los anuncios que ves dentro de los viajes.{' '}
        <a className="link" href="/privacidad/">Más info</a>
      </p>
      <div className="row gap-10 mt-12" style={{ justifyContent: 'flex-end' }}>
        <button className="btn sm" onClick={() => choose('necesarias')}>Solo necesarias</button>
        <button className="btn sm dark" onClick={() => choose('todas')}>Aceptar</button>
      </div>
    </div>
  )
}
