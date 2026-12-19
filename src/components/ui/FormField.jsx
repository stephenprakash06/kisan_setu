import { useId } from 'react'

// Labelled input with an error message. Pass react-hook-form's register() result as `registration`.
export default function FormField({ label, type = 'text', error, hint, registration, autoComplete, ...rest }) {
  const id = useId()
  const errId = `${id}-err`
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type={type}
        autoComplete={autoComplete}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? errId : undefined}
        className="min-h-11 rounded-lg border border-[#9aa8a0] px-3 text-sm"
        {...registration}
        {...rest}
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
