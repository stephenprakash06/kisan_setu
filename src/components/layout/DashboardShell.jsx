import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthContext.js'
import StatusBadge from '../ui/StatusBadge.jsx'
import Avatar from '../ui/Avatar.jsx'
import NotificationBell from '../../features/notifications/components/NotificationBell.jsx'
import { NAV, ROLE_LABEL } from '../../lib/navigation.js'

const base = 'whitespace-nowrap rounded-lg px-3 py-2 text-sm'

export default function DashboardShell() {
  const { profile, signOut } = useAuth()
  const items = NAV[profile.role] ?? []
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-6 py-3">
        <Link to="/" className="text-xl font-bold text-primary">
          KisanSetu
        </Link>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {profile.role !== 'admin' && <NotificationBell role={profile.role} />}
          <Avatar name={profile.full_name} path={profile.avatar_path} version={profile.updated_at} size={36} />
          <span className="font-medium">{profile.full_name}</span>
          <span className="text-muted">{ROLE_LABEL[profile.role]}</span>
          {(profile.role === 'farmer' || profile.role === 'company') && <StatusBadge status={profile.verification} />}
          <button onClick={signOut} className="min-h-11 rounded-lg border border-primary px-4 text-primary">
            Sign out
          </button>
        </div>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <nav aria-label="Dashboard" className="flex gap-1 overflow-x-auto border-b border-line bg-surface p-3 md:w-52 md:flex-col md:border-b-0 md:border-r">
          {items.map((item) =>
            item.to ? (
              <NavLink
                key={item.label}
                to={item.to}
                end={item.to === `/${profile.role}`}
                className={({ isActive }) => `${base} ${isActive ? 'bg-primary-tint font-semibold text-primary' : 'text-ink hover:bg-primary-tint'}`}
              >
                {item.label}
              </NavLink>
            ) : (
              <span key={item.label} aria-disabled="true" title="Coming in a later phase" className={`${base} text-muted opacity-70`}>
                {item.label}
              </span>
            ),
          )}
        </nav>
        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
