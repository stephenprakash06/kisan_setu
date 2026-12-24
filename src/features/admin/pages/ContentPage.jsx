import { useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Button from '../../../components/ui/Button.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import ReasonAction from '../components/ReasonAction.jsx'
import Pager from '../components/Pager.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { formatINR } from '../../../lib/format.js'
import { PRODUCT_STATUS_LABEL } from '../../../lib/options.js'
import { JOB_STATUS_LABEL } from '../../../lib/hiringText.js'
import * as api from '../api/adminApi.js'

const KINDS = {
  listings: {
    title: 'Listings', key: 'admin-products', list: (a) => api.listProducts(a), remove: (a) => api.removeProduct(a), labels: PRODUCT_STATUS_LABEL, removeLabel: 'Remove listing',
    heading: (p) => p.crop_name, sub: (p) => `${p.farmer_profiles?.profiles?.full_name ?? 'Unknown'} · ${formatINR(p.expected_price)} per ${p.unit} · ${p.district}, ${p.state}`,
  },
  jobs: {
    title: 'Jobs', key: 'admin-jobs', list: (a) => api.listJobs(a), remove: (a) => api.removeJob(a), labels: JOB_STATUS_LABEL, removeLabel: 'Remove job',
    heading: (j) => j.title, sub: (j) => `${j.companies?.name ?? 'Unknown'} · ${[j.district, j.state].filter(Boolean).join(', ')}`,
  },
}

// Listings and jobs are moderated the same way: search, filter, remove with a reason.
export default function ContentPage({ kind }) {
  const cfg = KINDS[kind]
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const result = useQuery({ queryKey: [cfg.key, search, status, page], queryFn: () => cfg.list({ search, status, page }), placeholderData: keepPreviousData })
  const done = async (promise) => {
    await promise
    queryClient.invalidateQueries({ queryKey: [cfg.key] })
    queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
  }
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{cfg.title}</h1>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setSearch(draft); setPage(1) }} noValidate>
        <label className="flex flex-col gap-1 text-sm">Search
          <input value={draft} onChange={(e) => setDraft(e.target.value)} className="min-h-11 rounded-lg border border-[#9aa8a0] px-3" />
        </label>
        <label className="flex flex-col gap-1 text-sm">Status
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className="min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3">
            <option value="">All</option>
            {Object.entries(cfg.labels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <Button type="submit">Search</Button>
      </form>
      {result.isPending && <Spinner />}
      {result.isError && <Alert tone="error">{friendlyDbError(result.error)}</Alert>}
      {result.isSuccess && result.data.total === 0 && <p className="rounded-xl border border-line p-6 text-center text-muted">Nothing found.</p>}
      <ul className="flex flex-col gap-3">
        {(result.data?.items ?? []).map((item) => (
          <li key={item.id} className="flex flex-col gap-2 rounded-xl border border-line p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">{cfg.heading(item)}</h2>
              <span className="rounded-full border border-line px-3 py-0.5 text-xs">{cfg.labels[item.status]}</span>
            </div>
            <p className="text-sm text-muted">{cfg.sub(item)}</p>
            {item.status !== 'removed' && <div><ReasonAction label={cfg.removeLabel} confirmLabel="Confirm removal" onConfirm={(reason) => done(cfg.remove({ id: item.id, reason }))} /></div>}
          </li>
        ))}
      </ul>
      <Pager page={page} total={result.data?.total ?? 0} onPage={setPage} />
    </section>
  )
}
