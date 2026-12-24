import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import ReasonAction from '../components/ReasonAction.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import * as api from '../api/adminApi.js'

const STATUS = { open: 'Open', investigating: 'Investigating', resolved: 'Resolved', dismissed: 'Dismissed' }

export default function ReportsPage() {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const reports = useQuery({ queryKey: ['admin-reports', status], queryFn: () => api.listReports(status) })
  const done = async (promise) => {
    await promise
    queryClient.invalidateQueries({ queryKey: ['admin-reports'] })
    queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
  }
  const investigate = async (id) => {
    setError('')
    try {
      await done(api.resolveReport({ id, status: 'investigating' }))
    } catch (e) {
      setError(friendlyDbError(e))
    }
  }
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Reports</h1>
      <label className="flex w-48 flex-col gap-1 text-sm">Show
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3">
          <option value="">All reports</option>
          {Object.entries(STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      {error && <Alert tone="error">{error}</Alert>}
      {reports.isPending && <Spinner />}
      {reports.isError && <Alert tone="error">{friendlyDbError(reports.error)}</Alert>}
      {reports.isSuccess && reports.data.length === 0 && <p className="rounded-xl border border-line p-6 text-center text-muted">No reports.</p>}
      <ul className="flex flex-col gap-3">
        {(reports.data ?? []).map((r) => {
          const active = r.status === 'open' || r.status === 'investigating'
          return (
            <li key={r.report_id} className="flex flex-col gap-2 rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold">{r.target_type === 'user' ? 'User' : r.target_type === 'product' ? 'Listing' : 'Job'}: {r.target_label}</h2>
                <span className="rounded-full border border-line px-3 py-0.5 text-xs">{STATUS[r.status]}</span>
              </div>
              <p className="text-sm text-muted">Reported by {r.reporter_name} for {r.reason} · {new Date(r.created_at).toLocaleDateString()}</p>
              {r.details && <p className="whitespace-pre-wrap text-sm">{r.details}</p>}
              {r.resolution_note && <p className="text-sm text-muted">Note: {r.resolution_note}</p>}
              {active && (
                <div className="flex flex-wrap items-start gap-2">
                  {r.status === 'open' && <button type="button" className="min-h-11 rounded-lg border border-primary px-3 text-sm text-primary" onClick={() => investigate(r.report_id)}>Start investigating</button>}
                  <ReasonAction label="Resolve" confirmLabel="Confirm resolve" danger={false} onConfirm={(note) => done(api.resolveReport({ id: r.report_id, status: 'resolved', note }))} />
                  <ReasonAction label="Dismiss" confirmLabel="Confirm dismiss" danger={false} onConfirm={(note) => done(api.resolveReport({ id: r.report_id, status: 'dismissed', note }))} />
                  {r.target_type === 'product' && <ReasonAction label="Remove listing" confirmLabel="Confirm removal" onConfirm={(reason) => done(api.removeProduct({ id: r.target_id, reason }))} />}
                  {r.target_type === 'job' && <ReasonAction label="Remove job" confirmLabel="Confirm removal" onConfirm={(reason) => done(api.removeJob({ id: r.target_id, reason }))} />}
                  {r.target_type === 'user' && <p className="self-center text-xs text-muted">To suspend this account, search their name under Users.</p>}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
