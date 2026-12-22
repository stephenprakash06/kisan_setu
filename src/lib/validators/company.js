import { z } from 'zod'
import { INDIAN_STATES } from '../options.js'

export const companySchema = z.object({
  name: z.string().trim().min(2, 'Enter the company name').max(120, 'At most 120 characters'),
  description: z.string().trim().max(3000, 'At most 3000 characters'),
  state: z.string().refine((v) => v === '' || INDIAN_STATES.some((s) => s.value === v), 'Choose a state from the list'),
  district: z.string().trim().max(60, 'At most 60 characters'),
  address: z.string().trim().max(300, 'At most 300 characters'),
  website: z.string().trim().max(200, 'At most 200 characters').regex(/^(https:\/\/\S+)?$/i, 'The website must start with https://'),
  contactEmail: z.string().trim().max(200, 'At most 200 characters').regex(/^([^@\s]+@[^@\s]+\.[^@\s]+)?$/, 'Enter a valid email address'),
  contactPhone: z.string().trim().regex(/^([6-9][0-9]{9})?$/, 'Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9'),
})

const nul = (s) => (s && s.trim() ? s.trim() : null)

export const toCompanyRow = (v) => ({
  name: v.name, description: nul(v.description), state: nul(v.state), district: nul(v.district), address: nul(v.address),
  website: nul(v.website), contact_email: nul(v.contactEmail), contact_phone: nul(v.contactPhone),
})
