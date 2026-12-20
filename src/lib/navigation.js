// Sidebar items per role. An item with "to" is live; the others arrive in later phases.
export const NAV = {
  farmer: [
    { label: 'Overview', to: '/farmer' },
    { label: 'Verification', to: '/farmer/verification' },
    { label: 'My products', to: '/farmer/products' },
    { label: 'Offers', to: '/farmer/offers' }, { label: 'Orders', to: '/farmer/orders' }, { label: 'Jobs' }, { label: 'Messages' },
    { label: 'Profile', to: '/farmer/profile' },
  ],
  buyer: [
    { label: 'Overview', to: '/buyer' },
    { label: 'Browse products', to: '/products' }, { label: 'My offers', to: '/buyer/offers' }, { label: 'Orders', to: '/buyer/orders' }, { label: 'Messages' },
    { label: 'Profile', to: '/buyer/profile' },
  ],
  company: [
    { label: 'Overview', to: '/company' },
    { label: 'Verification', to: '/company/verification' },
    { label: 'Find farmers' }, { label: 'My jobs' }, { label: 'Applications' }, { label: 'Invitations' }, { label: 'Messages' }, { label: 'Company profile' },
  ],
  admin: [
    { label: 'Overview', to: '/admin' },
    { label: 'Verification', to: '/admin/verification' },
    { label: 'Users' }, { label: 'Listings' }, { label: 'Jobs' }, { label: 'Reports' }, { label: 'Audit log' },
  ],
}

export const ROLE_LABEL = { farmer: 'Farmer', buyer: 'Buyer', company: 'Company', admin: 'Administrator' }
