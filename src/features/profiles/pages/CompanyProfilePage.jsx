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
import { companySchema, toCompanyRow } from '../../../lib/validators/company.js'
import { getCompany, saveCompany } from '../api/profileApi.js'

const toValues = (c) => ({
  name: c.name, description: c.description ?? '', state: c.state ?? '', district: c.district ?? '', address: c.address ?? '',
  website: c.website ?? '', contactEmail: c.contact_email ?? '', contactPhone: c.contact_phone ?? '',
})

export default function CompanyProfilePage() {
  const { profile: me } = useAuth()
  const queryClient = useQueryClient()
  const [message, setMessage] = useState('')
  const [serverError, setServerError] = useState('')
  const query = useQuery({ queryKey: ['company-profile', me.id], queryFn: () => getCompany(me.id) })
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(companySchema), values: query.data ? toValues(query.data.company) : undefined })
  const save = useMutation({
    mutationFn: (values) => saveCompany(me.id, toCompanyRow(values)),
    onSuccess: () => {
      setMessage('Company profile saved.')
      queryClient.invalidateQueries({ queryKey: ['company-profile'] })
    },
    onError: (e) => setServerError(friendlyDbError(e)),
  })

  return (
    <section className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Company profile</h1>
      {query.isPending && <Spinner />}
      {query.isError && <Alert tone="error">{friendlyDbError(query.error)}</Alert>}
      {query.isSuccess && (
        <>
          <div className="rounded-xl border border-line p-4">
            <p className="mb-2 text-sm text-muted">Your picture is shown as the company logo.</p>
            <AvatarUpload profile={{ ...me, avatar_path: query.data.profile.avatar_path, updated_at: query.data.profile.updated_at }} />
          </div>
          <form onSubmit={handleSubmit((v) => { setMessage(''); setServerError(''); save.mutate(v) })} noValidate className="flex flex-col gap-4">
            <p className="text-sm text-muted">Farmers who are logged in can see this information. The contact details below are meant for farmers, so share only what you want them to see.</p>
            {message && <Alert tone="success">{message}</Alert>}
            {serverError && <Alert tone="error">{serverError}</Alert>}
            <FormField label="Company name" autoComplete="organization" error={errors.name?.message} registration={register('name')} />
            <TextAreaField label="About the company" rows={4} error={errors.description?.message} registration={register('description')} />
            <SelectField label="State" options={INDIAN_STATES} error={errors.state?.message} registration={register('state')} />
            <FormField label="District" error={errors.district?.message} registration={register('district')} />
            <FormField label="Address" error={errors.address?.message} registration={register('address')} />
            <FormField label="Website" type="url" hint="Must start with https://" error={errors.website?.message} registration={register('website')} />
            <FormField label="Contact email" type="email" error={errors.contactEmail?.message} registration={register('contactEmail')} />
            <FormField label="Contact mobile number" type="tel" hint="10 digits" error={errors.contactPhone?.message} registration={register('contactPhone')} />
            <Button type="submit" disabled={save.isPending} className="self-start">{save.isPending ? 'Saving...' : 'Save company profile'}</Button>
          </form>
        </>
      )}
    </section>
  )
}
