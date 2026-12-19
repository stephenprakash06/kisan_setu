import { z } from 'zod'
import { SIGNUP_ROLES } from '../constants.js'

const email = z.string().trim().toLowerCase().min(1, 'Enter your email address').email('Enter a valid email address').max(200)

export const passwordRule = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use at most 72 characters')
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/[0-9]/, 'Include at least one digit')

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password'),
})

export const signupSchema = z
  .object({
    role: z.enum(SIGNUP_ROLES, { message: 'Choose how you will use KisanSetu' }),
    fullName: z.string().trim().min(2, 'Enter your full name').max(100),
    companyName: z.string().trim().max(120).optional(),
    email,
    password: passwordRule,
    confirmPassword: z.string(),
    consent: z.literal(true, { message: 'You must accept this to create an account' }),
  })
  .superRefine((v, ctx) => {
    if (v.password !== v.confirmPassword) {
      ctx.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Passwords do not match' })
    }
    if (v.role === 'company' && (v.companyName ?? '').length < 2) {
      ctx.addIssue({ code: 'custom', path: ['companyName'], message: 'Enter your company name' })
    }
  })

export const forgotSchema = z.object({ email })

export const resetSchema = z
  .object({ password: passwordRule, confirmPassword: z.string() })
  .superRefine((v, ctx) => {
    if (v.password !== v.confirmPassword) {
      ctx.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Passwords do not match' })
    }
  })
