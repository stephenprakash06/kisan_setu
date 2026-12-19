export default function Spinner({ label = 'Loading...' }) {
  return (
    <div role="status" className="flex items-center gap-3 py-8 text-muted">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-primary" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}
