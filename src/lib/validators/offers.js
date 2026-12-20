import { z } from 'zod'
import { num } from './products.js'

// maxQuantity is the stock available right now.
export const makeOfferSchema = (maxQuantity) =>
  z.object({
    quantity: num(0, 10_000_000, { exclusiveMin: true, message: 'Enter the quantity' }).refine(
      (v) => v <= maxQuantity,
      `Only ${maxQuantity} available`,
    ),
    price: num(0, 10_000_000, { exclusiveMin: true, message: 'Enter your price' }),
    note: z.string().trim().max(500, 'At most 500 characters').optional(),
  })

export const reasonSchema = z.string().trim().min(3, 'Give a reason (at least 3 characters)').max(500)
