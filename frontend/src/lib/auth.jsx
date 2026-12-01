import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, postForm } from './api'

const AuthCtx = createContext(null)

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, config: null })

  const refresh = useCallback(async () => {
    try {
      const config = await api.get('auth/config/')
      let user = null
      if (config.authenticated) user = await api.get('auth/me/')
      setState({ loading: false, user, config })
      if (config.app_name) document.title = config.app_name
      return user
    } catch {
      setState((s) => ({ ...s, loading: false }))
      return null
    }
  }, [])

  useEffect(() => {
    refresh()
    const onLogout = () => setState((s) => ({ ...s, user: null }))
    window.addEventListener('rumbo:logout', onLogout)
    return () => window.removeEventListener('rumbo:logout', onLogout)
  }, [refresh])

  const loginWithGoogle = (next = '/app/') => {
    postForm(`/accounts/google/login/?process=login&next=${encodeURIComponent(next)}`, { process: 'login', next })
  }

  const devLogin = async (email) => {
    await api.post('auth/dev-login/', { email })
    return refresh()
  }

  const logout = async () => {
    await api.post('auth/logout/').catch(() => {})
    // Borrar lo guardado sin conexión: el celular puede ser compartido
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => k.includes('-data')).map((k) => caches.delete(k)))
    }
    setState((s) => ({ ...s, user: null }))
  }

  const updateMe = async (data) => {
    const user = await api.patch('auth/me/', data)
    setState((s) => ({ ...s, user }))
    return user
  }

  return (
    <AuthCtx.Provider value={{ ...state, refresh, loginWithGoogle, devLogin, logout, updateMe }}>{children}</AuthCtx.Provider>
  )
}

export const useAuth = () => useContext(AuthCtx)
