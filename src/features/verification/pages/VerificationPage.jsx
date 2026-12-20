import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthContext.js'
import FormField from '../../../components/ui/FormField.jsx'
import SelectField from '../../../components/ui/SelectField.jsx'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import StatusBadge from '../../../components/ui/StatusBadge.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import {
  ALLOWED_FILE_TYPES,
  COMPANY_DOCS,
  FARMER_DOCS,
  companyRequestSchema,
  farmerRequestSchema,
  registrationTypeFor,
  validateProofFile,
} from '../../../lib/validators/verification.js'
import * as api from '../api/verificationApi.js'

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000

// Shared by farmers and companies.
export default function VerificationPage() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const isCompany = profile.role === 'company'
  const docs = isCompany ? COMPANY_DOCS : FARMER_DOCS
  const [message, setMessage] = useState('')
  const [serverError, setServerError] = useState('')
  const [now] = useState(() => Date.now())

  const requests = useQuery({ queryKey: ['my-verification-requests'], queryFn: api.listMyRequests })
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(isCompany ? companyRequestSchema : farmerRequestSchema), defaultValues: { documentType: '', registrationNumber: '' } })

  const submit = useMutation({
    mutationFn: async (values) => {
      const file = values.file
      const documentPath = await api.uploadProof(profile.id, file)
      return api.submitRequest({
        documentType: values.documentType,
        documentPath,
        registrationType: isCompany ? registrationTypeFor(values.documentType) : null,
        registrationNumber: isCompany ? values.registrationNumber : null,
      })
    },
    onSuccess: () => {
      reset()
      setMessage('Your request was sent. An administrator will review it.')
      queryClient.invalidateQueries({ queryKey: ['my-profile'] })
      queryClient.invalidateQueries({ queryKey: ['my-verification-requests'] })
    },
    onError: (e) => setServerError(friendlyDbError(e)),
  })

  function onSubmit(values, event) {
    setServerError('')
    setMessage('')
    const fileInput = event.target.elements.proof
    const file = fileInput?.files?.[0]
    const problem = validateProofFile(file)
    if (problem) {
      setError('file', { message: problem })
      return
    }
    submit.mutate({ ...values, file })
  }

  const status = profile.verification
  const all = requests.data ?? []
  const lastRejected = all.find((r) => r.status === 'rejected')
  const recent = all.filter((r) => now - new Date(r.created_at).getTime() < THIRTY_DAYS).length
  const canSubmit = status === 'unverified' || status === 'rejected'

  return (
    <section className="flex max-w-xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">Verification</h1>
        <StatusBadge status={status} />
      </div>
      <p className="text-sm text-muted">
        {isCompany ? 'Companies must be verified before publishing jobs.' : 'Farmers must be verified before listing products.'} Your document is seen
        only by administrators and is deleted after review.
      </p>

      {message && <Alert tone="success">{message}</Alert>}
      {status === 'verified' && <Alert tone="success">You are verified. Thank you.</Alert>}
      {status === 'pending' && <Alert tone="info">Your request is under review. You will be notified when it is decided.</Alert>}
      {status === 'rejected' && (
        <Alert tone="error">Your last request was rejected{lastRejected?.reject_reason ? `: ${lastRejected.reject_reason}` : '.'} You can fix the problem and send a new request.</Alert>
      )}

      {canSubmit && requests.isPending && <Spinner />}
      {canSubmit && requests.isError && <Alert tone="error">We could not load your earlier requests. Please refresh the page.</Alert>}
      {canSubmit && requests.isSuccess && recent >= 3 && (
        <Alert tone="info">You have sent 3 requests in the last 30 days. Please try again later.</Alert>
      )}

      {canSubmit && requests.isSuccess && recent < 3 && (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
          {serverError && <Alert tone="error">{serverError}</Alert>}
          <SelectField label="Document type" options={docs} error={errors.documentType?.message} registration={register('documentType')} />
          {isCompany && (
            <FormField
              label="Registration number"
              autoComplete="off"
              hint="Enter it exactly as printed on the certificate."
              error={errors.registrationNumber?.message}
              registration={register('registrationNumber')}
            />
          )}
          <div className="flex flex-col gap-1">
            <label htmlFor="proof" className="text-sm font-medium">
              Document file
            </label>
            <input id="proof" name="proof" type="file" accept={ALLOWED_FILE_TYPES.join(',')} aria-invalid={errors.file ? 'true' : 'false'} className="text-sm" />
            <span className="text-xs text-muted">PDF, JPEG or PNG, up to 5 MB.</span>
            {errors.file && (
              <span role="alert" className="text-xs text-danger">
                {errors.file.message}
              </span>
            )}
          </div>
          <Button type="submit" disabled={submit.isPending}>
            {submit.isPending ? 'Sending...' : 'Send for review'}
          </Button>
        </form>
      )}
    </section>
  )
}
