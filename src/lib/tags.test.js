import { describe, expect, it } from 'vitest'
import { joinTags, parseTags } from './tags.js'

describe('tags', () => {
  it('splits, trims and removes duplicates ignoring case', () => {
    expect(parseTags('Tomato, Chilli ,tomato,,\nMaize')).toEqual(['Tomato', 'Chilli', 'Maize'])
  })
  it('limits count and length', () => {
    expect(parseTags(Array.from({ length: 40 }, (_, i) => `c${i}`).join(','))).toHaveLength(30)
    expect(parseTags('x'.repeat(100))[0]).toHaveLength(40)
  })
  it('handles empty input and joins back', () => {
    expect(parseTags('')).toEqual([])
    expect(parseTags(null)).toEqual([])
    expect(joinTags(['a', 'b'])).toBe('a, b')
    expect(joinTags(null)).toBe('')
  })
})
