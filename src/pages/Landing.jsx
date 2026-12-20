import { Link } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext.js'

export default function Landing() {
  const { session, loading } = useAuth()
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">KisanSetu</h1>
      <p className="max-w-xl text-muted">
        A marketplace where farmers sell produce, negotiate prices with buyers and find work with agricultural companies.
      </p>
      <div>
        <Link to="/products" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white">
          Browse products
        </Link>
      </div>
      {!loading && !session && (
        <div className="flex gap-3">
          <Link to="/signup" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white">
            Create an account
          </Link>
          <Link to="/login" className="inline-flex min-h-11 items-center rounded-lg border border-primary px-4 text-sm font-medium text-primary">
            Log in
          </Link>
        </div>
      )}
      <p className="text-sm text-muted">The project is being built in phases. Features arrive in order.</p>
    </section>
  )
}
