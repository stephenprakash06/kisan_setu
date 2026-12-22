import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getStats } from './api/statsApi.js'
import { useAuth } from '../auth/AuthContext.js'
import Alert from '../../components/feedback/Alert.jsx'

const NEXT = {
  farmer: 'Messages arrive in a later build step.',
  buyer: 'Messages arrive in a later build step.',
  company: 'Messages arrive in a later build step.',
  admin: 'More moderation tools arrive in later build steps.',
}

const BANNER = {
  unverified: 'Verify your account to unlock listing and posting.',
  pending: 'Your verification is under review.',
  rejected: 'Your verification was rejected. Open the verification page to see why and try again.',
}

export default function DashboardHome() {
  const { profile } = useAuth()
  const needsVerification = profile.role === 'farmer' || profile.role === 'company'
  const banner = needsVerification ? BANNER[profile.verification] : null
  const hasStats = profile.role !== 'admin'
  const stats = useQuery({ queryKey: ['dashboard-stats', profile.role], queryFn: () => getStats(profile.role), enabled: hasStats })
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Welcome, {profile.full_name}</h1>
      {banner && (
        <Alert tone={profile.verification === 'rejected' ? 'error' : 'info'}>
          {banner}{' '}
          <Link to={`/${profile.role}/verification`} className="font-medium underline">
            Open verification
          </Link>
        </Alert>
      )}
      {hasStats && (
        <div className="grid gap-3 sm:grid-cols-3">
          {(profile.role === 'farmer'
            ? [['Active listings', stats.data?.activeListings, '/farmer/products'], ['Waiting for your answer', stats.data?.waitingForYou, '/farmer/offers'], ['Confirmed orders', stats.data?.confirmedOrders, '/farmer/orders']]
            : profile.role === 'company'
              ? [['Open jobs', stats.data?.openJobs, '/company/jobs'], ['New applications', stats.data?.newApplications, '/company/applications'], ['Invitations waiting', stats.data?.pendingInvitations, '/company/invitations']]
              : [['Open negotiations', stats.data?.openNegotiations, '/buyer/offers'], ['Waiting for your answer', stats.data?.waitingForYou, '/buyer/offers'], ['Confirmed orders', stats.data?.confirmedOrders, '/buyer/orders']]
          ).map(([label, n, to]) => (
            <Link key={label} to={to} className="rounded-xl border border-line p-4 hover:bg-primary-tint">
              <div className="text-2xl font-bold">{stats.isSuccess ? n : '-'}</div>
              <div className="text-sm text-muted">{label}</div>
            </Link>
          ))}
        </div>
      )}
      <Alert tone="info">{NEXT[profile.role]}</Alert>
    </section>
  )
}
