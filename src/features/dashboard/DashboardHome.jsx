import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.js'
import Alert from '../../components/feedback/Alert.jsx'

const NEXT = {
  farmer: 'Product listing arrives in the next build step. Once verified, you will list your produce here.',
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
      <Alert tone="info">{NEXT[profile.role]}</Alert>
    </section>
  )
}
