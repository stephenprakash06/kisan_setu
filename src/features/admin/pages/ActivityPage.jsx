import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { formatINR, formatQty } from '../../../lib/format.js'
import { OFFER_STATUS, ORDER_STATUS } from '../../../lib/offerText.js'
import { listOffers, listOrders } from '../api/adminApi.js'

export default function ActivityPage() {
  const [tab, setTab] = useState('offers')
  const data = useQuery({ queryKey: ['admin-activity', tab], queryFn: () => (tab === 'offers' ? listOffers() : listOrders()) })
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Trading activity</h1>
      <div role="tablist" className="flex gap-2">
        {[['offers', 'Negotiations'], ['orders', 'Orders']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-11 rounded-lg px-3 text-sm ${tab === k ? 'bg-primary text-white' : 'border border-line'}`}>{l}</button>
        ))}
      </div>
      {data.isPending && <Spinner />}
      {data.isError && <Alert tone="error">{friendlyDbError(data.error)}</Alert>}
      {data.isSuccess && data.data.length === 0 && <p className="text-muted">Nothing yet.</p>}
      {data.isSuccess && data.data.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted"><th className="p-2">Crop</th><th className="p-2">Farmer</th><th className="p-2">Buyer</th><th className="p-2">Quantity</th><th className="p-2">{tab === 'offers' ? 'Price' : 'Total'}</th><th className="p-2">Status</th></tr></thead>
            <tbody>
              {data.data.map((r) => (
                <tr key={r.offer_id ?? r.order_id} className="border-t border-line">
                  <td className="p-2">{r.crop_name}</td><td className="p-2">{r.farmer_name}</td><td className="p-2">{r.buyer_name}</td>
                  <td className="p-2">{formatQty(r.quantity)}</td><td className="p-2">{formatINR(tab === 'offers' ? r.price_per_unit : r.total_amount)}</td>
                  <td className="p-2">{(tab === 'offers' ? OFFER_STATUS : ORDER_STATUS)[r.status]}{r.cancel_reason ? `: ${r.cancel_reason}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
