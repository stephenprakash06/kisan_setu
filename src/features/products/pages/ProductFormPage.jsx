import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthContext.js'
import FormField from '../../../components/ui/FormField.jsx'
import SelectField from '../../../components/ui/SelectField.jsx'
import TextAreaField from '../../../components/ui/TextAreaField.jsx'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import { publicUrl } from '../../media/api/mediaApi.js'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { GRADES, INDIAN_STATES, UNITS } from '../../../lib/options.js'
import { processProductImage, validateImageFile } from '../../../lib/imageProcessing.js'
import { productSchema, toProductRow } from '../../../lib/validators/products.js'
import { countOffers, createProduct, getProduct, removeProductImage, updateProduct, uploadProductImage } from '../api/productsApi.js'

const MAX_IMAGES = 3

function toFormValues(p) {
  return {
    cropName: p.crop_name,
    variety: p.variety ?? '',
    description: p.description ?? '',
    quantityAvailable: String(p.quantity_available),
    unit: p.unit,
    qualityGrade: p.quality_grade,
    expectedPrice: String(p.expected_price),
    state: p.state,
    district: p.district,
    village: p.village ?? '',
    harvestDate: p.harvest_date ?? '',
    availableFrom: p.available_from ?? '',
    availableUntil: p.available_until ?? '',
  }
}

const NEW_DEFAULTS = {
  cropName: '', variety: '', description: '', quantityAvailable: '', unit: 'kg', qualityGrade: 'ungraded', expectedPrice: '',
  state: 'Andhra Pradesh', district: '', village: '', harvestDate: '', availableFrom: '', availableUntil: '', publishNow: true,
}

