import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import * as api from '../api/verificationApi.js'

const DOC_LABEL = {
  land_record: 'Land record',
  producer_group_certificate: 'Producer group certificate',
  agriculture_office_letter: 'Agriculture office letter',
  gst_certificate: 'GST certificate',
  udyam_certificate: 'Udyam certificate',
  cin_certificate: 'Incorporation certificate',
}

export default function AdminVerificationPage() {
  const queryClient = useQueryClient()
  const queue = useQuery({ queryKey: ['admin-verification-queue'], queryFn: api.fetchQueue })
  const [selectedId, setSelectedId] = useState(null)
  const [checks, setChecks] = useState({ name: false, doc: false })
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null) // { tone, text }

  const items = queue.data ?? []
  const selected = items.find((i) => i.request_id === selectedId) ?? null

  function pick(id) {
    setSelectedId(id)
    setChecks({ name: false, doc: false })
    setReason('')
    setNotice(null)
  }

  async function viewProof() {
    try {
      const url = await api.createProofLink(selected.document_path)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (e) {
      setNotice({ tone: 'error', text: friendlyDbError(e) })
    }
  }

  async function decide(approve) {
    if (!approve && reason.trim().length < 3) {
      setNotice({ tone: 'error', text: 'Give a reason when rejecting.' })
      return
    }
    setBusy(true)
    setNotice(null)
    let path
    try {
      path = await api.decide({ requestId: selected.request_id, approve, reason })
    } catch (e) {
      setNotice({ tone: 'error', text: friendlyDbError(e) })
      setBusy(false)
      return
    }
    // The decision is saved. Now delete the proof file; if that fails the cleanup button retries later.
    let text = approve ? 'Approved.' : 'Rejected.'
    let tone = 'success'
    try {
      if (path) {
        await api.removeProof(path)
        await api.markDeleted(selected.request_id)
      }
    } catch {
      tone = 'error'
      text += ' The decision is saved, but the file could not be deleted. Use "Delete pending documents".'
    }
    setNotice({ tone, text })
    setSelectedId(null)
    setBusy(false)
    queryClient.invalidateQueries({ queryKey: ['admin-verification-queue'] })
  }

  async function cleanup() {
    setBusy(true)
    setNotice(null)
    try {
      const pending = await api.listUndeleted()
      let ok = 0
      let failed = 0
      for (const doc of pending) {
        try {
          await api.removeProof(doc.document_path)
          await api.markDeleted(doc.request_id)
          ok += 1
        } catch {
          failed += 1
        }
      }
      setNotice({ tone: failed ? 'error' : 'success', text: `Deleted ${ok} document(s). ${failed ? `${failed} failed; try again.` : ''}`.trim() })
    } catch (e) {
      setNotice({ tone: 'error', text: friendlyDbError(e) })
    }
    setBusy(false)
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Verification queue</h1>
        <Button variant="secondary" onClick={cleanup} disabled={busy}>
          Delete pending documents
        </Button>
      </div>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {queue.isPending && <Spinner />}
      {queue.isError && <Alert tone="error">{friendlyDbError(queue.error)}</Alert>}
      {queue.isSuccess && items.length === 0 && <Alert tone="info">No requests are waiting.</Alert>}

      {items.length > 0 && (
        <div className="flex flex-col gap-4 md:flex-row">
          <div className="flex-1 overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="p-2">Name</th>
                  <th className="p-2">Role</th>
                  <th className="p-2">Proof</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.request_id} className={`border-t border-line ${i.request_id === selectedId ? 'bg-primary-tint' : ''}`}>
                    <td className="p-2">{i.company_name || i.full_name}</td>
                    <td className="p-2 capitalize">{i.role}</td>
                    <td className="p-2">{DOC_LABEL[i.document_type] ?? i.document_type}</td>
                    <td className="p-2">
                      <button className="min-h-11 text-primary underline" onClick={() => pick(i.request_id)}>
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selected && (
            <div className="flex flex-1 flex-col gap-3 rounded-xl border border-line p-4">
              <h2 className="text-lg font-semibold">{selected.company_name || selected.full_name}</h2>
              <p className="text-sm text-muted">
                {selected.role === 'company' ? 'Company' : 'Farmer'} · {[selected.district, selected.state].filter(Boolean).join(', ') || 'No location'}
              </p>
              {selected.registration_number && (
                <p className="text-sm">
                  {selected.registration_type?.toUpperCase()} number: <strong>{selected.registration_number}</strong>
                  <span className="block text-xs text-muted">Check this number on the official government portal.</span>
                </p>
              )}
              <Button variant="secondary" onClick={viewProof}>
                View document (link works for 1 minute)
              </Button>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={checks.name} onChange={(e) => setChecks({ ...checks, name: e.target.checked })} />
                Name matches the profile
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={checks.doc} onChange={(e) => setChecks({ ...checks, doc: e.target.checked })} />
                Document looks genuine
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Reason (required to reject)
                <textarea className="min-h-20 rounded-lg border border-[#9aa8a0] p-2" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
              </label>
              <div className="flex gap-3">
                <Button onClick={() => decide(true)} disabled={busy || !checks.name || !checks.doc}>
                  Approve
                </Button>
                <Button variant="secondary" onClick={() => decide(false)} disabled={busy}>
                  Reject
                </Button>
              </div>
              <p className="text-xs text-muted">The file is deleted after your decision.</p>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
