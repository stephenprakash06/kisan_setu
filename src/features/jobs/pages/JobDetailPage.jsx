import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Button from '../../../components/ui/Button.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import Avatar from '../../../components/ui/Avatar.jsx'
import { applyToJob, listMyApplications } from '../../hiring/api/hiringApi.js'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { APPLICATION_STATUS } from '../../../lib/hiringText.js'
import { jobTypeLabel, payText } from '../../../lib/validators/jobs.js'
import { getOpenJob } from '../api/jobsApi.js'
import ReportButton from '../../reports/components/ReportButton.jsx'

export default function JobDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const [note, setNote] = useState('')
  const [notice, setNotice] = useState(null)
  const job = useQuery({ queryKey: ['open-job', id], queryFn: () => getOpenJob(id) })
  const mine = useQuery({ queryKey: ['my-applications'], queryFn: listMyApplications })
  const apply = useMutation({
    mutationFn: (args) => applyToJob(args),
    onSuccess: () => {
      setNotice({ tone: 'success', text: 'Application sent.' })
      queryClient.invalidateQueries({ queryKey: ['my-applications'] })
    },
    onError: (e) => setNotice({ tone: 'error', text: friendlyDbError(e) }),
  })

  if (job.isPending || mine.isPending) return <Spinner />
  if (job.isError) return <Alert tone="error">{friendlyDbError(job.error)}</Alert>
  const j = job.data
  if (!j) {
    return (
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold">Job not available</h1>
        <p className="text-muted">This job is closed or no longer exists.</p>
        <Link to="/farmer/jobs" className="text-primary underline">Back to jobs</Link>
      </section>
    )
  }
  const c = j.companies
  const existing = (mine.data ?? []).find((a) => a.job_id === j.id)
  const canApply = !existing || existing.status === 'withdrawn'

  return (
    <section className="flex max-w-3xl flex-col gap-5">
      <Link to="/farmer/jobs" className="text-sm text-primary underline">Back to jobs</Link>
      <h1 className="text-3xl font-bold">{j.title}</h1>
      <p className="text-muted">{jobTypeLabel(j.job_type)} · {[j.district, j.state].filter(Boolean).join(', ')}</p>
      <dl className="grid grid-cols-[10rem_1fr] gap-2 text-sm">
        <dt className="text-muted">Pay</dt><dd>{payText(j)}</dd>
        <dt className="text-muted">Openings</dt><dd>{j.openings}</dd>
        {j.start_date && (<><dt className="text-muted">Starts</dt><dd>{j.start_date}</dd></>)}
        {j.application_deadline && (<><dt className="text-muted">Apply by</dt><dd>{j.application_deadline}</dd></>)}
        {j.availability_required && (<><dt className="text-muted">Availability needed</dt><dd>{j.availability_required}</dd></>)}
        {j.skills_required?.length > 0 && (<><dt className="text-muted">Skills wanted</dt><dd>{j.skills_required.join(', ')}</dd></>)}
      </dl>
      <p className="whitespace-pre-line">{j.description}</p>
      {j.requirements && (<div><h2 className="font-semibold">Requirements</h2><p className="whitespace-pre-line text-sm">{j.requirements}</p></div>)}
      {j.contract_terms && (<div><h2 className="font-semibold">Contract terms</h2><p className="whitespace-pre-line text-sm">{j.contract_terms}</p></div>)}

      {c && (
        <div className="flex gap-3 rounded-xl border border-line p-4">
          <Avatar name={c.name} path={c.profiles?.avatar_path} size={48} />
          <div className="flex flex-col gap-1 text-sm">
            <h2 className="text-base font-semibold">{c.name}</h2>
            {c.description && <p className="whitespace-pre-line">{c.description}</p>}
            <p className="text-muted">{[c.district, c.state].filter(Boolean).join(', ')}</p>
            {c.website && <p><a href={c.website} target="_blank" rel="noopener noreferrer" className="text-primary underline">{c.website}</a></p>}
            {(c.contact_email || c.contact_phone) && <p className="text-muted">{[c.contact_email, c.contact_phone].filter(Boolean).join(' · ')}</p>}
          </div>
        </div>
      )}

      <ReportButton type="job" targetId={j.id} />

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {existing && !canApply && <Alert tone="info">Your application: <strong>{APPLICATION_STATUS[existing.status]}</strong>. <Link to="/farmer/applications" className="font-medium underline">See your applications</Link></Alert>}
      {canApply && (
        <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
          <h2 className="text-lg font-semibold">Apply for this job</h2>
          <label className="flex flex-col gap-1 text-sm">Message to the company (optional)
            <textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="rounded-lg border border-[#9aa8a0] p-2" />
          </label>
          <Button className="self-start" disabled={apply.isPending} onClick={() => { setNotice(null); apply.mutate({ jobId: j.id, note }) }}>{apply.isPending ? 'Sending...' : 'Apply'}</Button>
        </div>
      )}
    </section>
  )
}
