import { z } from 'zod'

export const MAX_FILE_BYTES = 5 * 1024 * 1024
export const ALLOWED_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png']

export const FARMER_DOCS = [
  { value: 'land_record', label: 'Land record (for example a pattadar passbook or adangal extract)' },
  { value: 'producer_group_certificate', label: 'Farmer producer group or cooperative certificate' },
  { value: 'agriculture_office_letter', label: 'Letter from a local agriculture office' },
]

export const COMPANY_DOCS = [
  { value: 'gst_certificate', label: 'GST registration certificate', regType: 'gst', example: '37AAAAA0000A1Z5' },
  { value: 'udyam_certificate', label: 'Udyam registration certificate', regType: 'udyam', example: 'UDYAM-AP-01-0000001' },
  { value: 'cin_certificate', label: 'Certificate of incorporation (CIN)', regType: 'cin', example: 'U12345AP2020PTC123456' },
]

// Must match the checks in the database.
export const REG_PATTERNS = {
  gst: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
  udyam: /^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$/,
  cin: /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/,
}

export const registrationTypeFor = (docType) => COMPANY_DOCS.find((d) => d.value === docType)?.regType ?? null

export function validateProofFile(file) {
  if (!file) return 'Choose a file to upload'
  if (!ALLOWED_FILE_TYPES.includes(file.type)) return 'Use a PDF, JPEG or PNG file'
  if (file.size > MAX_FILE_BYTES) return 'The file must be 5 MB or smaller'
  if (file.size === 0) return 'The file is empty'
  return ''
}

export const farmerRequestSchema = z.object({
  documentType: z.enum(FARMER_DOCS.map((d) => d.value), { message: 'Choose a document type' }),
})

export const companyRequestSchema = z
  .object({
    documentType: z.enum(COMPANY_DOCS.map((d) => d.value), { message: 'Choose a document type' }),
    registrationNumber: z.string().trim().toUpperCase().min(1, 'Enter the registration number'),
  })
  .superRefine((v, ctx) => {
    const pattern = REG_PATTERNS[registrationTypeFor(v.documentType)]
    if (pattern && !pattern.test(v.registrationNumber)) {
      ctx.addIssue({ code: 'custom', path: ['registrationNumber'], message: 'This number does not match the usual format for this certificate' })
    }
  })
