import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import FormField from '../../../components/ui/FormField.jsx'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import FarmerCard from '../../marketplace/components/FarmerCard.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { AVAILABILITY, INDIAN_STATES } from '../../../lib/options.js'
import { searchFarmers } from '../api/hiringApi.js'

const PAGE = 12
const EMPTY = { crop: '', skill: '', state: '', district: '', minExperience: '', maxExperience: '', availability: '', verifiedOnly: false }
const bad = (v) => v !== '' && !/^[0-9]{1,2}$/.test(v)
const selectClass = 'min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3 text-sm'

// Used by the public Farmers page and by the company's "Find farmers" page.
export default function FarmerSearchView({ title, basePath }) {
  const [draft, setDraft] = useState(EMPTY)
  const [filters, setFilters] = useState(EMPTY)
  const [page, setPage] = useState(1)
  const [formError, setFormError] = useState('')
  const results = useQuery({ queryKey: ['farmers', filters, page], queryFn: () => searchFarmers({ ...filters, page, pageSize: PAGE }), placeholderData: keepPreviousData })
  const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  function apply(event) {
    event.preventDefault()
    if (bad(draft.minExperience) || bad(draft.maxExperience)) return setFormError('Experience must be a whole number of years.')
    setFormError('')
    setFilters(draft)
    setPage(1)
  }
  const total = results.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE))

  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-3xl font-bold">{title}</h1>
      <form onSubmit={apply} noValidate className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="Crop" value={draft.crop} onChange={set('crop')} registration={{}} placeholder="for example Tomato" />
          <FormField label="Skill" value={draft.skill} onChange={set('skill')} registration={{}} placeholder="for example Drip irrigation" />
          <div className="flex flex-col gap-1">
            <label htmlFor="fv-state" className="text-sm font-medium">State</label>
            <select id="fv-state" value={draft.state} onChange={set('state')} className={selectClass}>
              <option value="">Any state</option>
              {INDIAN_STATES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <FormField label="District" value={draft.district} onChange={set('district')} registration={{}} />
          <FormField label="Least years of experience" inputMode="numeric" value={draft.minExperience} onChange={set('minExperience')} registration={{}} />
          <FormField label="Most years of experience" inputMode="numeric" value={draft.maxExperience} onChange={set('maxExperience')} registration={{}} />
          <div className="flex flex-col gap-1">
            <label htmlFor="fv-av" className="text-sm font-medium">Availability</label>
            <select id="fv-av" value={draft.availability} onChange={set('availability')} className={selectClass}>
              <option value="">Any</option>
              {AVAILABILITY.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 self-end pb-3 text-sm">
            <input type="checkbox" checked={draft.verifiedOnly} onChange={set('verifiedOnly')} /> Verified farmers only
          </label>
        </div>
        {formError && <Alert tone="error">{formError}</Alert>}
        <div className="flex gap-3">
          <Button type="submit">Search</Button>
          <Button type="button" variant="secondary" onClick={() => { setDraft(EMPTY); setFilters(EMPTY); setPage(1); setFormError('') }}>Clear</Button>
        </div>
      </form>
      {results.isPending && <Spinner />}
      {results.isError && <Alert tone="error">{friendlyDbError(results.error)}</Alert>}
      {results.isSuccess && (
        <>
          <p className="text-sm text-muted" aria-live="polite">{total === 0 ? 'No farmers found.' : `${total} farmer${total === 1 ? '' : 's'} found`}</p>
          <ul className="grid gap-4 sm:grid-cols-2">{results.data.items.map((f) => <FarmerCard key={f.profile_id} farmer={f} to={`${basePath}/${f.profile_id}`} />)}</ul>
          {pages > 1 && (
            <nav aria-label="Pages" className="flex items-center justify-center gap-4">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="text-sm">Page {page} of {pages}</span>
              <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
            </nav>
          )}
        </>
      )}
    </section>
  )
}
