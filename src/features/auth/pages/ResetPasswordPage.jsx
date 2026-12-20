import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router-dom'
import AuthCard from './AuthCard.jsx'
import FormField from '../../../components/ui/FormField.jsx'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import Spinner from '../../../components/feedback/Spinner.jsx'
import { resetSchema } from '../../../lib/validators/auth.js'
import { friendlyAuthError } from '../../../lib/authErrors.js'
import { useAuth } from '../AuthContext.js'
import * as authApi from '../api/authApi.js'

// Reached from the link in the reset email. The link signs the person in, then they choose a new password.
export default function ResetPasswordPage() {
  const { loading, session } = useAuth()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirmPassword: '' } })

  async function onSubmit({ password }) {
    setServerError('')
    try {
      await authApi.updatePassword(password)
      navigate('/dashboard', { replace: true })
    } catch (e) {
      setServerError(friendlyAuthError(e))
    }
  }

  if (loading) return <Spinner />
  if (!session) {
    return (
      <AuthCard title="Reset link not valid">
        <Alert tone="error">This link is invalid or has expired.</Alert>
        <Link to="/forgot-password" className="text-primary underline">
          Request a new link
        </Link>
      </AuthCard>
    )
  }
  return (
    <AuthCard title="Choose a new password">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        {serverError && <Alert tone="error">{serverError}</Alert>}
        <FormField label="New password" type="password" autoComplete="new-password" hint="At least 8 characters, with letters and digits." error={errors.password?.message} registration={register('password')} />
        <FormField label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirmPassword?.message} registration={register('confirmPassword')} />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving...' : 'Save password'}
        </Button>
      </form>
    </AuthCard>
  )
}
