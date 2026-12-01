import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { Avatar, useScrolled } from './ui'

export default function TopBar({ left, title, right }) {
  const scrolled = useScrolled()
  const { user, config } = useAuth()
  return (
    <header className={`topbar ${scrolled ? 'scrolled' : ''}`}>
      <div className="topbar-inner">
        {left ?? (
          <Link to="/" className="brand">
            <img src="/app/icons/icon.svg" alt="" style={{ borderRadius: 9 }} />
            {config?.app_name || 'Rumbo'}
          </Link>
        )}
        <div className="grow truncate bold" style={{ fontSize: 17 }}>{title}</div>
        {right}
        {user && (
          <Link to="/perfil" aria-label="Mi perfil">
            <Avatar person={user} size={36} />
          </Link>
        )}
      </div>
    </header>
  )
}
