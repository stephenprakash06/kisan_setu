import { useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import FormField from '../../../components/ui/FormField.jsx'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import Avatar from '../../../components/ui/Avatar.jsx'
import { PAGE_SIZE } from '../../marketplace/api/marketplaceApi.js'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { INDIAN_STATES } from '../../../lib/options.js'
import { JOB_TYPES, jobTypeLabel, payText } from '../../../lib/validators/jobs.js'
import { listOpenJobs } from '../api/jobsApi.js'

const EMPTY = { q: '', state: '', jobType: '' }
const selectClass = 'min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3 text-sm'

export default function JobBoardPage() {
  const [draft, setDraft] = useState(EMPTY)
  const [filters, setFilters] = useState(EMPTY)
  const [page, setPage] = useState(1)
  const results = useQuery({ queryKey: ['job-board', filters, page], queryFn: () => listOpenJobs({ ...filters, page }), placeholderData: keepPreviousData })
  const set = (k) => (e) => setDraft({ ...draft, [k]: e.target.value })
  const total = results.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold">Jobs</h1>
      <form onSubmit={(e) => { e.preventDefault(); setFilters(draft); setPage(1) }} className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-4" noValidate>
        <FormField label="Search by title" value={draft.q} onChange={set('q')} registration={{}} />
        <div className="flex flex-col gap-1">
          <label htmlFor="jb-state" className="text-sm font-medium">State</label>
          <select id="jb-state" value={draft.state} onChange={set('state')} className={selectClass}>
            <option value="">Any state</option>
            {INDIAN_STATES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="jb-type" className="text-sm font-medium">Job type</label>
          <select id="jb-type" value={draft.jobType} onChange={set('jobType')} className={selectClass}>
            <option value="">Any type</option>
            {JOB_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="flex items-end gap-2"><Button type="submit">Search</Button><Button type="button" variant="secondary" onClick={() => { setDraft(EMPTY); setFilters(EMPTY); setPage(1) }}>Clear</Button></div>
      </form>
      {results.isPending && <Spinner />}
      {results.isError && <Alert tone="error">{friendlyDbError(results.error)}</Alert>}
      {results.isSuccess && total === 0 && <div className="rounded-xl border border-line p-8 text-center text-muted">No open jobs found.</div>}
      <ul className="flex flex-col gap-3">
        {(results.data?.items ?? []).map((j) => (
          <li key={j.id} className="flex gap-3 rounded-xl border border-line p-4">
            <Avatar name={j.companies?.name ?? ''} path={j.companies?.profiles?.avatar_path} size={48} />
            <div className="flex flex-1 flex-col gap-1">
              <h2 className="text-lg font-semibold"><Link to={`/farmer/jobs/${j.id}`} className="hover:underline">{j.title}</Link></h2>
              <p className="text-sm text-muted">{j.companies?.name} · {jobTypeLabel(j.job_type)} · {[j.district, j.state].filter(Boolean).join(', ')}</p>
              <p className="text-sm">{payText(j)} · {j.openings} opening{j.openings === 1 ? '' : 's'}{j.application_deadline ? ` · Apply by ${j.application_deadline}` : ''}</p>
            </div>
          </li>
        ))}
      </ul>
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
