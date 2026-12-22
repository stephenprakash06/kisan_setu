import { z } from 'zod'
import { formatINR } from '../format.js'
import { INDIAN_STATES } from '../options.js'
import { parseTags } from '../tags.js'

export const JOB_TYPES = [
  { value: 'full_time', label: 'Full time' }, { value: 'seasonal', label: 'Seasonal' },
  { value: 'contract', label: 'Contract' }, { value: 'daily_wage', label: 'Daily wage' },
]
export const PAY_PERIODS = [
  { value: 'day', label: 'per day' }, { value: 'month', label: 'per month' },
  { value: 'season', label: 'per season' }, { value: 'contract_total', label: 'for the whole contract' },
]
export const jobTypeLabel = (v) => JOB_TYPES.find((t) => t.value === v)?.label ?? v
export const payPeriodLabel = (v) => PAY_PERIODS.find((p) => p.value === v)?.label ?? v

export const payText = (j) => (j.pay_amount != null ? `${formatINR(j.pay_amount)} ${payPeriodLabel(j.pay_period)}` : 'Pay not stated')

const money = z.string().trim().refine(
  (v) => v === '' || (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= 10_000_000 && Math.abs(Number(v) * 100 - Math.round(Number(v) * 100)) < 1e-6),
  'Enter an amount above 0 with at most 2 decimals',
)

export const jobSchema = z
  .object({
    title: z.string().trim().min(5, 'Enter a title of at least 5 characters').max(120, 'At most 120 characters'),
    description: z.string().trim().min(10, 'Describe the job (at least 10 characters)').max(5000, 'At most 5000 characters'),
    requirements: z.string().trim().max(3000, 'At most 3000 characters'),
    skillsRequired: z.string().max(1000, 'Too long'),
    jobType: z.enum(JOB_TYPES.map((t) => t.value), { message: 'Choose a job type' }),
    state: z.enum(INDIAN_STATES.map((s) => s.value), { message: 'Choose a state' }),
    district: z.string().trim().max(60, 'At most 60 characters'),
    payAmount: money,
    payPeriod: z.string(),
    contractTerms: z.string().trim().max(3000, 'At most 3000 characters'),
    availabilityRequired: z.string().trim().max(300, 'At most 300 characters'),
    openings: z.string().trim().refine((v) => /^[0-9]{1,4}$/.test(v) && Number(v) >= 1 && Number(v) <= 1000, 'Enter a whole number from 1 to 1000'),
    startDate: z.string(),
    applicationDeadline: z.string(),
    publishNow: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if ((v.payAmount !== '') !== (v.payPeriod !== '')) {
      ctx.addIssue({ code: 'custom', path: [v.payAmount === '' ? 'payAmount' : 'payPeriod'], message: 'Give both the pay amount and what it is for' })
    }
    if (v.payPeriod !== '' && !PAY_PERIODS.some((p) => p.value === v.payPeriod)) {
      ctx.addIssue({ code: 'custom', path: ['payPeriod'], message: 'Choose from the list' })
    }
    if (v.startDate && v.applicationDeadline && v.applicationDeadline > v.startDate) {
      ctx.addIssue({ code: 'custom', path: ['applicationDeadline'], message: 'The deadline should be on or before the start date' })
    }
  })

const nul = (s) => (s && s.trim() ? s.trim() : null)

export function toJobRow(v) {
  return {
    title: v.title,
    description: v.description,
    requirements: nul(v.requirements),
    skills_required: parseTags(v.skillsRequired, { maxItems: 20 }),
    job_type: v.jobType,
    state: v.state,
    district: nul(v.district),
    pay_amount: v.payAmount === '' ? null : Number(v.payAmount),
    pay_period: v.payPeriod === '' ? null : v.payPeriod,
    contract_terms: nul(v.contractTerms),
    availability_required: nul(v.availabilityRequired),
    openings: Number(v.openings),
    start_date: nul(v.startDate),
    application_deadline: nul(v.applicationDeadline),
  }
}
