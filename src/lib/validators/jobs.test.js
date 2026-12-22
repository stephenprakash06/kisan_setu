import { describe, expect, it } from 'vitest'
import { jobSchema, payText, toJobRow } from './jobs.js'

const valid = {
  title: 'Seasonal harvest supervisor', description: 'Supervise a harvest team for the season.', requirements: '', skillsRequired: 'Harvesting, Drip irrigation',
  jobType: 'seasonal', state: 'Andhra Pradesh', district: '', payAmount: '600', payPeriod: 'day', contractTerms: '', availabilityRequired: '',
  openings: '2', startDate: '', applicationDeadline: '',
}
const fields = (o) => {
  const r = jobSchema.safeParse(o)
  return r.success ? [] : r.error.issues.map((i) => i.path[0])
}

describe('jobSchema', () => {
  it('accepts a normal job', () => expect(fields(valid)).toEqual([]))
  it('needs a real title and description', () => {
    expect(fields({ ...valid, title: 'abc', description: 'short' })).toEqual(expect.arrayContaining(['title', 'description']))
  })
  it('pay amount and period go together', () => {
    expect(fields({ ...valid, payAmount: '', payPeriod: '' })).toEqual([])
    expect(fields({ ...valid, payPeriod: '' })).toContain('payPeriod')
    expect(fields({ ...valid, payAmount: '' })).toContain('payAmount')
  })
  it('pay must be a positive amount', () => {
    for (const payAmount of ['0', '-5', 'abc', '10.999']) expect(fields({ ...valid, payAmount })).toContain('payAmount')
  })
  it('openings is a whole number from 1 to 1000', () => {
    for (const openings of ['0', '1001', '1.5', '', 'x']) expect(fields({ ...valid, openings })).toContain('openings')
    expect(fields({ ...valid, openings: '1000' })).toEqual([])
  })
  it('the deadline cannot be after the start date', () => {
    expect(fields({ ...valid, startDate: '2026-05-01', applicationDeadline: '2026-05-10' })).toContain('applicationDeadline')
    expect(fields({ ...valid, startDate: '2026-05-10', applicationDeadline: '2026-05-01' })).toEqual([])
  })
  it('state and job type must come from the lists', () => {
    expect(fields({ ...valid, state: 'Atlantis' })).toContain('state')
    expect(fields({ ...valid, jobType: 'volunteer' })).toContain('jobType')
  })
  it('builds the database row with numbers, lists and nulls', () => {
    const row = toJobRow(jobSchema.parse(valid))
    expect(row).toMatchObject({ pay_amount: 600, pay_period: 'day', openings: 2, skills_required: ['Harvesting', 'Drip irrigation'], district: null, start_date: null })
    expect(toJobRow(jobSchema.parse({ ...valid, payAmount: '', payPeriod: '' }))).toMatchObject({ pay_amount: null, pay_period: null })
  })
  it('describes pay in words', () => {
    expect(payText({ pay_amount: 600, pay_period: 'day' })).toMatch(/600.* per day/)
    expect(payText({ pay_amount: null })).toBe('Pay not stated')
  })
})
