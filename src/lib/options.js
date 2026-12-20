// Choice lists that mirror the database. Keep in sync with the migrations.
export const UNITS = [
  { value: 'kg', label: 'kg' }, { value: 'quintal', label: 'quintal' }, { value: 'tonne', label: 'tonne' },
  { value: 'dozen', label: 'dozen' }, { value: 'piece', label: 'piece' }, { value: 'litre', label: 'litre' }, { value: 'bag', label: 'bag' },
]
export const GRADES = [
  { value: 'ungraded', label: 'Ungraded' }, { value: 'grade_a', label: 'Grade A' }, { value: 'grade_b', label: 'Grade B' },
  { value: 'grade_c', label: 'Grade C' }, { value: 'organic', label: 'Organic' },
]
export const gradeLabel = (v) => GRADES.find((g) => g.value === v)?.label ?? v
export const AVAILABILITY = [
  { value: 'available', label: 'Available for work' }, { value: 'limited', label: 'Limited availability' }, { value: 'unavailable', label: 'Not available' },
]
export const PRODUCT_STATUS_LABEL = {
  active: 'Active', inactive: 'Inactive', sold_out: 'Sold out', archived: 'Archived', removed: 'Removed by admin',
}
export const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh',
  'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh',
  'Lakshadweep', 'Puducherry',
].map((s) => ({ value: s, label: s }))
