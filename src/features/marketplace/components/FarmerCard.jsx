import Avatar from '../../../components/ui/Avatar.jsx'
import { AVAILABILITY } from '../../../lib/options.js'

// Public farmer card: never shows the village or phone number.
export default function FarmerCard({ farmer }) {
  const p = farmer.profiles
  const verified = p.verification === 'verified'
  return (
    <li className="flex gap-3 rounded-xl border border-line p-4">
      <Avatar name={p.full_name} path={p.avatar_path} size={48} />
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{p.full_name}</h2>
          <span className={`rounded-full px-3 py-0.5 text-xs font-medium ${verified ? 'bg-primary-tint text-primary' : 'border border-line bg-surface text-muted'}`}>
            {verified ? 'Verified' : 'Not verified'}
          </span>
        </div>
        <p className="text-sm text-muted">
          {[p.district, p.state].filter(Boolean).join(', ') || 'Location not shared'}
          {farmer.experience_years != null && ` · ${farmer.experience_years} yrs experience`}
        </p>
        {farmer.crops?.length > 0 && <p className="text-sm">Grows: {farmer.crops.join(', ')}</p>}
        <p className="text-sm text-muted">{AVAILABILITY.find((a) => a.value === farmer.availability)?.label}</p>
      </div>
    </li>
  )
}
