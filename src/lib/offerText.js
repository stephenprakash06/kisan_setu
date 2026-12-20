import { formatINR, formatQty } from './format.js'

export const OFFER_STATUS = { open: 'Open', accepted: 'Accepted', rejected: 'Declined', withdrawn: 'Withdrawn', expired: 'Expired' }
export const ORDER_STATUS = { confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled' }

// "You offered ₹25.00 per kg for 100 kg", "Demo Farmer 1 countered with ..."
export function historyLine(row, { myId, farmerName, buyerName, farmerId, unit }) {
  if (row.action === 'expire') return 'The negotiation expired.'
  const who = row.actor_id === myId ? 'You' : row.actor_id === farmerId ? farmerName : buyerName
  const terms = row.price_per_unit != null ? ` ${formatINR(row.price_per_unit)} per ${unit} for ${formatQty(row.quantity)} ${unit}` : ''
  switch (row.action) {
    case 'offer': return `${who} offered${terms}`
    case 'counteroffer': return `${who} countered with${terms}`
    case 'accept': return `${who} accepted${terms}`
    case 'reject': return `${who} declined the offer`
    case 'withdraw': return `${who} withdrew the offer`
    default: return `${who} ${row.action}`
  }
}
