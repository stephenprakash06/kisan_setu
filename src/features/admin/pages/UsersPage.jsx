import { useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Button from '../../../components/ui/Button.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import StatusBadge from '../../../components/ui/StatusBadge.jsx'
import ReasonAction from '../components/ReasonAction.jsx'
import Pager from '../components/Pager.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { ROLE_LABEL } from '../../../lib/navigation.js'
import * as api from '../api/adminApi.js'

const selectClass = 'min-h-11 rounded-lg border border-[#9aa8a0] bg-white px-3 text-sm'

// Phone numbers and messages are private: each look is written to the audit log by the database.
function PrivateData({ user }) {
  const [phone, setPhone] = useState(undefined)
  const [conversations, setConversations] = useState(null)
  const [thread, setThread] = useState(null)
  const [error, setError] = useState('')
  const run = async (fn) => {
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(friendlyDbError(e))
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted">Looking at private data is recorded in the audit log.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="min-h-11 rounded-lg border border-primary px-3 text-sm text-primary" onClick={() => run(async () => setPhone(await api.getContact(user.id)))}>Show phone number</button>
        <button type="button" className="min-h-11 rounded-lg border border-primary px-3 text-sm text-primary" onClick={() => run(async () => { setThread(null); setConversations(await api.listConversationsOf(user.id)) })}>Show conversations</button>
      </div>
      {phone !== undefined && <p className="text-sm">Phone: <strong>{phone ?? 'none saved'}</strong></p>}
      {conversations && conversations.length === 0 && <p className="text-sm text-muted">No conversations.</p>}
      {conversations?.map((c) => (
        <div key={c.conversation_id} className="flex items-center gap-3 text-sm">
          <span>With {c.other_name} ({c.message_count} messages)</span>
          <button type="button" className="min-h-11 text-primary underline" onClick={() => run(async () => setThread(await api.readConversation(c.conversation_id)))}>Read</button>
        </div>
      ))}
      {thread && (
        <ol aria-label="Conversation" className="flex max-h-72 flex-col-reverse gap-2 overflow-y-auto rounded-lg border border-line p-3 text-sm">
          {thread.map((m) => <li key={m.message_id}><strong>{m.sender_name}:</strong> <span className="whitespace-pre-wrap">{m.body}</span></li>)}
        </ol>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  )
}

export default function UsersPage() {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState('')
  const [filters, setFilters] = useState({ search: '', role: '', status: '' })
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState(null)
  const users = useQuery({ queryKey: ['admin-users', filters, page], queryFn: () => api.listUsers({ ...filters, page }), placeholderData: keepPreviousData })
  const change = (patch) => { setFilters({ ...filters, ...patch }); setPage(1) }
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-users'] })
    queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
  }
  const done = async (promise) => { await promise; refresh() }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Users</h1>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); change({ search: draft }) }} noValidate>
        <label className="flex flex-col gap-1 text-sm">Name or email
          <input value={draft} onChange={(e) => setDraft(e.target.value)} className={selectClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Role
          <select value={filters.role} onChange={(e) => change({ role: e.target.value })} className={selectClass}>
            <option value="">All</option><option value="farmer">Farmers</option><option value="buyer">Buyers</option><option value="company">Companies</option><option value="admin">Admins</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">Account
          <select value={filters.status} onChange={(e) => change({ status: e.target.value })} className={selectClass}>
            <option value="">All</option><option value="active">Active</option><option value="suspended">Suspended</option>
          </select>
        </label>
        <Button type="submit">Search</Button>
      </form>
      {users.isPending && <Spinner />}
      {users.isError && <Alert tone="error">{friendlyDbError(users.error)}</Alert>}
      {users.isSuccess && users.data.total === 0 && <p className="rounded-xl border border-line p-6 text-center text-muted">No users found.</p>}
      <ul className="flex flex-col gap-3">
        {(users.data?.items ?? []).map((u) => (
          <li key={u.id} className="flex flex-col gap-3 rounded-xl border border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold">{u.full_name}</h2>
                <p className="text-sm text-muted">{u.email} · {ROLE_LABEL[u.role]} · {[u.district, u.state].filter(Boolean).join(', ') || 'no location'}</p>
              </div>
              <div className="flex items-center gap-2">
                {u.status === 'suspended' && <span className="rounded-full bg-danger-bg px-3 py-0.5 text-xs text-danger">Suspended</span>}
                {(u.role === 'farmer' || u.role === 'company') && <StatusBadge status={u.verification} />}
                {u.role !== 'admin' && <button type="button" aria-expanded={openId === u.id} className="min-h-11 rounded-lg border border-primary px-3 text-sm text-primary" onClick={() => setOpenId(openId === u.id ? null : u.id)}>Manage</button>}
              </div>
            </div>
            {openId === u.id && (
              <div className="flex flex-col gap-3 border-t border-line pt-3">
                <div className="flex flex-wrap items-start gap-2">
                  {u.status === 'active'
                    ? <ReasonAction label="Suspend" confirmLabel="Confirm suspend" onConfirm={(reason) => done(api.setAccountStatus({ id: u.id, status: 'suspended', reason }))} />
                    : <ReasonAction label="Reactivate" confirmLabel="Confirm reactivate" danger={false} onConfirm={(reason) => done(api.setAccountStatus({ id: u.id, status: 'active', reason }))} />}
                  {u.verification === 'verified' && (u.role === 'farmer' || u.role === 'company') && <ReasonAction label="Remove verified badge" confirmLabel="Confirm remove badge" onConfirm={(reason) => done(api.revokeVerification({ id: u.id, reason }))} />}
                  {u.has_picture && <ReasonAction label="Remove picture" confirmLabel="Confirm remove picture" onConfirm={(reason) => done(api.removeAvatar({ id: u.id, reason }))} />}
                </div>
                <PrivateData user={u} />
              </div>
            )}
          </li>
        ))}
      </ul>
      <Pager page={page} total={users.data?.total ?? 0} onPage={setPage} />
    </section>
  )
}
