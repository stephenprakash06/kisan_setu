import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthContext.js'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import Avatar from '../../../components/ui/Avatar.jsx'
import Button from '../../../components/ui/Button.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { ROLE_LABEL } from '../../../lib/navigation.js'
import { listConversations, listMessages, markConversationRead, sendMessage } from '../api/messagingApi.js'
import ReportButton from '../../reports/components/ReportButton.jsx'

const POLL = 10_000 // screens refresh every 10 seconds while open

function Thread({ id, conversation }) {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const end = useRef(null)
  const messages = useQuery({ queryKey: ['messages', id], queryFn: () => listMessages(id), refetchInterval: POLL })
  const hasUnread = (messages.data ?? []).some((m) => m.sender_id !== profile.id && !m.read_at)
  const markRead = useMutation({
    mutationFn: () => markConversationRead(id),
    onSuccess: () => {
      for (const key of ['conversations', 'unread-notifications', 'notifications', 'messages']) queryClient.invalidateQueries({ queryKey: [key] })
    },
  })
  const { mutate: markNow } = markRead
  useEffect(() => {
    if (hasUnread) markNow()
  }, [hasUnread, markNow])
  const count = messages.data?.length ?? 0
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' })
  }, [count])

  const send = useMutation({
    mutationFn: (body) => sendMessage({ conversationId: id, senderId: profile.id, body }),
    onSuccess: () => {
      setDraft('')
      queryClient.invalidateQueries({ queryKey: ['messages', id] })
      queryClient.invalidateQueries({ queryKey: ['conversations'] })
    },
    onError: (e) => setError(friendlyDbError(e)),
  })
  const submit = () => {
    const body = draft.trim()
    if (!body || send.isPending) return
    setError('')
    send.mutate(body)
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
      {conversation && (
        <div className="flex items-center gap-3">
          <Avatar name={conversation.other_name} path={conversation.other_avatar_path} size={40} />
          <div>
            <h2 className="font-semibold">{conversation.other_name}</h2>
            <p className="text-xs text-muted">{ROLE_LABEL[conversation.other_role]}</p>
          </div>
        </div>
      )}
      {conversation && <ReportButton type="user" targetId={conversation.other_id} />}
      {messages.isPending && <Spinner />}
      {messages.isError && <Alert tone="error">{friendlyDbError(messages.error)}</Alert>}
      <ol aria-label="Messages" className="flex max-h-96 flex-col gap-2 overflow-y-auto">
        {(messages.data ?? []).map((m) => {
          const mine = m.sender_id === profile.id
          return (
            <li key={m.id} className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${mine ? 'self-end bg-primary text-white' : 'self-start bg-surface border border-line'}`}>
              <span className="sr-only">{mine ? 'You: ' : `${conversation?.other_name ?? 'Them'}: `}</span>
              <span className="whitespace-pre-wrap break-words">{m.body}</span>
              <span className={`mt-1 block text-[11px] ${mine ? 'text-white/80' : 'text-muted'}`}>{new Date(m.created_at).toLocaleString()}</span>
            </li>
          )
        })}
        <li ref={end} aria-hidden="true" />
      </ol>
      {messages.isSuccess && count === 0 && <p className="text-sm text-muted">No messages yet. Say hello.</p>}
      {error && <Alert tone="error">{error}</Alert>}
      <label className="flex flex-col gap-1 text-sm">Your message
        <textarea
          rows={2}
          maxLength={2000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit() }}
          className="rounded-lg border border-[#9aa8a0] p-2"
        />
        <span className="text-xs text-muted">Press Ctrl+Enter to send.</span>
      </label>
      <Button className="self-start" onClick={submit} disabled={send.isPending || !draft.trim()}>Send</Button>
    </div>
  )
}

export default function MessagesPage({ role }) {
  const { id } = useParams()
  const conversations = useQuery({ queryKey: ['conversations'], queryFn: listConversations, refetchInterval: POLL })
  const list = conversations.data ?? []
  const current = list.find((c) => c.conversation_id === id)

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Messages</h1>
      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <div className={id ? 'hidden lg:block' : ''}>
          {conversations.isPending && <Spinner />}
          {conversations.isError && <Alert tone="error">{friendlyDbError(conversations.error)}</Alert>}
          {conversations.isSuccess && list.length === 0 && <p className="rounded-xl border border-line p-4 text-sm text-muted">No conversations yet. Use the Message button on an offer, order or application.</p>}
          <ul className="flex flex-col gap-2">
            {list.map((c) => (
              <li key={c.conversation_id}>
                <Link to={`/${role}/messages/${c.conversation_id}`} aria-current={c.conversation_id === id ? 'page' : undefined} className={`flex items-center gap-3 rounded-xl border p-3 ${c.conversation_id === id ? 'border-primary bg-primary-tint' : 'border-line'}`}>
                  <Avatar name={c.other_name} path={c.other_avatar_path} size={40} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">{c.other_name}</span>
                    <span className="truncate text-xs text-muted">{c.last_message ?? 'No messages yet'}</span>
                  </span>
                  {Number(c.unread_count) > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-white">{c.unread_count}<span className="sr-only"> unread</span></span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        {id ? (
          <div className="flex flex-col gap-2">
            <Link to={`/${role}/messages`} className="text-sm text-primary underline lg:hidden">All conversations</Link>
            {conversations.isSuccess && !current ? <Alert tone="error">This conversation was not found.</Alert> : <Thread key={id} id={id} conversation={current} />}
          </div>
        ) : (
          <p className="hidden rounded-xl border border-line p-6 text-muted lg:block">Choose a conversation.</p>
        )}
      </div>
    </section>
  )
}
