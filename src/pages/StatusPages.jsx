import { Link } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext.js'
import Button from '../components/ui/Button.jsx'

function Page({ title, children, signOut }) {
  const { signOut: doSignOut } = useAuth()
  return (
    <section className="flex max-w-xl flex-col gap-3">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-muted">{children}</p>
      <div className="flex gap-3">
        {signOut ? (
          <Button variant="secondary" onClick={doSignOut}>
            Sign out
          </Button>
        ) : (
          <Link to="/dashboard" className="text-primary underline">
            Go to your dashboard
          </Link>
        )}
      </div>
    </section>
  )
}

export const Forbidden = () => <Page title="Not allowed">You do not have access to that page.</Page>
export const Suspended = () => (
  <Page title="Account suspended" signOut>
    Your account has been suspended by an administrator, so you cannot use it right now.
  </Page>
)
export const NoProfile = () => (
  <Page title="Account not set up" signOut>
    This login has no KisanSetu profile, so it cannot be used. Register through the sign-up page with a different email address.
  </Page>
)
