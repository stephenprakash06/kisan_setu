import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Button from '../../../components/ui/Button.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { formatINR, formatQty } from '../../../lib/format.js'
import { ORDER_STATUS } from '../../../lib/offerText.js'
import { reasonSchema } from '../../../lib/validators/offers.js'
import { listMyOrders, updateOrderStatus } from '../../offers/api/offersApi.js'
import MessageButton from '../../messaging/components/MessageButton.jsx'

const tone = { confirmed: 'bg-warn-bg text-warn', completed: 'bg-primary-tint text-primary', cancelled: 'bg-surface text-muted border border-line' }

export default function OrdersPage({ role }) {
  const queryClient = useQueryClient()
  const orders = useQuery({ queryKey: ['my-orders'], queryFn: listMyOrders })
  const [cancelId, setCancelId] = useState(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const change = useMutation({
    mutationFn: (args) => updateOrderStatus(args),
    onSuccess: (_, args) => {
      setCancelId(null)
      setReason('')
      setNotice(args.action === 'complete' ? 'Order marked as completed.' : 'Order cancelled.')
      for (const key of ['my-orders', 'my-products', 'farmer-stats', 'dashboard-stats']) queryClient.invalidateQueries({ queryKey: [key] })
    },
    onError: (e) => setError(friendlyDbError(e)),
  })

  function confirmCancel(orderId) {
    const parsed = reasonSchema.safeParse(reason)
    if (!parsed.success) return setError(parsed.error.issues[0].message)
    setError('')
    change.mutate({ orderId, action: 'cancel', reason: parsed.data })
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Orders</h1>
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}
      {orders.isPending && <Spinner />}
      {orders.isError && <Alert tone="error">{friendlyDbError(orders.error)}</Alert>}
      {orders.isSuccess && orders.data.length === 0 && <div className="rounded-xl border border-line p-8 text-center text-muted">You have no orders yet. An order is created when an offer is accepted.</div>}
      <ul className="flex flex-col gap-3">
        {(orders.data ?? []).map((o) => (
          <li key={o.order_id} className="flex flex-col gap-3 rounded-xl border border-line p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">{o.crop_name}</h2>
              <span className={`rounded-full px-3 py-0.5 text-xs font-medium ${tone[o.status]}`}>{ORDER_STATUS[o.status]}</span>
            </div>
            <p className="text-sm">{formatQty(o.quantity)} {o.unit} at {formatINR(o.agreed_price_per_unit)} per {o.unit} · Total <strong>{formatINR(o.total_amount)}</strong></p>
            <p className="text-sm text-muted">{role === 'farmer' ? 'Buyer' : 'Farmer'}: {role === 'farmer' ? o.buyer_name : o.farmer_name} · {new Date(o.created_at).toLocaleDateString()}</p>
            <div><MessageButton role={role} otherId={role === 'farmer' ? o.buyer_id : o.farmer_id} /></div>
            {o.status === 'cancelled' && o.cancel_reason && <p className="text-sm text-muted">Reason: {o.cancel_reason}</p>}
            {o.status === 'confirmed' && (
              cancelId === o.order_id ? (
                <div className="flex flex-col gap-2">
                  <label className="flex flex-col gap-1 text-sm">Reason for cancelling
                    <textarea className="rounded-lg border border-[#9aa8a0] p-2" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
                  </label>
                  <div className="flex gap-3">
                    <Button onClick={() => confirmCancel(o.order_id)} disabled={change.isPending}>Confirm cancel</Button>
                    <Button variant="secondary" onClick={() => { setCancelId(null); setError('') }}>Keep order</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-3">
                  <Button onClick={() => { setError(''); setNotice(''); change.mutate({ orderId: o.order_id, action: 'complete' }) }} disabled={change.isPending}>Mark completed</Button>
                  <Button variant="secondary" onClick={() => { setError(''); setNotice(''); setCancelId(o.order_id) }}>Cancel order</Button>
                </div>
              )
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
