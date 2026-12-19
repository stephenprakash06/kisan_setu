import { useId } from 'react'

export default function SelectField({ label, options, error, registration, placeholder = 'Choose...' }) {
  const id = useId()
  const errId = `${id}-err`
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? errId : undefined}
        className="min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3 text-sm"
        defaultValue=""
        {...registration}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error && (
        <span id={errId} role="alert" className="text-xs text-danger">
          {error}
        </span>
      )}
    </div>
  )
}
