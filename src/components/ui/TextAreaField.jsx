import { useId } from 'react'

export default function TextAreaField({ label, error, hint, registration, rows = 3 }) {
  const id = useId()
  const errId = `${id}-err`
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? errId : undefined}
        className="rounded-lg border border-[#9aa8a0] p-3 text-sm"
        {...registration}
      />
      {hint && !error && <span className="text-xs text-muted">{hint}</span>}
      {error && (
        <span id={errId} role="alert" className="text-xs text-danger">
          {error}
        </span>
      )}
    </div>
  )
}
