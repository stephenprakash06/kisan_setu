// Mirrors the database enums. Keep in sync with the migrations.
export const ROLES = Object.freeze({
  FARMER: 'farmer',
  BUYER: 'buyer',
  COMPANY: 'company',
  ADMIN: 'admin',
})

// Roles that public signup may choose. Admin is never selectable.
export const SIGNUP_ROLES = Object.freeze([ROLES.FARMER, ROLES.BUYER, ROLES.COMPANY])
