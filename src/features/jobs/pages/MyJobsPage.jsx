import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthContext.js'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import { listCompanyApplications } from '../../hiring/api/hiringApi.js'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { JOB_STATUS_LABEL } from '../../../lib/hiringText.js'
import { jobTypeLabel } from '../../../lib/validators/jobs.js'
import { listMyJobs, setJobStatus } from '../api/jobsApi.js'

const FILTERS = [['all', 'All'], ['draft', 'Drafts'], ['open', 'Open'], ['closed', 'Closed']]
const tone = { draft: 'bg-surface text-muted border border-line', open: 'bg-primary-tint text-primary', closed: 'bg-surface text-muted border border-line', removed: 'bg-danger-bg text-danger' }
const btn = 'min-h-11 rounded-lg border border-primary px-3 text-sm text-primary'

export default function MyJobsPage() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const location = useLocation()
  const [filter, setFilter] = useState('all')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(location.state?.notice ?? '')
  const jobs = useQuery({ queryKey: ['my-jobs'], queryFn: listMyJobs })
  const apps = useQuery({ queryKey: ['company-applications'], queryFn: listCompanyApplications })
  const change = useMutation({
    mutationFn: ({ id, status }) => setJobStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-jobs'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
    },
    onError: (e) => setError(friendlyDbError(e)),
  })
  const act = (id, status) => {
    setError('')
    setNotice('')
    change.mutate({ id, status })
  }
  const verified = profile.verification === 'verified'
  const all = jobs.data ?? []
  const shown = filter === 'all' ? all : all.filter((j) => j.status === filter)
  const countFor = (id, status) => (apps.data ?? []).filter((a) => a.job_id === id && (!status || a.status === status)).length

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">My jobs</h1>
        <Link to="/company/jobs/new" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white">Add job</Link>
      </div>
      {!verified && (
        <Alert tone="info">
          You can save drafts now, but only verified companies can publish jobs.{' '}
          <Link to="/company/verification" className="font-medium underline">Open verification</Link>
        </Alert>
      )}
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}
      <div role="tablist" aria-label="Filter by status" className="flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <button key={value} role="tab" aria-selected={filter === value} onClick={() => setFilter(value)} className={`min-h-11 rounded-lg px-3 text-sm ${filter === value ? 'bg-primary text-white' : 'border border-line text-ink'}`}>{label}</button>
        ))}
      </div>
      {jobs.isPending && <Spinner />}
      {jobs.isError && <Alert tone="error">{friendlyDbError(jobs.error)}</Alert>}
      {jobs.isSuccess && shown.length === 0 && <div className="rounded-xl border border-line p-8 text-center text-muted">{all.length === 0 ? 'You have not added any jobs yet.' : 'No jobs with this status.'}</div>}
      <ul className="flex flex-col gap-3">
        {shown.map((j) => (
          <li key={j.id} className="flex flex-col gap-3 rounded-xl border border-line p-4 sm:flex-row sm:items-center">
            <div className="flex flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{j.title}</h2>
                <span className={`rounded-full px-3 py-0.5 text-xs font-medium ${tone[j.status]}`}>{JOB_STATUS_LABEL[j.status]}</span>
              </div>
              <p className="text-sm text-muted">{jobTypeLabel(j.job_type)} · {[j.district, j.state].filter(Boolean).join(', ')} · {j.openings} opening{j.openings === 1 ? '' : 's'}</p>
              <p className="text-sm">{countFor(j.id)} application{countFor(j.id) === 1 ? '' : 's'} ({countFor(j.id, 'submitted')} new, {countFor(j.id, 'accepted')} hired)</p>
            </div>
            {j.status !== 'removed' && (
              <div className="flex flex-wrap gap-2">
                <Link to={`/company/jobs/${j.id}/edit`} className={`${btn} inline-flex items-center`}>Edit</Link>
                {(j.status === 'draft' || j.status === 'closed') && <button className={btn} onClick={() => act(j.id, 'open')}>{j.status === 'draft' ? 'Publish' : 'Reopen'}</button>}
                {j.status === 'open' && <button className={btn} onClick={() => act(j.id, 'closed')}>Close</button>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
