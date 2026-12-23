import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { unreadCount } from '../api/notificationsApi.js'

export default function NotificationBell({ role }) {
  const { data = 0 } = useQuery({ queryKey: ['unread-notifications'], queryFn: unreadCount, refetchInterval: 30_000 })
  return (
    <Link to={`/${role}/notifications`} aria-label={data > 0 ? `Notifications, ${data} unread` : 'Notifications'} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-ink">
      Notifications
      {data > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-white">{data > 99 ? '99+' : data}</span>}
    </Link>
  )
}
