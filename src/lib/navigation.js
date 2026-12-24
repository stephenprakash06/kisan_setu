// Sidebar items per role. An item with "to" is live; the others arrive in later phases.
export const NAV = {
  farmer: [
    { label: 'Overview', to: '/farmer' },
    { label: 'Verification', to: '/farmer/verification' },
    { label: 'My products', to: '/farmer/products' },
    { label: 'Offers', to: '/farmer/offers' }, { label: 'Orders', to: '/farmer/orders' },
    { label: 'Jobs', to: '/farmer/jobs' }, { label: 'Applications', to: '/farmer/applications' }, { label: 'Messages', to: '/farmer/messages' },
    { label: 'Profile', to: '/farmer/profile' },
  ],
  buyer: [
    { label: 'Overview', to: '/buyer' },
    { label: 'Browse products', to: '/products' }, { label: 'My offers', to: '/buyer/offers' }, { label: 'Orders', to: '/buyer/orders' }, { label: 'Messages', to: '/buyer/messages' },
    { label: 'Profile', to: '/buyer/profile' },
  ],
  company: [
    { label: 'Overview', to: '/company' },
    { label: 'Verification', to: '/company/verification' },
    { label: 'Find farmers', to: '/company/farmers' }, { label: 'My jobs', to: '/company/jobs' }, { label: 'Applications', to: '/company/applications' },
    { label: 'Invitations', to: '/company/invitations' }, { label: 'Messages', to: '/company/messages' }, { label: 'Company profile', to: '/company/profile' },
  ],
  admin: [
    { label: 'Overview', to: '/admin' },
    { label: 'Verification', to: '/admin/verification' },
    { label: 'Users', to: '/admin/users' }, { label: 'Listings', to: '/admin/listings' }, { label: 'Jobs', to: '/admin/jobs' },
    { label: 'Activity', to: '/admin/activity' }, { label: 'Reports', to: '/admin/reports' }, { label: 'Audit log', to: '/admin/audit' },
  ],
}

export const ROLE_LABEL = { farmer: 'Farmer', buyer: 'Buyer', company: 'Company', admin: 'Administrator' }
