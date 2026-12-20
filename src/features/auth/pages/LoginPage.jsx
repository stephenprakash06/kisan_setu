import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthCard from './AuthCard.jsx'
import FormField from '../../../components/ui/FormField.jsx'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import { loginSchema } from '../../../lib/validators/auth.js'
import { friendlyAuthError } from '../../../lib/authErrors.js'
import { safeRedirect } from '../../../lib/safeRedirect.js'
import * as authApi from '../api/authApi.js'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [serverError, setServerError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })

  async function onSubmit(values) {
    setServerError('')
    try {
      await authApi.signIn(values)
      navigate(safeRedirect(location.state?.from), { replace: true })
    } catch (e) {
      setServerError(friendlyAuthError(e))
    }
  }

  return (
    <AuthCard title="Log in">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        {serverError && <Alert tone="error">{serverError}</Alert>}
        <FormField label="Email" type="email" autoComplete="email" error={errors.email?.message} registration={register('email')} />
        <FormField label="Password" type="password" autoComplete="current-password" error={errors.password?.message} registration={register('password')} />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Logging in...' : 'Log in'}
        </Button>
      </form>
      <div className="flex justify-between text-sm">
        <Link to="/forgot-password" className="text-primary underline">
          Forgot password?
        </Link>
        <Link to="/signup" className="text-primary underline">
          Create an account
        </Link>
      </div>
    </AuthCard>
  )
}
