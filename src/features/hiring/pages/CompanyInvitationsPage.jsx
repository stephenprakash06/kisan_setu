import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { INVITATION_STATUS } from '../../../lib/hiringText.js'
import { listCompanyInvitations, withdrawInvitation } from '../api/hiringApi.js'
import MessageButton from '../../messaging/components/MessageButton.jsx'

export default function CompanyInvitationsPage() {
  const queryClient = useQueryClient()
  const [confirmId, setConfirmId] = useState(null)
  const [error, setError] = useState('')
  const list = useQuery({ queryKey: ['company-invitations'], queryFn: listCompanyInvitations })
  const withdraw = useMutation({
    mutationFn: (args) => withdrawInvitation(args),
    onSuccess: () => {
      setConfirmId(null)
      queryClient.invalidateQueries({ queryKey: ['company-invitations'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
    },
    onError: (e) => {
      setConfirmId(null)
      setError(friendlyDbError(e))
    },
  })
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Invitations</h1>
      {error && <Alert tone="error">{error}</Alert>}
      {list.isPending && <Spinner />}
      {list.isError && <Alert tone="error">{friendlyDbError(list.error)}</Alert>}
      {list.isSuccess && list.data.length === 0 && <div className="rounded-xl border border-line p-8 text-center text-muted">You have not invited anyone yet. <Link to="/company/farmers" className="text-primary underline">Find farmers</Link></div>}
      <ul className="flex flex-col gap-3">
        {(list.data ?? []).map((i) => (
          <li key={i.invitation_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
            <div className="flex flex-col gap-1">
              <h2 className="font-semibold"><Link to={`/company/farmers/${i.farmer_id}`} className="hover:underline">{i.farmer_name}</Link></h2>
              <p className="text-sm text-muted">For: {i.job_title} · <strong>{INVITATION_STATUS[i.status]}</strong>{i.status === 'pending' && ` · expires ${new Date(i.expires_at).toLocaleDateString()}`}</p>
              {i.message && <p className="text-sm">“{i.message}”</p>}
              <div><MessageButton role="company" otherId={i.farmer_id} /></div>
            </div>
            {i.status === 'pending' && (confirmId === i.invitation_id ? (
              <div className="flex items-center gap-3">
                <button className="min-h-11 rounded-lg bg-danger px-3 text-sm text-white" onClick={() => { setError(''); withdraw.mutate({ invitationId: i.invitation_id }) }}>Confirm withdraw</button>
                <button className="min-h-11 px-3 text-sm underline" onClick={() => setConfirmId(null)}>Keep</button>
              </div>
            ) : (
              <button className="min-h-11 px-3 text-sm text-danger underline" onClick={() => setConfirmId(i.invitation_id)}>Withdraw</button>
            ))}
          </li>
        ))}
      </ul>
    </section>
  )
}
