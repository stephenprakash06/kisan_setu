import { z } from 'zod'
import { INDIAN_STATES } from '../options.js'
import { parseTags } from '../tags.js'

export const BUYER_TYPES = [
  { value: 'individual', label: 'Individual' }, { value: 'retailer', label: 'Retailer' }, { value: 'wholesaler', label: 'Wholesaler' },
  { value: 'processor', label: 'Processor' }, { value: 'exporter', label: 'Exporter' },
]

export const buyerProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(100, 'At most 100 characters'),
  phone: z.string().trim().regex(/^([6-9][0-9]{9})?$/, 'Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9'),
  state: z.string().refine((v) => v === '' || INDIAN_STATES.some((s) => s.value === v), 'Choose a state from the list'),
  district: z.string().trim().max(60, 'At most 60 characters'),
  buyerType: z.enum(BUYER_TYPES.map((b) => b.value), { message: 'Choose a buyer type' }),
  businessName: z.string().trim().max(120, 'At most 120 characters'),
  about: z.string().trim().max(1000, 'At most 1000 characters'),
  interestedCrops: z.string().max(1000, 'Too long'),
})

export function toBuyerProfilePayload(v) {
  const nul = (s) => (s && s.trim() ? s.trim() : null)
  return {
    profile: { full_name: v.fullName, state: nul(v.state), district: nul(v.district) },
    buyer: { buyer_type: v.buyerType, business_name: nul(v.businessName), about: nul(v.about), interested_crops: parseTags(v.interestedCrops) },
    phone: nul(v.phone),
  }
}
