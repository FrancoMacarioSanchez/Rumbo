import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { X, CheckCircle2, AlertCircle } from 'lucide-react'

/* ---------------------------------------------------------------- toasts + confirmación */
const UiCtx = createContext(null)

export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [confirmState, setConfirmState] = useState(null)

  const toast = useCallback((text, type = 'info') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t, { id, text, type }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'error' ? 4800 : 2800)
  }, [])

  const confirm = useCallback(
    (opts) => new Promise((resolve) => setConfirmState({ ...(typeof opts === 'string' ? { title: opts } : opts), resolve })),
    [],
  )

  const close = (v) => {
    confirmState?.resolve(v)
    setConfirmState(null)
  }

  return (
    <UiCtx.Provider value={{ toast, confirm }}>
      {children}
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.type === 'error' ? <AlertCircle size={18} /> : t.type === 'ok' ? <CheckCircle2 size={18} /> : null}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
      {confirmState && (
        <Modal onClose={() => close(false)} title={confirmState.title}
          footer={
            <>
              <button className="btn grow" onClick={() => close(false)}>Cancelar</button>
              <button className={`btn grow ${confirmState.danger ? 'danger' : 'primary'}`} onClick={() => close(true)}>
                {confirmState.ok || 'Confirmar'}
              </button>
            </>
          }>
          {confirmState.text && <p className="ink2">{confirmState.text}</p>}
        </Modal>
      )}
    </UiCtx.Provider>
  )
}

export const useUi = () => useContext(UiCtx)

/* ---------------------------------------------------------------- modal (hoja inferior en celular) */
export function Modal({ title, subtitle, onClose, children, footer, wide }) {
  const [closing, setClosing] = useState(false)
  const close = useCallback(() => {
    if (!onClose) return
    setClosing(true)
    setTimeout(onClose, 200)
  }, [onClose])
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [close])
  return (
    <div className={`overlay ${closing ? 'closing' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className={`sheet ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">
        <div className="sheet-grab" />
        {(title || onClose) && (
          <div className="sheet-head">
            <div className="grow">
              {title && <h2>{title}</h2>}
              {subtitle && <div className="muted small mt-4">{subtitle}</div>}
            </div>
            {onClose && (
              <button className="iconbtn" onClick={close} aria-label="Cerrar">
                <X size={20} />
              </button>
            )}
          </div>
        )}
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- avatares */
export function Avatar({ person, size = 34, title }) {
  const u = person?.user || person || {}
  const name = person?.name || u.name || '?'
  const initials = u.initials || name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()
  const color = u.color || colorFor(name)
  const [broken, setBroken] = useState(false)
  return (
    <span className="avatar" title={title || name} style={{ width: size, height: size, fontSize: size * 0.38, background: color }}>
      {u.avatar_url && !broken ? <img src={u.avatar_url} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} /> : initials}
    </span>
  )
}

export function AvatarStack({ people = [], max = 5, size = 30 }) {
  const shown = people.slice(0, max)
  const rest = people.length - shown.length
  return (
    <span className="avatars">
      {shown.map((p, i) => <Avatar key={p.id ?? i} person={p} size={size} />)}
      {rest > 0 && (
        <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.36, background: 'var(--ink)' }}>+{rest}</span>
      )}
    </span>
  )
}

const COLORS = ['#FF6B4A', '#2F80ED', '#16A085', '#9B51E0', '#F2994A', '#EB5757', '#219EBC', '#E056A0']
export function colorFor(s = '') {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}

/* ---------------------------------------------------------------- formularios */
export function Field({ label, hint, error, children, className = '' }) {
  return (
    <div className={`field ${className}`}>
      {label && <label>{label}</label>}
      {children}
      {error ? <span className="err">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  )
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="segmented">
      {options.map(([v, label]) => (
        <button type="button" key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label }) {
  return (
    <label className="row between" style={{ cursor: 'pointer' }}>
      {label && <span className="bold small">{label}</span>}
      <span className="toggle">
        <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
        <span />
      </span>
    </label>
  )
}

export function Check({ checked, onChange, children }) {
  return (
    <label className="check">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="box">{checked && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>}</span>
      {children}
    </label>
  )
}

/* ---------------------------------------------------------------- estados */
export function Spinner({ size = 22 }) {
  return <span className="spinner" style={{ width: size, height: size }} />
}

export function Loading() {
  return (
    <div className="fullcenter">
      <Spinner size={30} />
    </div>
  )
}

export function Skeleton({ h = 80, className = '' }) {
  return <div className={`skeleton ${className}`} style={{ height: h }} />
}

export function Empty({ icon: Icon, title, text, action }) {
  return (
    <div className="empty">
      {Icon && (
        <div className="art">
          <Icon size={38} strokeWidth={1.8} />
        </div>
      )}
      <h3>{title}</h3>
      {text && <p className="muted small" style={{ maxWidth: 340, margin: '0 auto' }}>{text}</p>}
      {action && <div className="mt-16">{action}</div>}
    </div>
  )
}

/* ---------------------------------------------------------------- hooks */
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const mounted = useRef(true)
  const run = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }))
    try {
      const data = await fn()
      if (mounted.current) setState({ data, loading: false, error: null })
      return data
    } catch (error) {
      if (mounted.current) setState((s) => ({ ...s, loading: false, error }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => {
    mounted.current = true
    run()
    return () => {
      mounted.current = false
    }
  }, [run])
  return { ...state, reload: run, setData: (d) => setState((s) => ({ ...s, data: typeof d === 'function' ? d(s.data) : d })) }
}

export function useScrolled(threshold = 4) {
  const [s, setS] = useState(false)
  useEffect(() => {
    const on = () => setS(window.scrollY > threshold)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [threshold])
  return s
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

/* ---------------------------------------------------------------- números que cuentan */
export function useCountUp(target, ms = 650) {
  const [v, setV] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce || from.current === target) { setV(target); from.current = target; return }
    const a = from.current, t0 = performance.now()
    let raf
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms)
      const e = 1 - Math.pow(1 - k, 3)
      setV(a + (target - a) * e)
      if (k < 1) raf = requestAnimationFrame(step)
      else from.current = target
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

export function CountUp({ value, format }) {
  const v = useCountUp(Number(value) || 0)
  return <>{format(v)}</>
}
