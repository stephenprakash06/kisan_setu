import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { getStats } from '../api/adminApi.js'

const CARDS = [
  ['pending_verifications', 'Pending verifications', '/admin/verification'], ['open_reports', 'Open reports', '/admin/reports'],
  ['farmers', 'Farmers', '/admin/users'], ['buyers', 'Buyers', '/admin/users'], ['companies', 'Companies', '/admin/users'], ['suspended', 'Suspended accounts', '/admin/users'],
  ['active_listings', 'Active listings', '/admin/listings'], ['open_jobs', 'Open jobs', '/admin/jobs'],
  ['open_negotiations', 'Open negotiations', '/admin/activity'], ['confirmed_orders', 'Confirmed orders', '/admin/activity'],
]

export default function AdminOverview() {
  const stats = useQuery({ queryKey: ['admin-stats'], queryFn: getStats, refetchInterval: 30_000 })
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Overview</h1>
      {stats.isPending && <Spinner />}
      {stats.isError && <Alert tone="error">{friendlyDbError(stats.error)}</Alert>}
      {stats.isSuccess && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CARDS.map(([key, label, to]) => (
            <Link key={key} to={to} className="rounded-xl border border-line p-4 hover:bg-primary-tint">
              <div className="text-2xl font-bold">{stats.data[key]}</div>
              <div className="text-sm text-muted">{label}</div>
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}
