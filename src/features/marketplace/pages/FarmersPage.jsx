import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import FarmerCard from '../components/FarmerCard.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { AVAILABILITY, INDIAN_STATES } from '../../../lib/options.js'
import { PAGE_SIZE, searchFarmers } from '../api/marketplaceApi.js'

export default function FarmersPage() {
  const [state, setState] = useState('')
  const [availability, setAvailability] = useState('')
  const [verifiedOnly, setVerifiedOnly] = useState(false)
  const [page, setPage] = useState(1)
  const results = useQuery({
    queryKey: ['farmers', state, availability, verifiedOnly, page],
    queryFn: () => searchFarmers({ state, availability, verifiedOnly, page }),
    placeholderData: keepPreviousData,
  })
  const total = results.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const change = (fn) => (e) => {
    fn(e.target.type === 'checkbox' ? e.target.checked : e.target.value)
    setPage(1)
  }

  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-3xl font-bold">Farmers</h1>
      <div className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="fs-state" className="text-sm font-medium">State</label>
          <select id="fs-state" value={state} onChange={change(setState)} className="min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3 text-sm">
            <option value="">Any state</option>
            {INDIAN_STATES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="fs-av" className="text-sm font-medium">Availability</label>
          <select id="fs-av" value={availability} onChange={change(setAvailability)} className="min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3 text-sm">
            <option value="">Any</option>
            {AVAILABILITY.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-2 self-end text-sm">
          <input type="checkbox" checked={verifiedOnly} onChange={change(setVerifiedOnly)} /> Verified farmers only
        </label>
      </div>
      {results.isPending && <Spinner />}
      {results.isError && <Alert tone="error">{friendlyDbError(results.error)}</Alert>}
      {results.isSuccess && total === 0 && <div className="rounded-xl border border-line p-8 text-center text-muted">No farmers found.</div>}
      {results.isSuccess && (
        <ul className="grid gap-4 sm:grid-cols-2">{results.data.items.map((f) => <FarmerCard key={f.profile_id} farmer={f} />)}</ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-center gap-4">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-sm">Page {page} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </nav>
      )}
    </section>
  )
}
