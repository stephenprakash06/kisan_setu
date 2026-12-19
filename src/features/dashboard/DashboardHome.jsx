import { useAuth } from '../auth/AuthContext.js'
import Alert from '../../components/feedback/Alert.jsx'

const NEXT = {
  farmer: 'Verification and product listing arrive in the next build steps. Once verified, you will list your produce here.',
  buyer: 'Browsing products and making offers arrive in a later build step.',
  company: 'Verification, farmer search and job posting arrive in later build steps.',
  admin: 'The verification queue and moderation tools arrive in later build steps.',
}

export default function DashboardHome() {
  const { profile } = useAuth()
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Welcome, {profile.full_name}</h1>
      <Alert tone="info">{NEXT[profile.role]}</Alert>
    </section>
  )
}
