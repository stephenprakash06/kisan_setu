import { Link } from 'react-router-dom'
import { publicUrl } from '../../media/api/mediaApi.js'
import { formatINR, formatQty } from '../../../lib/format.js'
import { gradeLabel } from '../../../lib/options.js'

export default function ProductCard({ product: p }) {
  const first = [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0]
  const url = first && publicUrl('product-images', first.storage_path)
  return (
    <li className="flex flex-col overflow-hidden rounded-xl border border-line">
      {url ? <img src={url} alt="" className="h-40 w-full object-cover" /> : <div aria-hidden="true" className="h-40 w-full bg-primary-tint" />}
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h2 className="text-lg font-semibold">
          <Link to={`/products/${p.id}`} className="hover:underline">
            {p.crop_name}
          </Link>
        </h2>
        <p className="text-primary font-medium">
          {formatINR(p.expected_price)} per {p.unit}
        </p>
        <p className="text-sm text-muted">
          {formatQty(p.quantity_available)} {p.unit} available · {gradeLabel(p.quality_grade)}
        </p>
        <p className="text-sm text-muted">
          {p.district}, {p.state}
        </p>
      </div>
    </li>
  )
}
