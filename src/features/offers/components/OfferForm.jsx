import { useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import FormField from '../../../components/ui/FormField.jsx'
import TextAreaField from '../../../components/ui/TextAreaField.jsx'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { formatINR, formatQty } from '../../../lib/format.js'
import { makeOfferSchema } from '../../../lib/validators/offers.js'

// Used for a first offer and for a counteroffer / revised offer.
// onSubmit receives { quantity, price, note } as numbers and may reject with an error to show.
export default function OfferForm({ unit, maxQuantity, defaults, submitLabel, onSubmit }) {
  const schema = useMemo(() => makeOfferSchema(maxQuantity), [maxQuantity])
  const [serverError, setServerError] = useState('')
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { quantity: '', price: '', note: '', ...defaults } })
  const [qty, price] = useWatch({ control, name: ['quantity', 'price'] })
  const total = Number(qty) > 0 && Number(price) > 0 ? Number(qty) * Number(price) : null

  async function submit(values) {
    setServerError('')
    try {
      await onSubmit({ quantity: values.quantity, price: values.price, note: values.note })
    } catch (e) {
      setServerError(friendlyDbError(e))
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="flex flex-col gap-3">
      {serverError && <Alert tone="error">{serverError}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={`Quantity (${unit})`} inputMode="decimal" hint={`Up to ${formatQty(maxQuantity)} ${unit}`} error={errors.quantity?.message} registration={register('quantity')} />
        <FormField label={`Price per ${unit} (₹)`} inputMode="decimal" error={errors.price?.message} registration={register('price')} />
      </div>
      <TextAreaField label="Message (optional)" rows={2} error={errors.note?.message} registration={register('note')} />
      {total != null && <p className="text-sm">Total: <strong>{formatINR(total)}</strong></p>}
      <Button type="submit" disabled={isSubmitting} className="self-start">{isSubmitting ? 'Sending...' : submitLabel}</Button>
    </form>
  )
}