export default function ProductFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const { profile } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [newFiles, setNewFiles] = useState([])
  const [fileError, setFileError] = useState('')
  const [serverError, setServerError] = useState('')
  const [confirmImage, setConfirmImage] = useState(null)

  const product = useQuery({ queryKey: ['product', id], queryFn: () => getProduct(id), enabled: isEdit })
  const offers = useQuery({ queryKey: ['product-offers', id], queryFn: () => countOffers(id), enabled: isEdit })
  const locked = isEdit && (offers.data ?? 0) > 0
  const existing = product.data?.product_images ?? []
  const slots = MAX_IMAGES - existing.length - newFiles.length

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(productSchema),
    values: isEdit ? (product.data ? toFormValues(product.data) : undefined) : NEW_DEFAULTS,
  })

  function onPick(event) {
    setFileError('')
    const picked = Array.from(event.target.files ?? [])
    event.target.value = ''
    for (const f of picked) {
      const problem = validateImageFile(f)
      if (problem) return setFileError(`${f.name}: ${problem}`)
    }
    if (picked.length > slots) return setFileError(`You can add ${Math.max(slots, 0)} more picture(s). The limit is ${MAX_IMAGES}.`)
    setNewFiles([...newFiles, ...picked])
  }

  const save = useMutation({
    mutationFn: async (values) => {
      const row = toProductRow(values)
      let productId = id
      if (isEdit) {
        if (locked) {
          delete row.crop_name
          delete row.unit
        }
        await updateProduct(id, row)
      } else {
        productId = await createProduct(profile.id, row, values.publishNow !== false)
      }
      const free = [0, 1, 2].filter((n) => !existing.some((e) => e.sort_order === n))
      const failed = []
      for (const [k, file] of newFiles.entries()) {
        try {
          await uploadProductImage(profile.id, productId, await processProductImage(file), free[k])
        } catch {
          failed.push(file.name)
        }
      }
      return { productId, failed }
    },
    onSuccess: ({ productId, failed }) => {
      queryClient.invalidateQueries({ queryKey: ['my-products'] })
      queryClient.invalidateQueries({ queryKey: ['product', id] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      if (failed.length) {
        navigate(`/farmer/products/${productId}/edit`, { state: {}, replace: true })
        setNewFiles([])
        setServerError(`The product was saved, but these pictures could not be uploaded: ${failed.join(', ')}. Add them again.`)
        return
      }
      navigate('/farmer/products', { state: { notice: isEdit ? 'Product updated.' : 'Product added.' } })
    },
    onError: (e) => setServerError(friendlyDbError(e)),
  })

  const removeImage = useMutation({
    mutationFn: (image) => removeProductImage(image),
    onSuccess: () => {
      setConfirmImage(null)
      queryClient.invalidateQueries({ queryKey: ['product', id] })
      queryClient.invalidateQueries({ queryKey: ['my-products'] })
    },
    onError: (e) => setServerError(friendlyDbError(e)),
  })

  const onSubmit = (values) => {
    setServerError('')
    save.mutate(values)
  }

  if (isEdit && (product.isPending || offers.isPending)) return <Spinner />
  if (isEdit && product.isError) return <Alert tone="error">{friendlyDbError(product.error)}</Alert>

  return (
    <section className="flex max-w-2xl flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{isEdit ? 'Edit product' : 'Add product'}</h1>
        <Link to="/farmer/products" className="text-sm text-primary underline">
          Back to my products
        </Link>
      </div>
      {serverError && <Alert tone="error">{serverError}</Alert>}
      {locked && <Alert tone="info">The crop name and unit cannot change because buyers have already made offers on this product.</Alert>}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        <FormField label="Crop name" readOnly={locked} error={errors.cropName?.message} registration={register('cropName')} />
        <FormField label="Variety (optional)" error={errors.variety?.message} registration={register('variety')} />
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Quantity available" inputMode="decimal" error={errors.quantityAvailable?.message} registration={register('quantityAvailable')} />
          {locked ? (
            <FormField label="Unit" readOnly registration={register('unit')} />
          ) : (
            <SelectField label="Unit" options={UNITS} placeholder="Unit" error={errors.unit?.message} registration={register('unit')} />
          )}
          <FormField label="Expected price per unit (₹)" inputMode="decimal" error={errors.expectedPrice?.message} registration={register('expectedPrice')} />
        </div>
        <SelectField label="Quality grade" options={GRADES} error={errors.qualityGrade?.message} registration={register('qualityGrade')} />
        <TextAreaField label="Description (optional)" error={errors.description?.message} registration={register('description')} />
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField label="State" options={INDIAN_STATES} error={errors.state?.message} registration={register('state')} />
          <FormField label="District" error={errors.district?.message} registration={register('district')} />
          <FormField label="Village (optional)" error={errors.village?.message} registration={register('village')} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Harvest date" type="date" error={errors.harvestDate?.message} registration={register('harvestDate')} />
          <FormField label="Available from" type="date" error={errors.availableFrom?.message} registration={register('availableFrom')} />
          <FormField label="Available until" type="date" error={errors.availableUntil?.message} registration={register('availableUntil')} />
        </div>

        <fieldset className="flex flex-col gap-3 rounded-xl border border-line p-4">
          <legend className="px-1 text-sm font-medium">Pictures (up to {MAX_IMAGES})</legend>
          {existing.length > 0 && (
            <ul className="flex flex-wrap gap-3">
              {[...existing].sort((a, b) => a.sort_order - b.sort_order).map((img) => (
                <li key={img.id} className="flex flex-col gap-1">
                  <img src={publicUrl('product-images', img.storage_path)} alt="" className="h-24 w-32 rounded-lg object-cover" />
                  {confirmImage === img.id ? (
                    <button type="button" className="min-h-11 text-sm text-danger underline" onClick={() => removeImage.mutate(img)}>
                      Confirm remove
                    </button>
                  ) : (
                    <button type="button" className="min-h-11 text-sm text-danger underline" onClick={() => setConfirmImage(img.id)}>
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {newFiles.length > 0 && (
            <ul className="text-sm">
              {newFiles.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-3">
                  <span>{f.name}</span>
                  <button type="button" className="min-h-11 text-danger underline" onClick={() => setNewFiles(newFiles.filter((_, n) => n !== i))}>
                    Remove {f.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {slots > 0 && (
            <div className="flex flex-col gap-1">
              <label htmlFor="pictures" className="text-sm">
                Add pictures
              </label>
              <input id="pictures" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={onPick} className="text-sm" />
              <span className="text-xs text-muted">JPEG, PNG or WebP. They are resized on your device before upload.</span>
            </div>
          )}
          {fileError && (
            <span role="alert" className="text-xs text-danger">
              {fileError}
            </span>
          )}
        </fieldset>

        {!isEdit && (
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" {...register('publishNow')} />
            Show this product to buyers now
          </label>
        )}
        <Button type="submit" disabled={save.isPending} className="self-start">
          {save.isPending ? 'Saving...' : isEdit ? 'Save changes' : 'Add product'}
        </Button>
      </form>
    </section>
  )
}
