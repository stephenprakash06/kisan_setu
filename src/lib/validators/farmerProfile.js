import { z } from 'zod'
import { AVAILABILITY, INDIAN_STATES } from '../options.js'
import { parseTags } from '../tags.js'

export const farmerProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(100, 'At most 100 characters'),
  phone: z
    .string()
    .trim()
    .regex(/^([6-9][0-9]{9})?$/, 'Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9'),
  state: z.string().refine((v) => v === '' || INDIAN_STATES.some((s) => s.value === v), 'Choose a state from the list'),
  district: z.string().trim().max(60, 'At most 60 characters'),
  village: z.string().trim().max(80, 'At most 80 characters'),
  experienceYears: z
    .string()
    .trim()
    .refine((v) => v === '' || (/^[0-9]{1,2}$/.test(v) && Number(v) <= 70), 'Enter a whole number from 0 to 70'),
  crops: z.string().max(1000, 'Too long'),
  skills: z.string().max(1000, 'Too long'),
  resources: z.string().max(1000, 'Too long'),
  bio: z.string().trim().max(1000, 'At most 1000 characters'),
  availability: z.enum(AVAILABILITY.map((a) => a.value), { message: 'Choose your availability' }),
  availabilityNote: z.string().trim().max(300, 'At most 300 characters'),
})

// Validated form values -> what the database functions receive.
export function toFarmerProfilePayload(v) {
  const nul = (s) => (s && s.trim() ? s.trim() : null)
  return {
    profile: { full_name: v.fullName, state: nul(v.state), district: nul(v.district), village: nul(v.village) },
    farmer: {
      experience_years: v.experienceYears === '' ? null : Number(v.experienceYears),
      bio: nul(v.bio),
      crops: parseTags(v.crops),
      skills: parseTags(v.skills),
      resources: parseTags(v.resources),
      availability: v.availability,
      availability_note: nul(v.availabilityNote),
    },
    phone: nul(v.phone),
  }
}
