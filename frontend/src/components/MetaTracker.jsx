import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { flushMeta, initMeta, pageView } from '../lib/meta'

/** Carga el Pixel (si hay consentimiento), cuenta las vistas de pantalla y repite las conversiones del servidor. */
export default function MetaTracker() {
  const { config, user } = useAuth()
  const loc = useLocation()

  useEffect(() => {
    if (config) initMeta(config.meta)
  }, [config])

  useEffect(() => {
    if (!config?.meta) return
    pageView()
    if (user) flushMeta()
  }, [config, user, loc.pathname])

  return null
}
