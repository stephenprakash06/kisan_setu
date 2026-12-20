import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthContext.js'
import FormField from '../../../components/ui/FormField.jsx'
import SelectField from '../../../components/ui/SelectField.jsx'
import TextAreaField from '../../../components/ui/TextAreaField.jsx'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import AvatarUpload from '../components/AvatarUpload.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { INDIAN_STATES } from '../../../lib/options.js'
import { joinTags } from '../../../lib/tags.js'
import { BUYER_TYPES, buyerProfileSchema, toBuyerProfilePayload } from '../../../lib/validators/buyerProfile.js'
import { getBuyerProfile, saveBuyerProfile } from '../api/profileApi.js'

const toValues = ({ profile, buyer, phone }) => ({
  fullName: profile.full_name, phone, state: profile.state ?? '', district: profile.district ?? '',
  buyerType: buyer.buyer_type, businessName: buyer.business_name ?? '', about: buyer.about ?? '', interestedCrops: joinTags(buyer.interested_crops),
})

export default function BuyerProfilePage() {
  const { profile: me } = useAuth()
  const queryClient = useQueryClient()
  const [message, setMessage] = useState('')
  const [serverError, setServerError] = useState('')
  const query = useQuery({ queryKey: ['buyer-profile', me.id], queryFn: () => getBuyerProfile(me.id) })
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(buyerProfileSchema), values: query.data ? toValues(query.data) : undefined })
  const save = useMutation({
    mutationFn: (values) => saveBuyerProfile(me.id, toBuyerProfilePayload(values)),
    onSuccess: () => {
      setMessage('Profile saved.')
      queryClient.invalidateQueries({ queryKey: ['buyer-profile'] })
      queryClient.invalidateQueries({ queryKey: ['my-profile'] })
    },
    onError: (e) => setServerError(friendlyDbError(e)),
  })

  return (
    <section className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Your profile</h1>
      {query.isPending && <Spinner />}
      {query.isError && <Alert tone="error">{friendlyDbError(query.error)}</Alert>}
      {query.isSuccess && (
        <>
          <div className="rounded-xl border border-line p-4">
            <AvatarUpload profile={{ ...me, avatar_path: query.data.profile.avatar_path, updated_at: query.data.profile.updated_at }} />
          </div>
          <form onSubmit={handleSubmit((v) => { setMessage(''); setServerError(''); save.mutate(v) })} noValidate className="flex flex-col gap-4">
            <p className="text-sm text-muted">Farmers you negotiate with can see your name and business details. Your phone number is private.</p>
            {message && <Alert tone="success">{message}</Alert>}
            {serverError && <Alert tone="error">{serverError}</Alert>}
            <FormField label="Full name" autoComplete="name" error={errors.fullName?.message} registration={register('fullName')} />
            <FormField label="Mobile number" type="tel" hint="10 digits. Only you can see it." error={errors.phone?.message} registration={register('phone')} />
            <SelectField label="State" options={INDIAN_STATES} error={errors.state?.message} registration={register('state')} />
            <FormField label="District" error={errors.district?.message} registration={register('district')} />
            <SelectField label="Buyer type" options={BUYER_TYPES} error={errors.buyerType?.message} registration={register('buyerType')} />
            <FormField label="Business name (optional)" error={errors.businessName?.message} registration={register('businessName')} />
            <FormField label="Crops you want to buy" hint="Separate with commas" error={errors.interestedCrops?.message} registration={register('interestedCrops')} />
            <TextAreaField label="About your business" error={errors.about?.message} registration={register('about')} />
            <Button type="submit" disabled={save.isPending} className="self-start">{save.isPending ? 'Saving...' : 'Save profile'}</Button>
          </form>
        </>
      )}
    </section>
  )
}
