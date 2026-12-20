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
import { AVAILABILITY, INDIAN_STATES } from '../../../lib/options.js'
import { joinTags } from '../../../lib/tags.js'
import { farmerProfileSchema, toFarmerProfilePayload } from '../../../lib/validators/farmerProfile.js'
import { getFarmerProfile, saveFarmerProfile } from '../api/profileApi.js'

function toFormValues({ profile, farmer, phone }) {
  return {
    fullName: profile.full_name,
    phone,
    state: profile.state ?? '',
    district: profile.district ?? '',
    village: profile.village ?? '',
    experienceYears: farmer.experience_years == null ? '' : String(farmer.experience_years),
    crops: joinTags(farmer.crops),
    skills: joinTags(farmer.skills),
    resources: joinTags(farmer.resources),
    bio: farmer.bio ?? '',
    availability: farmer.availability,
    availabilityNote: farmer.availability_note ?? '',
  }
}

export default function FarmerProfilePage() {
  const { profile: me } = useAuth()
  const queryClient = useQueryClient()
  const [message, setMessage] = useState('')
  const [serverError, setServerError] = useState('')

  const query = useQuery({ queryKey: ['farmer-profile', me.id], queryFn: () => getFarmerProfile(me.id) })
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(farmerProfileSchema), values: query.data ? toFormValues(query.data) : undefined })

  const save = useMutation({
    mutationFn: (values) => saveFarmerProfile(me.id, toFarmerProfilePayload(values)),
    onSuccess: () => {
      setMessage('Profile saved.')
      queryClient.invalidateQueries({ queryKey: ['farmer-profile'] })
      queryClient.invalidateQueries({ queryKey: ['my-profile'] })
    },
    onError: (e) => setServerError(friendlyDbError(e)),
  })

  const onSubmit = (values) => {
    setMessage('')
    setServerError('')
    save.mutate(values)
  }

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
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
            <p className="text-sm text-muted">
              Your name, district, state, crops, skills, experience and availability appear on your public farmer card. Your village is shown only to
              logged-in users. Your phone number is private.
            </p>
            {message && <Alert tone="success">{message}</Alert>}
            {serverError && <Alert tone="error">{serverError}</Alert>}

            <fieldset className="flex flex-col gap-4">
              <legend className="mb-1 text-lg font-semibold">About you</legend>
              <FormField label="Full name" autoComplete="name" error={errors.fullName?.message} registration={register('fullName')} />
              <FormField label="Mobile number" type="tel" autoComplete="tel-national" hint="10 digits. Only you can see it." error={errors.phone?.message} registration={register('phone')} />
              <SelectField label="State" options={INDIAN_STATES} error={errors.state?.message} registration={register('state')} />
              <FormField label="District" error={errors.district?.message} registration={register('district')} />
              <FormField label="Village" error={errors.village?.message} registration={register('village')} />
            </fieldset>

            <fieldset className="flex flex-col gap-4">
              <legend className="mb-1 text-lg font-semibold">Farming</legend>
              <FormField label="Years of experience" inputMode="numeric" error={errors.experienceYears?.message} registration={register('experienceYears')} />
              <FormField label="Crops you grow" hint="Separate with commas, for example Tomato, Maize" error={errors.crops?.message} registration={register('crops')} />
              <FormField label="Skills" hint="For example Drip irrigation, Organic methods" error={errors.skills?.message} registration={register('skills')} />
              <FormField label="Resources you have" hint="For example Tractor, Borewell" error={errors.resources?.message} registration={register('resources')} />
              <TextAreaField label="About your farming" error={errors.bio?.message} registration={register('bio')} />
              <SelectField label="Availability for work" options={AVAILABILITY} error={errors.availability?.message} registration={register('availability')} />
              <FormField label="Availability note" hint="For example Free from March to June" error={errors.availabilityNote?.message} registration={register('availabilityNote')} />
            </fieldset>

            <Button type="submit" disabled={save.isPending} className="self-start">
              {save.isPending ? 'Saving...' : 'Save profile'}
            </Button>
          </form>
        </>
      )}
    </section>
  )
}
