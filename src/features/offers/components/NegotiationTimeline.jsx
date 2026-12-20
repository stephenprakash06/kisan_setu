import { historyLine } from '../../../lib/offerText.js'

export default function NegotiationTimeline({ history, offer, myId }) {
  return (
    <ol className="flex flex-col gap-2" aria-label="Negotiation history">
      {history.map((row) => (
        <li key={row.id} className="rounded-lg border border-line p-3 text-sm">
          <div>{historyLine(row, { myId, farmerName: offer.farmer_name, buyerName: offer.buyer_name, farmerId: offer.farmer_id, unit: offer.unit })}</div>
          {row.note && <div className="mt-1 text-muted">“{row.note}”</div>}
          <div className="mt-1 text-xs text-muted">{new Date(row.created_at).toLocaleString()}</div>
        </li>
      ))}
    </ol>
  )
}
