import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import OfferStatusBadge from '../components/OfferStatusBadge.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { formatINR, formatQty } from '../../../lib/format.js'
import { listMyOffers } from '../api/offersApi.js'

function Row({ offer: o, role }) {
  const other = role === 'farmer' ? o.buyer_name : o.farmer_name
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">{o.crop_name}</h3>
          <OfferStatusBadge status={o.status} />
        </div>
        <p className="text-sm text-muted">{role === 'farmer' ? 'Buyer' : 'Farmer'}: {other}</p>
        <p className="text-sm">{formatQty(o.quantity)} {o.unit} at {formatINR(o.price_per_unit)} per {o.unit}</p>
      </div>
      <Link to={`/${role}/offers/${o.offer_id}`} className="inline-flex min-h-11 items-center rounded-lg border border-primary px-4 text-sm text-primary">
        Open
      </Link>
    </li>
  )
}

function Group({ title, items, role }) {
  if (items.length === 0) return null
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title} ({items.length})</h2>
      <ul className="flex flex-col gap-3">{items.map((o) => <Row key={o.offer_id} offer={o} role={role} />)}</ul>
    </div>
  )
}

export default function OffersListPage({ role }) {
  const offers = useQuery({ queryKey: ['my-offers'], queryFn: listMyOffers })
  const all = offers.data ?? []
  const open = all.filter((o) => o.status === 'open')
  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold">{role === 'farmer' ? 'Offers on your products' : 'My offers'}</h1>
      {offers.isPending && <Spinner />}
      {offers.isError && <Alert tone="error">{friendlyDbError(offers.error)}</Alert>}
      {offers.isSuccess && all.length === 0 && (
        <div className="rounded-xl border border-line p-8 text-center text-muted">
          {role === 'farmer' ? 'No buyer has made an offer yet.' : <>You have not made any offers yet. <Link to="/products" className="text-primary underline">Browse products</Link></>}
        </div>
      )}
      <Group title="Waiting for you" items={open.filter((o) => o.awaiting === role)} role={role} />
      <Group title="Waiting for the other side" items={open.filter((o) => o.awaiting !== role)} role={role} />
      <Group title="Closed" items={all.filter((o) => o.status !== 'open')} role={role} />
    </section>
  )
}
