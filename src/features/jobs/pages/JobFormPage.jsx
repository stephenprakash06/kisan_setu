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
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { INDIAN_STATES } from '../../../lib/options.js'
import { joinTags } from '../../../lib/tags.js'
import { JOB_TYPES, PAY_PERIODS, jobSchema, toJobRow } from '../../../lib/validators/jobs.js'
import { createJob, getMyCompany, getMyJob, updateJob } from '../api/jobsApi.js'

const NEW = {
  title: '', description: '', requirements: '', skillsRequired: '', jobType: 'seasonal', state: 'Andhra Pradesh', district: '', payAmount: '', payPeriod: '',
  contractTerms: '', availabilityRequired: '', openings: '1', startDate: '', applicationDeadline: '', publishNow: true,
}
const toValues = (j) => ({
  title: j.title, description: j.description, requirements: j.requirements ?? '', skillsRequired: joinTags(j.skills_required), jobType: j.job_type, state: j.state,
  district: j.district ?? '', payAmount: j.pay_amount == null ? '' : String(j.pay_amount), payPeriod: j.pay_period ?? '', contractTerms: j.contract_terms ?? '',
  availabilityRequired: j.availability_required ?? '', openings: String(j.openings), startDate: j.start_date ?? '', applicationDeadline: j.application_deadline ?? '',
})

export default function JobFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const { profile } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [serverError, setServerError] = useState('')
  const job = useQuery({ queryKey: ['my-job', id], queryFn: () => getMyJob(id), enabled: isEdit })
  const company = useQuery({ queryKey: ['my-company', profile.id], queryFn: () => getMyCompany(profile.id), enabled: !isEdit })
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(jobSchema),
    values: isEdit ? (job.data ? toValues(job.data) : undefined) : NEW,
  })

  const save = useMutation({
    mutationFn: async (values) => {
      const row = toJobRow(values)
      if (isEdit) await updateJob(id, row)
      else await createJob(company.data.id, row, values.publishNow !== false)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-jobs'] })
      queryClient.invalidateQueries({ queryKey: ['my-job', id] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      navigate('/company/jobs', { state: { notice: isEdit ? 'Job updated.' : 'Job saved.' } })
    },
    onError: (e) => setServerError(friendlyDbError(e)),
  })

  if (isEdit && job.isPending) return <Spinner />
  if (isEdit && job.isError) return <Alert tone="error">{friendlyDbError(job.error)}</Alert>

  return (
    <section className="flex max-w-2xl flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{isEdit ? 'Edit job' : 'Add job'}</h1>
        <Link to="/company/jobs" className="text-sm text-primary underline">Back to my jobs</Link>
      </div>
      {serverError && <Alert tone="error">{serverError}</Alert>}
      <form onSubmit={handleSubmit((v) => { setServerError(''); save.mutate(v) })} noValidate className="flex flex-col gap-4">
        <FormField label="Job title" error={errors.title?.message} registration={register('title')} />
        <TextAreaField label="Description" rows={5} error={errors.description?.message} registration={register('description')} />
        <TextAreaField label="Requirements (optional)" rows={3} error={errors.requirements?.message} registration={register('requirements')} />
        <FormField label="Skills wanted" hint="Separate with commas, for example Harvesting, Drip irrigation" error={errors.skillsRequired?.message} registration={register('skillsRequired')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Job type" options={JOB_TYPES} error={errors.jobType?.message} registration={register('jobType')} />
          <FormField label="Number of openings" inputMode="numeric" error={errors.openings?.message} registration={register('openings')} />
          <SelectField label="State" options={INDIAN_STATES} error={errors.state?.message} registration={register('state')} />
          <FormField label="District (optional)" error={errors.district?.message} registration={register('district')} />
          <FormField label="Pay amount in ₹ (optional)" inputMode="decimal" error={errors.payAmount?.message} registration={register('payAmount')} />
          <SelectField label="Pay is" options={PAY_PERIODS} placeholder="Not stated" error={errors.payPeriod?.message} registration={register('payPeriod')} />
          <FormField label="Start date (optional)" type="date" error={errors.startDate?.message} registration={register('startDate')} />
          <FormField label="Apply by (optional)" type="date" error={errors.applicationDeadline?.message} registration={register('applicationDeadline')} />
        </div>
        <TextAreaField label="Contract terms (optional)" rows={3} error={errors.contractTerms?.message} registration={register('contractTerms')} />
        <FormField label="Availability needed (optional)" hint="For example Available from March to June" error={errors.availabilityRequired?.message} registration={register('availabilityRequired')} />
        {!isEdit && (
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" {...register('publishNow')} /> Publish now so farmers can see it (needs a verified company)
          </label>
        )}
        <Button type="submit" disabled={save.isPending || (!isEdit && !company.data)} className="self-start">{save.isPending ? 'Saving...' : isEdit ? 'Save changes' : 'Save job'}</Button>
      </form>
    </section>
  )
}
