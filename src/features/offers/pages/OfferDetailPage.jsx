import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthContext.js'
import Alert from '../../../components/feedback/Alert.jsx'
import Button from '../../../components/ui/Button.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import NegotiationTimeline from '../components/NegotiationTimeline.jsx'
import OfferForm from '../components/OfferForm.jsx'
import OfferStatusBadge from '../components/OfferStatusBadge.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { formatINR, formatQty } from '../../../lib/format.js'
import { getOfferHistory, listMyOffers, respondToOffer } from '../api/offersApi.js'
import MessageButton from '../../messaging/components/MessageButton.jsx'

const MAX_ROUNDS = 10

// One negotiation. The buttons shown follow the rules enforced by the database:
// only the side whose turn it is can answer; the buyer can withdraw at any time while it is open.
export default function OfferDetailPage({ role }) {
  const { id } = useParams()
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const [panel, setPanel] = useState(null) // 'accept' | 'counter' | 'reject' | 'withdraw'
  const [note, setNote] = useState('')
  const [notice, setNotice] = useState(null)

  const offers = useQuery({ queryKey: ['my-offers'], queryFn: listMyOffers })
  const offer = offers.data?.find((o) => o.offer_id === id)
  const history = useQuery({ queryKey: ['offer-history', id], queryFn: () => getOfferHistory(id), enabled: Boolean(offer) })

  const respond = useMutation({
    mutationFn: (args) => respondToOffer({ offerId: id, ...args }),
    onSuccess: (result, args) => {
      setPanel(null)
      setNote('')
      if (result === 'expired') setNotice({ tone: 'error', text: 'This negotiation has expired.' })
      else setNotice({ tone: 'success', text: { accept: 'Accepted. An order was created.', reject: 'Declined.', counter: 'Your answer was sent.', withdraw: 'Withdrawn.' }[args.action] })
      for (const key of ['my-offers', 'offer-history', 'my-orders', 'farmer-stats', 'dashboard-stats']) queryClient.invalidateQueries({ queryKey: [key] })
    },
    onError: (e, args) => {
      // The counter form shows its own error and stays open, so the person keeps what they typed.
      if (args.action === 'counter') return
      setPanel(null)
      setNotice({ tone: 'error', text: friendlyDbError(e) })
    },
  })
  // For buttons: the result is handled by onSuccess / onError above, nothing is left unhandled.
  const act = (args) => {
    setNotice(null)
    respond.mutate(args)
  }
  // For the counter form: it needs the promise so it can show its own error.
  const actAndWait = (args) => {
    setNotice(null)
    return respond.mutateAsync(args)
  }

  if (offers.isPending) return <Spinner />
  if (offers.isError) return <Alert tone="error">{friendlyDbError(offers.error)}</Alert>
  if (!offer) return <Alert tone="error">This negotiation was not found.</Alert>

  const isOpen = offer.status === 'open'
  const myTurn = isOpen && offer.awaiting === role
  const other = role === 'farmer' ? offer.buyer_name : offer.farmer_name
  const total = Number(offer.quantity) * Number(offer.price_per_unit)
  const atLimit = offer.round_count >= MAX_ROUNDS

  return (
    <section className="flex max-w-2xl flex-col gap-5">
      <Link to={`/${role}/offers`} className="text-sm text-primary underline">Back to offers</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{offer.crop_name}</h1>
        <OfferStatusBadge status={offer.status} />
      </div>
      {notice && <Alert tone={notice.tone}>{notice.text}{notice.text.startsWith('Accepted') && <> <Link to={`/${role}/orders`} className="font-medium underline">View orders</Link></>}</Alert>}

      <div className="flex flex-col gap-1 rounded-xl border border-line p-4">
        <p className="text-sm text-muted">{role === 'farmer' ? 'Buyer' : 'Farmer'}: {other}</p>
        <div><MessageButton role={role} otherId={role === 'farmer' ? offer.buyer_id : offer.farmer_id} /></div>
        <p className="text-lg">{formatQty(offer.quantity)} {offer.unit} at <strong>{formatINR(offer.price_per_unit)}</strong> per {offer.unit}</p>
        <p className="text-sm">Total: {formatINR(total)}</p>
        <p className="text-sm text-muted">Listed at {formatINR(offer.listed_price)} per {offer.unit} · {formatQty(offer.available_quantity)} {offer.unit} in stock · Round {offer.round_count} of {MAX_ROUNDS}</p>
        {isOpen && <p className="text-sm text-muted">Expires {new Date(offer.expires_at).toLocaleDateString()}</p>}
        <p className="mt-1 font-medium">
          {!isOpen ? 'This negotiation is closed.' : myTurn ? 'It is your turn to answer.' : `Waiting for ${other}.`}
        </p>
      </div>

      {myTurn && (
        <div className="flex flex-col gap-3">
          {panel === null && (
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => setPanel('accept')}>Accept {formatINR(offer.price_per_unit)} per {offer.unit}</Button>
              {!atLimit && <Button variant="secondary" onClick={() => setPanel('counter')}>{role === 'farmer' ? 'Counter' : 'Revise offer'}</Button>}
              <Button variant="secondary" onClick={() => setPanel('reject')}>Decline</Button>
            </div>
          )}
          {atLimit && <p className="text-sm text-muted">The limit of {MAX_ROUNDS} rounds is reached. You can accept or decline.</p>}

          {panel === 'accept' && (
            <div className="flex flex-col gap-3 rounded-xl border border-primary p-4">
              <p>Accept {formatQty(offer.quantity)} {offer.unit} at {formatINR(offer.price_per_unit)} per {offer.unit}? The total is <strong>{formatINR(total)}</strong>. This creates an order{role === 'farmer' ? ' and reduces your stock' : ''}.</p>
              <div className="flex gap-3">
                <Button onClick={() => act({ action: 'accept' })} disabled={respond.isPending}>Yes, accept</Button>
                <Button variant="secondary" onClick={() => setPanel(null)}>Cancel</Button>
              </div>
            </div>
          )}
          {panel === 'counter' && (
            <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
              <h2 className="font-semibold">{role === 'farmer' ? 'Your counteroffer' : 'Your revised offer'}</h2>
              <OfferForm
                unit={offer.unit}
                maxQuantity={Number(offer.available_quantity)}
                defaults={{ quantity: String(offer.quantity), price: String(offer.price_per_unit) }}
                submitLabel="Send"
                onSubmit={({ quantity, price, note: n }) => actAndWait({ action: 'counter', quantity, price, note: n })}
              />
              <Button variant="secondary" onClick={() => setPanel(null)} className="self-start">Cancel</Button>
            </div>
          )}
          {panel === 'reject' && (
            <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
              <label className="flex flex-col gap-1 text-sm">Message (optional)
                <textarea className="rounded-lg border border-[#9aa8a0] p-2" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
              </label>
              <div className="flex gap-3">
                <Button onClick={() => act({ action: 'reject', note })} disabled={respond.isPending}>Confirm decline</Button>
                <Button variant="secondary" onClick={() => setPanel(null)}>Cancel</Button>
              </div>
            </div>
          )}
        </div>
      )}

      {isOpen && role === 'buyer' && (
        panel === 'withdraw' ? (
          <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
            <p className="text-sm">Withdraw your offer? The farmer will be told.</p>
            <div className="flex gap-3">
              <Button onClick={() => act({ action: 'withdraw' })} disabled={respond.isPending}>Confirm withdraw</Button>
              <Button variant="secondary" onClick={() => setPanel(null)}>Cancel</Button>
            </div>
          </div>
        ) : (
          panel === null && <button className="min-h-11 self-start text-sm text-danger underline" onClick={() => setPanel('withdraw')}>Withdraw offer</button>
        )
      )}

      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">History</h2>
        {history.isPending && <Spinner />}
        {history.isSuccess && <NegotiationTimeline history={history.data} offer={offer} myId={profile.id} />}
      </div>
    </section>
  )
}
