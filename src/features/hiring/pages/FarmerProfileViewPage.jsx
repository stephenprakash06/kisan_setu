import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthContext.js'
import Avatar from '../../../components/ui/Avatar.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import Button from '../../../components/ui/Button.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import { listMyJobs } from '../../jobs/api/jobsApi.js'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { AVAILABILITY } from '../../../lib/options.js'
import { getFarmerPublic, sendInvitation } from '../api/hiringApi.js'
import ReportButton from '../../reports/components/ReportButton.jsx'

function InvitePanel({ farmerId }) {
  const queryClient = useQueryClient()
  const jobs = useQuery({ queryKey: ['my-jobs'], queryFn: listMyJobs })
  const [jobId, setJobId] = useState('')
  const [message, setMessage] = useState('')
  const [notice, setNotice] = useState(null)
  const send = useMutation({
    mutationFn: (args) => sendInvitation(args),
    onSuccess: () => {
      setNotice({ tone: 'success', text: 'Invitation sent.' })
      setMessage('')
      queryClient.invalidateQueries({ queryKey: ['company-invitations'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
    },
    onError: (e) => setNotice({ tone: 'error', text: friendlyDbError(e) }),
  })
  const open = (jobs.data ?? []).filter((j) => j.status === 'open')

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
      <h2 className="text-lg font-semibold">Invite to a job</h2>
      {jobs.isPending && <Spinner />}
      {jobs.isSuccess && open.length === 0 && <p className="text-sm text-muted">You have no open jobs. <Link to="/company/jobs" className="text-primary underline">Open a job first</Link>.</p>}
      {open.length > 0 && (
        <>
          <label className="flex flex-col gap-1 text-sm">Job
            <select value={jobId} onChange={(e) => setJobId(e.target.value)} className="min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3">
              <option value="">Choose a job...</option>
              {open.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">Message (optional)
            <textarea rows={2} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} className="rounded-lg border border-[#9aa8a0] p-2" />
          </label>
          {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
          <Button
            className="self-start"
            disabled={send.isPending}
            onClick={() => {
              if (!jobId) return setNotice({ tone: 'error', text: 'Choose a job first.' })
              setNotice(null)
              send.mutate({ jobId, farmerId, message })
            }}
          >
            Send invitation
          </Button>
        </>
      )}
    </div>
  )
}

export default function FarmerProfileViewPage({ backTo = '/farmers' }) {
  const { id } = useParams()
  const { profile } = useAuth()
  const farmer = useQuery({ queryKey: ['farmer-public', id], queryFn: () => getFarmerPublic(id) })

  if (farmer.isPending) return <Spinner />
  if (farmer.isError) return <Alert tone="error">{friendlyDbError(farmer.error)}</Alert>
  const f = farmer.data
  if (!f) return <Alert tone="error">This farmer was not found.</Alert>
  const p = f.profiles
  const verified = p.verification === 'verified'
  const list = (items) => (items?.length ? items.join(', ') : 'Not shared')

  return (
    <section className="flex max-w-2xl flex-col gap-5">
      <Link to={backTo} className="text-sm text-primary underline">Back to farmers</Link>
      <div className="flex items-center gap-4">
        <Avatar name={p.full_name} path={p.avatar_path} size={72} />
        <div>
          <h1 className="text-2xl font-bold">{p.full_name}</h1>
          <span className={`rounded-full px-3 py-0.5 text-xs font-medium ${verified ? 'bg-primary-tint text-primary' : 'border border-line bg-surface text-muted'}`}>{verified ? 'Verified' : 'Not verified'}</span>
        </div>
      </div>
      <dl className="grid grid-cols-[10rem_1fr] gap-2 text-sm">
        <dt className="text-muted">Location</dt><dd>{[p.district, p.state].filter(Boolean).join(', ') || 'Not shared'}</dd>
        <dt className="text-muted">Experience</dt><dd>{f.experience_years != null ? `${f.experience_years} years` : 'Not shared'}</dd>
        <dt className="text-muted">Crops</dt><dd>{list(f.crops)}</dd>
        <dt className="text-muted">Skills</dt><dd>{list(f.skills)}</dd>
        <dt className="text-muted">Resources</dt><dd>{list(f.resources)}</dd>
        <dt className="text-muted">Availability</dt><dd>{AVAILABILITY.find((a) => a.value === f.availability)?.label}{f.availability_note ? ` · ${f.availability_note}` : ''}</dd>
      </dl>
      {f.bio && <p className="whitespace-pre-line text-sm">{f.bio}</p>}
      {profile?.role === 'company' && <InvitePanel farmerId={f.profile_id} />}
      <ReportButton type="user" targetId={f.profile_id} />
    </section>
  )
}
