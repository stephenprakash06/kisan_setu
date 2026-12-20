import { OFFER_STATUS } from '../../../lib/offerText.js'

const tone = {
  open: 'bg-warn-bg text-warn',
  accepted: 'bg-primary-tint text-primary',
  rejected: 'bg-danger-bg text-danger',
  withdrawn: 'bg-surface text-muted border border-line',
  expired: 'bg-surface text-muted border border-line',
}

export default function OfferStatusBadge({ status }) {
  return <span className={`rounded-full px-3 py-0.5 text-xs font-medium ${tone[status]}`}>{OFFER_STATUS[status] ?? status}</span>
}
