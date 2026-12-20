import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getFarmerStats } from './api/statsApi.js'
import { useAuth } from '../auth/AuthContext.js'
import Alert from '../../components/feedback/Alert.jsx'

const NEXT = {
  farmer: 'Offers, orders and jobs arrive in later build steps.',
  buyer: 'Browsing products and making offers arrive in a later build step.',
  company: 'Farmer search and job posting arrive in later build steps.',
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
  const stats = useQuery({ queryKey: ['farmer-stats'], queryFn: getFarmerStats, enabled: profile.role === 'farmer' })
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
      {profile.role === 'farmer' && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[['Active listings', stats.data?.activeListings], ['Open offers', stats.data?.openOffers], ['Confirmed orders', stats.data?.confirmedOrders]].map(([label, n]) => (
            <div key={label} className="rounded-xl border border-line p-4">
              <div className="text-2xl font-bold">{stats.isSuccess ? n : '-'}</div>
              <div className="text-sm text-muted">{label}</div>
            </div>
          ))}
        </div>
      )}
      <Alert tone="info">{NEXT[profile.role]}</Alert>
    </section>
  )
}
