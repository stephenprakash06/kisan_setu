import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthContext.js'

const linkBtn = 'inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium'

export default function PublicLayout() {
  const { session, loading, signOut } = useAuth()
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b border-line px-6 py-3">
        <Link to="/" className="text-xl font-bold text-primary">
          KisanSetu
        </Link>
        <nav className="flex items-center gap-2" aria-label="Account">
          <Link to="/products" className="hidden min-h-11 items-center px-3 text-sm text-ink sm:inline-flex">Products</Link>
          <Link to="/farmers" className="hidden min-h-11 items-center px-3 text-sm text-ink sm:inline-flex">Farmers</Link>
          {!loading && session && (
            <>
              <Link to="/dashboard" className={`${linkBtn} bg-primary text-white`}>
                Dashboard
              </Link>
              <button onClick={signOut} className={`${linkBtn} border border-primary text-primary`}>
                Sign out
              </button>
            </>
          )}
          {!loading && !session && (
            <>
              <Link to="/login" className={`${linkBtn} border border-primary text-primary`}>
                Log in
              </Link>
              <Link to="/signup" className={`${linkBtn} bg-primary text-white`}>
                Register
              </Link>
            </>
          )}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
        <Outlet />
      </main>
    </div>
  )
}
