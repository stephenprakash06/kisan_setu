import { createBrowserRouter } from 'react-router-dom'
import PublicLayout from '../components/layout/PublicLayout.jsx'
import DashboardShell from '../components/layout/DashboardShell.jsx'
import Landing from '../pages/Landing.jsx'
import NotFound from '../pages/NotFound.jsx'
import SetupCheck from '../pages/SetupCheck.jsx'
import { Forbidden, NoProfile, Suspended } from '../pages/StatusPages.jsx'
import LoginPage from '../features/auth/pages/LoginPage.jsx'
import SignupPage from '../features/auth/pages/SignupPage.jsx'
import ForgotPasswordPage from '../features/auth/pages/ForgotPasswordPage.jsx'
import ResetPasswordPage from '../features/auth/pages/ResetPasswordPage.jsx'
import DashboardHome from '../features/dashboard/DashboardHome.jsx'
import VerificationPage from '../features/verification/pages/VerificationPage.jsx'
import MarketplacePage from '../features/marketplace/pages/MarketplacePage.jsx'
import ProductDetailPage from '../features/marketplace/pages/ProductDetailPage.jsx'
import FarmersPage from '../features/marketplace/pages/FarmersPage.jsx'
import OffersListPage from '../features/offers/pages/OffersListPage.jsx'
import OfferDetailPage from '../features/offers/pages/OfferDetailPage.jsx'
import OrdersPage from '../features/orders/pages/OrdersPage.jsx'
import BuyerProfilePage from '../features/profiles/pages/BuyerProfilePage.jsx'
import JobBoardPage from '../features/jobs/pages/JobBoardPage.jsx'
import JobDetailPage from '../features/jobs/pages/JobDetailPage.jsx'
import MyJobsPage from '../features/jobs/pages/MyJobsPage.jsx'
import JobFormPage from '../features/jobs/pages/JobFormPage.jsx'
import CompanyApplicationsPage from '../features/hiring/pages/CompanyApplicationsPage.jsx'
import CompanyInvitationsPage from '../features/hiring/pages/CompanyInvitationsPage.jsx'
import CompanyFarmersPage from '../features/hiring/pages/CompanyFarmersPage.jsx'
import FarmerApplicationsPage from '../features/hiring/pages/FarmerApplicationsPage.jsx'
import FarmerProfileViewPage from '../features/hiring/pages/FarmerProfileViewPage.jsx'
import CompanyProfilePage from '../features/profiles/pages/CompanyProfilePage.jsx'
import MessagesPage from '../features/messaging/pages/MessagesPage.jsx'
import MessageRedirect from '../features/messaging/pages/MessageRedirect.jsx'
import NotificationsPage from '../features/notifications/pages/NotificationsPage.jsx'
import UsersPage from '../features/admin/pages/UsersPage.jsx'
import ContentPage from '../features/admin/pages/ContentPage.jsx'
import ActivityPage from '../features/admin/pages/ActivityPage.jsx'
import ReportsPage from '../features/admin/pages/ReportsPage.jsx'
import AuditLogPage from '../features/admin/pages/AuditLogPage.jsx'
import FarmerProfilePage from '../features/profiles/pages/FarmerProfilePage.jsx'
import MyProductsPage from '../features/products/pages/MyProductsPage.jsx'
import ProductFormPage from '../features/products/pages/ProductFormPage.jsx'
import AdminVerificationPage from '../features/verification/pages/AdminVerificationPage.jsx'
import { GuestOnly, RedirectByRole, RequireAuth, RequireRole } from '../routes/guards/guards.jsx'

const talk = (role) => [
  { path: `/${role}/messages`, element: <MessagesPage role={role} /> },
  { path: `/${role}/messages/:id`, element: <MessagesPage role={role} /> },
  { path: `/${role}/notifications`, element: <NotificationsPage /> },
]

const dashboard = (role, extra = []) => ({
  element: <RequireRole roles={[role]} />,
  children: [{ element: <DashboardShell />, children: [{ path: `/${role}`, element: <DashboardHome /> }, ...extra] }],
})

export const routes = [
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <Landing /> },
      { element: <GuestOnly />, children: [{ path: '/login', element: <LoginPage /> }, { path: '/signup', element: <SignupPage /> }] },
      { path: '/products', element: <MarketplacePage /> },
      { path: '/products/:id', element: <ProductDetailPage /> },
      { path: '/farmers', element: <FarmersPage /> },
      { path: '/farmers/:id', element: <FarmerProfileViewPage backTo="/farmers" /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/forbidden', element: <Forbidden /> },
      { path: '/suspended', element: <Suspended /> },
      { path: '/no-profile', element: <NoProfile /> },
      { element: <RequireAuth />, children: [{ path: '/dashboard', element: <RedirectByRole /> }, { path: '/messages/:id', element: <MessageRedirect /> }] },
      ...(import.meta.env.DEV ? [{ path: '/setup-check', element: <SetupCheck /> }] : []),
      { path: '*', element: <NotFound /> },
    ],
  },
  dashboard('farmer', [
    ...talk('farmer'),
    { path: '/farmer/verification', element: <VerificationPage /> },
    { path: '/farmer/products', element: <MyProductsPage /> },
    { path: '/farmer/products/new', element: <ProductFormPage /> },
    { path: '/farmer/products/:id/edit', element: <ProductFormPage /> },
    { path: '/farmer/profile', element: <FarmerProfilePage /> },
    { path: '/farmer/offers', element: <OffersListPage role="farmer" /> },
    { path: '/farmer/offers/:id', element: <OfferDetailPage role="farmer" /> },
    { path: '/farmer/orders', element: <OrdersPage role="farmer" /> },
    { path: '/farmer/jobs', element: <JobBoardPage /> },
    { path: '/farmer/jobs/:id', element: <JobDetailPage /> },
    { path: '/farmer/applications', element: <FarmerApplicationsPage /> },
  ]),
  dashboard('buyer', [
    ...talk('buyer'),
    { path: '/buyer/offers', element: <OffersListPage role="buyer" /> },
    { path: '/buyer/offers/:id', element: <OfferDetailPage role="buyer" /> },
    { path: '/buyer/orders', element: <OrdersPage role="buyer" /> },
    { path: '/buyer/profile', element: <BuyerProfilePage /> },
  ]),
  dashboard('company', [
    ...talk('company'),
    { path: '/company/verification', element: <VerificationPage /> },
    { path: '/company/profile', element: <CompanyProfilePage /> },
    { path: '/company/farmers', element: <CompanyFarmersPage /> },
    { path: '/company/farmers/:id', element: <FarmerProfileViewPage backTo="/company/farmers" /> },
    { path: '/company/jobs', element: <MyJobsPage /> },
    { path: '/company/jobs/new', element: <JobFormPage /> },
    { path: '/company/jobs/:id/edit', element: <JobFormPage /> },
    { path: '/company/applications', element: <CompanyApplicationsPage /> },
    { path: '/company/invitations', element: <CompanyInvitationsPage /> },
  ]),
  dashboard('admin', [
    { path: '/admin/verification', element: <AdminVerificationPage /> },
    { path: '/admin/users', element: <UsersPage /> },
    { path: '/admin/listings', element: <ContentPage key="listings" kind="listings" /> },
    { path: '/admin/jobs', element: <ContentPage key="jobs" kind="jobs" /> },
    { path: '/admin/activity', element: <ActivityPage /> },
    { path: '/admin/reports', element: <ReportsPage /> },
    { path: '/admin/audit', element: <AuditLogPage /> },
  ]),
]

export const router = createBrowserRouter(routes)
