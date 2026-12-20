import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import AuthCard from './AuthCard.jsx'
import FormField from '../../../components/ui/FormField.jsx'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import { forgotSchema } from '../../../lib/validators/auth.js'
import { friendlyAuthError } from '../../../lib/authErrors.js'
import * as authApi from '../api/authApi.js'

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false)
  const [serverError, setServerError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } })

  async function onSubmit({ email }) {
    setServerError('')
    try {
      await authApi.requestPasswordReset(email)
      setSent(true)
    } catch (e) {
      // On the live site only rate-limit problems are shown, and whether an address exists is never revealed.
      // While developing (npm run dev) every error is shown so problems are not hidden.
      const rateLimited = e?.code === 'over_request_rate_limit' || e?.code === 'over_email_send_rate_limit'
      if (rateLimited || import.meta.env.DEV) setServerError(friendlyAuthError(e))
      else setSent(true)
    }
  }

  return (
    <AuthCard title="Reset your password">
      {sent ? (
        <Alert tone="success">If that address has an account, a reset link is on its way. Check your inbox and spam folder.</Alert>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
          {serverError && <Alert tone="error">{serverError}</Alert>}
          <FormField label="Email" type="email" autoComplete="email" error={errors.email?.message} registration={register('email')} />
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Sending...' : 'Send reset link'}
          </Button>
        </form>
      )}
      <Link to="/login" className="text-sm text-primary underline">
        Back to log in
      </Link>
    </AuthCard>
  )
}
