import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router-dom'
import AuthCard from './AuthCard.jsx'
import FormField from '../../../components/ui/FormField.jsx'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import { signupSchema } from '../../../lib/validators/auth.js'
import { SIGNUP_ROLES } from '../../../lib/constants.js'
import { friendlyAuthError } from '../../../lib/authErrors.js'
import * as authApi from '../api/authApi.js'

const ROLE_TEXT = {
  farmer: ['Farmer', 'Sell produce and find work'],
  buyer: ['Buyer', 'Buy produce from farmers'],
  company: ['Company', 'Find and hire farmers'],
}

export default function SignupPage() {
  const navigate = useNavigate()
  const [serverError, setServerError] = useState('')
  const [done, setDone] = useState(false)
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(signupSchema), defaultValues: { fullName: '', companyName: '', email: '', password: '', confirmPassword: '', consent: false } })
  const role = useWatch({ control, name: 'role' })

  async function onSubmit(values) {
    setServerError('')
    try {
      const { signedIn } = await authApi.signUp(values)
      if (signedIn) navigate('/dashboard', { replace: true })
      else setDone(true)
    } catch (e) {
      setServerError(friendlyAuthError(e))
    }
  }

  if (done) {
    return (
      <AuthCard title="Check your email">
        <Alert tone="success">
          If this address can be registered, we have sent a confirmation link. Open it, then log in. If nothing arrives, check your spam folder.
        </Alert>
        <Link to="/login" className="text-primary underline">
          Go to log in
        </Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Create your account">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        {serverError && <Alert tone="error">{serverError}</Alert>}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">I am a</legend>
          {SIGNUP_ROLES.map((r) => (
            <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line px-3">
              <input type="radio" value={r} {...register('role')} />
              <span>
                <span className="font-medium">{ROLE_TEXT[r][0]}</span>
                <span className="block text-xs text-muted">{ROLE_TEXT[r][1]}</span>
              </span>
            </label>
          ))}
          {errors.role && (
            <span role="alert" className="text-xs text-danger">
              {errors.role.message}
            </span>
          )}
        </fieldset>

        <FormField label="Full name" autoComplete="name" error={errors.fullName?.message} registration={register('fullName')} />
        {role === 'company' && (
          <FormField label="Company name" autoComplete="organization" error={errors.companyName?.message} registration={register('companyName')} />
        )}
        <FormField label="Email" type="email" autoComplete="email" error={errors.email?.message} registration={register('email')} />
        <FormField label="Password" type="password" autoComplete="new-password" hint="At least 8 characters, with letters and digits." error={errors.password?.message} registration={register('password')} />
        <FormField label="Confirm password" type="password" autoComplete="new-password" error={errors.confirmPassword?.message} registration={register('confirmPassword')} />

        <div className="flex flex-col gap-1">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1" {...register('consent')} />
            <span>
              I understand that farmer profiles are public and profile pictures can be opened by anyone who has the picture address, that
              administrators can access messages for moderation, and that my verification documents are seen only by administrators and are
              deleted after review.
            </span>
          </label>
          {errors.consent && (
            <span role="alert" className="text-xs text-danger">
              {errors.consent.message}
            </span>
          )}
        </div>

        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account...' : 'Create account'}
        </Button>
      </form>
      <p className="text-sm">
        Already registered?{' '}
        <Link to="/login" className="text-primary underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  )
}
