import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { startConversation, startConversationAboutJob } from '../api/messagingApi.js'

// Opens (or creates) the conversation with a person, or with the company behind a job.
export default function MessageButton({ role, otherId, jobId, label = 'Message' }) {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const start = useMutation({
    mutationFn: () => (jobId ? startConversationAboutJob(jobId) : startConversation(otherId)),
    onSuccess: (id) => navigate(`/${role}/messages/${id}`),
    onError: (e) => setError(friendlyDbError(e)),
  })
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" className="min-h-11 rounded-lg border border-primary px-3 text-sm text-primary disabled:opacity-50" disabled={start.isPending} onClick={() => { setError(''); start.mutate() }}>
        {label}
      </button>
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </span>
  )
}
