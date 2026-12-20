import { describe, expect, it } from 'vitest'
import { historyLine } from './offerText.js'

const ctx = { myId: 'me', farmerName: 'Asha', buyerName: 'Ravi', farmerId: 'f', unit: 'kg' }

describe('historyLine', () => {
  it('describes each step from the viewer\'s point of view', () => {
    expect(historyLine({ actor_id: 'me', action: 'offer', quantity: 100, price_per_unit: 25 }, ctx)).toContain('You offered')
    expect(historyLine({ actor_id: 'f', action: 'counteroffer', quantity: 100, price_per_unit: 28 }, ctx)).toMatch(/Asha countered with .*28.* per kg for 100 kg/)
    expect(historyLine({ actor_id: 'b', action: 'accept', quantity: 100, price_per_unit: 28 }, ctx)).toContain('Ravi accepted')
    expect(historyLine({ actor_id: 'f', action: 'reject' }, ctx)).toBe('Asha declined the offer')
    expect(historyLine({ actor_id: 'b', action: 'withdraw' }, ctx)).toBe('Ravi withdrew the offer')
  })
  it('describes expiry', () => {
    expect(historyLine({ actor_id: null, action: 'expire' }, ctx)).toBe('The negotiation expired.')
  })
})
