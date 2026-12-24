import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthContext.js'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { fileReport } from '../api/reportsApi.js'

const REPORT_REASONS = [['fraud', 'Fraud or scam'], ['spam', 'Spam'], ['inappropriate', 'Inappropriate content'], ['misleading', 'Misleading information'], ['harassment', 'Harassment'], ['other', 'Something else']]
const NOUN = { user: 'person', product: 'listing', job: 'job' }

// Shown to logged-in users only, never for themselves.
export default function ReportButton({ type, targetId }) {
  const { session, profile } = useAuth()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [notice, setNotice] = useState(null)
  const send = useMutation({
    mutationFn: () => fileReport({ reporterId: profile.id, type, targetId, reason, details: details.trim() }),
    onSuccess: () => {
      setOpen(false)
      setReason('')
      setDetails('')
      setNotice({ ok: true, text: 'Thank you. An administrator will look at your report.' })
    },
    onError: (e) => setNotice({ ok: false, text: e?.code === '23505' ? 'You already have an open report about this.' : friendlyDbError(e) }),
  })
  if (!session || !profile || profile.role === 'admin' || !targetId || targetId === profile.id) return null

  return (
    <div className="flex flex-col items-start gap-2">
      {!open && <button type="button" className="min-h-11 text-sm text-muted underline" onClick={() => { setOpen(true); setNotice(null) }}>Report this {NOUN[type]}</button>}
      {open && (
        <div className="flex w-full max-w-md flex-col gap-2 rounded-xl border border-line p-3">
          <label className="flex flex-col gap-1 text-sm">Why are you reporting it?
            <select value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3">
              <option value="">Choose...</option>
              {REPORT_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">Details (optional)
            <textarea rows={2} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} className="rounded-lg border border-[#9aa8a0] p-2" />
          </label>
          <div className="flex gap-2">
            <button type="button" className="min-h-11 rounded-lg bg-primary px-3 text-sm text-white disabled:opacity-50" disabled={send.isPending} onClick={() => (reason ? send.mutate() : setNotice({ ok: false, text: 'Choose a reason first.' }))}>Send report</button>
            <button type="button" className="min-h-11 px-3 text-sm underline" onClick={() => { setOpen(false); setNotice(null) }}>Cancel</button>
          </div>
        </div>
      )}
      {notice && <span role={notice.ok ? 'status' : 'alert'} className={`text-sm ${notice.ok ? 'text-primary' : 'text-danger'}`}>{notice.text}</span>}
    </div>
  )
}
