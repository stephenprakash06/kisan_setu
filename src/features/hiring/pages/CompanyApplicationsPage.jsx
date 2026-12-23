import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import Avatar from '../../../components/ui/Avatar.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { COMPANY_APPLICATION_STATUS } from '../../../lib/hiringText.js'
import { AVAILABILITY } from '../../../lib/options.js'
import { listCompanyApplications, setApplicationStatus } from '../api/hiringApi.js'
import MessageButton from '../../messaging/components/MessageButton.jsx'

const TABS = [['review', 'To review', ['submitted', 'shortlisted']], ['offered', 'Offers made', ['offered']], ['hired', 'Hired', ['accepted']], ['closed', 'Closed', ['rejected', 'withdrawn']]]
const tone = { submitted: 'bg-warn-bg text-warn', shortlisted: 'bg-primary-tint text-primary', offered: 'bg-primary-tint text-primary', accepted: 'bg-primary text-white', rejected: 'bg-surface text-muted border border-line', withdrawn: 'bg-surface text-muted border border-line' }
const btn = 'min-h-11 rounded-lg border border-primary px-3 text-sm text-primary'

export default function CompanyApplicationsPage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState('review')
  const [confirmId, setConfirmId] = useState(null)
  const [error, setError] = useState('')
  const apps = useQuery({ queryKey: ['company-applications'], queryFn: listCompanyApplications })
  const change = useMutation({
    mutationFn: (args) => setApplicationStatus(args),
    onSuccess: () => {
      setConfirmId(null)
      for (const key of ['company-applications', 'my-jobs', 'dashboard-stats']) queryClient.invalidateQueries({ queryKey: [key] })
    },
    onError: (e) => {
      setConfirmId(null)
      setError(friendlyDbError(e))
    },
  })
  const act = (applicationId, status) => {
    setError('')
    change.mutate({ applicationId, status })
  }
  const statuses = TABS.find(([k]) => k === tab)[2]
  const shown = (apps.data ?? []).filter((a) => statuses.includes(a.status))

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Applications</h1>
      {error && <Alert tone="error">{error}</Alert>}
      <div role="tablist" aria-label="Filter applications" className="flex flex-wrap gap-2">
        {TABS.map(([k, label, list]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-11 rounded-lg px-3 text-sm ${tab === k ? 'bg-primary text-white' : 'border border-line text-ink'}`}>
            {label} ({(apps.data ?? []).filter((a) => list.includes(a.status)).length})
          </button>
        ))}
      </div>
      {apps.isPending && <Spinner />}
      {apps.isError && <Alert tone="error">{friendlyDbError(apps.error)}</Alert>}
      {apps.isSuccess && shown.length === 0 && <div className="rounded-xl border border-line p-8 text-center text-muted">Nothing here.</div>}
      <ul className="flex flex-col gap-3">
        {shown.map((a) => (
          <li key={a.application_id} className="flex flex-col gap-3 rounded-xl border border-line p-4">
            <div className="flex gap-3">
              <Avatar name={a.farmer_name} path={a.farmer_avatar_path} size={48} />
              <div className="flex flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold"><Link to={`/company/farmers/${a.farmer_id}`} className="hover:underline">{a.farmer_name}</Link></h2>
                  <span className={`rounded-full px-3 py-0.5 text-xs font-medium ${tone[a.status]}`}>{COMPANY_APPLICATION_STATUS[a.status]}</span>
                  <span className="text-xs text-muted">{a.source === 'invited' ? 'Invited by you' : 'Applied'}</span>
                </div>
                <p className="text-sm text-muted">For: {a.job_title}</p>
                <p className="text-sm text-muted">{[a.farmer_district, a.farmer_state].filter(Boolean).join(', ')}{a.experience_years != null && ` · ${a.experience_years} yrs`} · {AVAILABILITY.find((x) => x.value === a.availability)?.label}</p>
                {a.crops?.length > 0 && <p className="text-sm">Grows: {a.crops.join(', ')}</p>}
                {a.cover_note && <p className="text-sm">“{a.cover_note}”</p>}
              </div>
            </div>
            <div><MessageButton role="company" otherId={a.farmer_id} /></div>
            {['submitted', 'shortlisted', 'offered'].includes(a.status) && (
              confirmId === a.application_id ? (
                <div className="flex items-center gap-3">
                  <span className="text-sm">{a.status === 'offered' ? 'Withdraw this offer?' : 'Decline this application?'}</span>
                  <button className="min-h-11 rounded-lg bg-danger px-3 text-sm text-white" onClick={() => act(a.application_id, 'rejected')}>Confirm</button>
                  <button className="min-h-11 px-3 text-sm underline" onClick={() => setConfirmId(null)}>Keep</button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {a.status === 'submitted' && <button className={btn} onClick={() => act(a.application_id, 'shortlisted')}>Shortlist</button>}
                  {a.status !== 'offered' && <button className={btn} onClick={() => act(a.application_id, 'offered')}>Make offer</button>}
                  <button className="min-h-11 px-3 text-sm text-danger underline" onClick={() => setConfirmId(a.application_id)}>{a.status === 'offered' ? 'Withdraw offer' : 'Decline'}</button>
                </div>
              )
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
