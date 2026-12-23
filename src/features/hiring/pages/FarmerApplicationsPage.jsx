import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { APPLICATION_STATUS, INVITATION_STATUS } from '../../../lib/hiringText.js'
import { jobTypeLabel } from '../../../lib/validators/jobs.js'
import { listMyApplications, listMyInvitations, respondToApplication, respondToInvitation } from '../api/hiringApi.js'
import MessageButton from '../../messaging/components/MessageButton.jsx'

const tone = { submitted: 'bg-warn-bg text-warn', shortlisted: 'bg-primary-tint text-primary', offered: 'bg-primary-tint text-primary', accepted: 'bg-primary text-white', rejected: 'bg-surface text-muted border border-line', withdrawn: 'bg-surface text-muted border border-line' }
const btn = 'min-h-11 rounded-lg border border-primary px-3 text-sm text-primary'

export default function FarmerApplicationsPage() {
  const queryClient = useQueryClient()
  const [confirmId, setConfirmId] = useState(null)
  const [notice, setNotice] = useState(null)
  const apps = useQuery({ queryKey: ['my-applications'], queryFn: listMyApplications })
  const invites = useQuery({ queryKey: ['my-invitations'], queryFn: listMyInvitations })
  const refresh = () => {
    for (const key of ['my-applications', 'my-invitations', 'dashboard-stats']) queryClient.invalidateQueries({ queryKey: [key] })
  }
  const answerInvite = useMutation({
    mutationFn: (args) => respondToInvitation(args),
    onSuccess: (result, args) => {
      setNotice(result === 'expired' ? { tone: 'error', text: 'This invitation has expired.' } : { tone: 'success', text: args.action === 'accept' ? 'You accepted the invitation.' : 'Invitation declined.' })
      refresh()
    },
    onError: (e) => setNotice({ tone: 'error', text: friendlyDbError(e) }),
  })
  const answerApp = useMutation({
    mutationFn: (args) => respondToApplication(args),
    onSuccess: (_, args) => {
      setConfirmId(null)
      setNotice({ tone: 'success', text: args.action === 'accept' ? 'You accepted the offer. Congratulations!' : 'Application withdrawn.' })
      refresh()
    },
    onError: (e) => {
      setConfirmId(null)
      setNotice({ tone: 'error', text: friendlyDbError(e) })
    },
  })

  const pending = (invites.data ?? []).filter((i) => i.status === 'pending')
  const other = (invites.data ?? []).filter((i) => i.status !== 'pending')

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">My applications</h1>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Invitations ({pending.length} waiting)</h2>
        {invites.isPending && <Spinner />}
        {invites.isError && <Alert tone="error">{friendlyDbError(invites.error)}</Alert>}
        {invites.isSuccess && (invites.data.length === 0) && <p className="text-sm text-muted">No invitations yet.</p>}
        <ul className="flex flex-col gap-3">
          {[...pending, ...other].map((i) => (
            <li key={i.invitation_id} className="flex flex-col gap-2 rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{i.job_title}</h3>
                <span className="text-sm text-muted">from {i.company_name}</span>
                <span className="text-xs font-medium">{INVITATION_STATUS[i.status]}</span>
              </div>
              {i.message && <p className="text-sm">“{i.message}”</p>}
              <div><MessageButton role="farmer" jobId={i.job_id} label="Message company" /></div>
              {i.status === 'pending' && (
                <div className="flex flex-wrap gap-2">
                  <button className={btn} disabled={answerInvite.isPending} onClick={() => { setNotice(null); answerInvite.mutate({ invitationId: i.invitation_id, action: 'accept' }) }}>Accept</button>
                  <button className="min-h-11 px-3 text-sm text-danger underline" disabled={answerInvite.isPending} onClick={() => { setNotice(null); answerInvite.mutate({ invitationId: i.invitation_id, action: 'decline' }) }}>Decline</button>
                  <span className="self-center text-xs text-muted">Answer by {new Date(i.expires_at).toLocaleDateString()}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Applications</h2>
        {apps.isPending && <Spinner />}
        {apps.isError && <Alert tone="error">{friendlyDbError(apps.error)}</Alert>}
        {apps.isSuccess && apps.data.length === 0 && <div className="rounded-xl border border-line p-8 text-center text-muted">You have not applied for any job yet. <Link to="/farmer/jobs" className="text-primary underline">Browse jobs</Link></div>}
        <ul className="flex flex-col gap-3">
          {(apps.data ?? []).map((a) => (
            <li key={a.application_id} className="flex flex-col gap-2 rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{a.job_title}</h3>
                <span className={`rounded-full px-3 py-0.5 text-xs font-medium ${tone[a.status]}`}>{APPLICATION_STATUS[a.status]}</span>
              </div>
              <p className="text-sm text-muted">{a.company_name} · {jobTypeLabel(a.job_type)} · {[a.job_district, a.job_state].filter(Boolean).join(', ')}{a.source === 'invited' ? ' · Invited' : ''}</p>
              <div><MessageButton role="farmer" jobId={a.job_id} label="Message company" /></div>
              {a.status === 'offered' && <div><button className={btn} disabled={answerApp.isPending} onClick={() => { setNotice(null); answerApp.mutate({ applicationId: a.application_id, action: 'accept' }) }}>Accept offer</button></div>}
              {['submitted', 'shortlisted', 'offered'].includes(a.status) && (confirmId === a.application_id ? (
                <div className="flex items-center gap-3">
                  <span className="text-sm">Withdraw this application?</span>
                  <button className="min-h-11 rounded-lg bg-danger px-3 text-sm text-white" onClick={() => { setNotice(null); answerApp.mutate({ applicationId: a.application_id, action: 'withdraw' }) }}>Confirm withdraw</button>
                  <button className="min-h-11 px-3 text-sm underline" onClick={() => setConfirmId(null)}>Keep</button>
                </div>
              ) : (
                <div><button className="min-h-11 text-sm text-danger underline" onClick={() => setConfirmId(a.application_id)}>Withdraw</button></div>
              ))}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
