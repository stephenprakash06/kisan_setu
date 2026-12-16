import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="text-muted">The page you opened does not exist.</p>
      <Link to="/" className="text-primary underline">
        Go to the home page
      </Link>
    </section>
  )
}
