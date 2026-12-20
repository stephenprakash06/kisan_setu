import { z } from 'zod'
import { GRADES, INDIAN_STATES, UNITS } from '../options.js'

export const num = (min, max, { exclusiveMin = false, message } = {}) =>
  z
    .string()
    .trim()
    .min(1, message ?? 'Enter a value')
    .transform(Number)
    .pipe(
      z
        .number({ message: 'Enter a number' })
        .refine((v) => (exclusiveMin ? v > min : v >= min), exclusiveMin ? 'Must be more than 0' : `Must be at least ${min}`)
        .refine((v) => v <= max, `Must be at most ${max}`)
        .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Use at most 2 decimal places'),
    )

const optionalText = (max) => z.string().trim().max(max, `At most ${max} characters`).optional()

export const productSchema = z
  .object({
    cropName: z.string().trim().min(2, 'Enter the crop name').max(80, 'At most 80 characters'),
    variety: optionalText(80),
    description: optionalText(2000),
    quantityAvailable: num(0, 10_000_000, { message: 'Enter the quantity' }),
    unit: z.enum(UNITS.map((u) => u.value), { message: 'Choose a unit' }),
    qualityGrade: z.enum(GRADES.map((g) => g.value), { message: 'Choose a grade' }),
    expectedPrice: num(0, 10_000_000, { exclusiveMin: true, message: 'Enter the price' }),
    state: z.enum(INDIAN_STATES.map((s) => s.value), { message: 'Choose a state' }),
    district: z.string().trim().min(2, 'Enter the district').max(60, 'At most 60 characters'),
    village: optionalText(80),
    harvestDate: z.string().optional(),
    availableFrom: z.string().optional(),
    availableUntil: z.string().optional(),
    publishNow: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.availableFrom && v.availableUntil && v.availableUntil < v.availableFrom) {
      ctx.addIssue({ code: 'custom', path: ['availableUntil'], message: 'Must be on or after the start date' })
    }
  })

const blankToNull = (s) => (s && s.trim() ? s.trim() : null)

// Form values (after validation) -> database columns.
export function toProductRow(v) {
  return {
    crop_name: v.cropName,
    variety: blankToNull(v.variety),
    description: blankToNull(v.description),
    quantity_available: v.quantityAvailable,
    unit: v.unit,
    quality_grade: v.qualityGrade,
    expected_price: v.expectedPrice,
    state: v.state,
    district: v.district,
    village: blankToNull(v.village),
    harvest_date: blankToNull(v.harvestDate),
    available_from: blankToNull(v.availableFrom),
    available_until: blankToNull(v.availableUntil),
  }
}
