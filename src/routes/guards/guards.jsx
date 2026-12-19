// Route guards are for navigation comfort only. The database enforces the real rules.
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthContext.js'
import Spinner from '../../components/feedback/Spinner.jsx'
import Alert from '../../components/feedback/Alert.jsx'
import Button from '../../components/ui/Button.jsx'

export function RequireAuth() {
  const { loading, session } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <Outlet />
}

export function GuestOnly() {
  const { loading, session } = useAuth()
  if (loading) return <Spinner />
  if (session) return <Navigate to="/dashboard" replace />
  return <Outlet />
}

export function RequireRole({ roles }) {
  const { loading, session, profile, profileError, retryProfile } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (profileError) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="error">We could not load your account. Check your connection and try again.</Alert>
        <Button onClick={retryProfile} className="self-start">
          Try again
        </Button>
      </div>
    )
  }
  if (!profile) return <Navigate to="/no-profile" replace />
  if (profile.status === 'suspended') return <Navigate to="/suspended" replace />
  if (!roles.includes(profile.role)) return <Navigate to="/forbidden" replace />
  return <Outlet />
}

export function RedirectByRole() {
  const { profile } = useAuth()
  return <Navigate to={`/${profile?.role ?? 'no-profile'}`} replace />
}
