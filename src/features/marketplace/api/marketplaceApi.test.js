import { describe, expect, it } from 'vitest'
import { escapeLike } from './marketplaceApi.js'

describe('escapeLike', () => {
  it('stops visitors from using search wildcards', () => {
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\')
    expect(escapeLike('tomato')).toBe('tomato')
  })
})
