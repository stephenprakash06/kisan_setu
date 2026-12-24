import { useState } from 'react'
import { friendlyDbError } from '../../../lib/dbErrors.js'

// A button that opens a reason box; the action runs only after confirming.
export default function ReasonAction({ label, confirmLabel, onConfirm, danger = true }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function confirm() {
    if (reason.trim().length < 3) return setError('Give a reason (at least 3 characters).')
    setBusy(true)
    setError('')
    try {
      await onConfirm(reason.trim())
      setOpen(false)
      setReason('')
    } catch (e) {
      setError(friendlyDbError(e))
    }
    setBusy(false)
  }

  if (!open) {
    return (
      <button type="button" className={`min-h-11 rounded-lg border px-3 text-sm ${danger ? 'border-danger text-danger' : 'border-primary text-primary'}`} onClick={() => setOpen(true)}>
        {label}
      </button>
    )
  }
  return (
    <div className="flex w-full flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm">Reason
        <textarea rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-lg border border-[#9aa8a0] p-2" />
      </label>
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={confirm} className={`min-h-11 rounded-lg px-3 text-sm text-white disabled:opacity-50 ${danger ? 'bg-danger' : 'bg-primary'}`}>{confirmLabel}</button>
        <button type="button" onClick={() => { setOpen(false); setError('') }} className="min-h-11 px-3 text-sm underline">Cancel</button>
      </div>
    </div>
  )
}
