import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import Button from '../../../components/ui/Button.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { safeRedirect } from '../../../lib/safeRedirect.js'
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../api/notificationsApi.js'

export default function NotificationsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const list = useQuery({ queryKey: ['notifications'], queryFn: listNotifications, refetchInterval: 30_000 })
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] })
    queryClient.invalidateQueries({ queryKey: ['unread-notifications'] })
  }
  const one = useMutation({ mutationFn: (id) => markNotificationRead(id), onSuccess: refresh })
  const all = useMutation({ mutationFn: () => markAllNotificationsRead(), onSuccess: refresh })

  function open(n) {
    if (!n.read_at) one.mutate(n.id)
    if (n.link_path) navigate(safeRedirect(n.link_path))
  }
  const unread = (list.data ?? []).filter((n) => !n.read_at).length

  return (
    <section className="flex max-w-2xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Notifications</h1>
        {unread > 0 && <Button variant="secondary" onClick={() => all.mutate()} disabled={all.isPending}>Mark all as read</Button>}
      </div>
      {list.isPending && <Spinner />}
      {list.isError && <Alert tone="error">{friendlyDbError(list.error)}</Alert>}
      {(one.isError || all.isError) && <Alert tone="error">{friendlyDbError(one.error ?? all.error)}</Alert>}
      {list.isSuccess && list.data.length === 0 && <p className="rounded-xl border border-line p-8 text-center text-muted">No notifications yet.</p>}
      <ul className="flex flex-col gap-2">
        {(list.data ?? []).map((n) => (
          <li key={n.id}>
            <button type="button" onClick={() => open(n)} className={`flex w-full flex-col gap-1 rounded-xl border p-4 text-left ${n.read_at ? 'border-line' : 'border-primary bg-primary-tint'}`}>
              <span className="flex items-center gap-2 font-medium">{n.title}{!n.read_at && <span className="text-xs text-primary">New</span>}</span>
              {n.body && <span className="text-sm text-muted">{n.body}</span>}
              <span className="text-xs text-muted">{new Date(n.created_at).toLocaleString()}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
