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
import FarmerProfilePage from '../features/profiles/pages/FarmerProfilePage.jsx'
import MyProductsPage from '../features/products/pages/MyProductsPage.jsx'
import ProductFormPage from '../features/products/pages/ProductFormPage.jsx'
import AdminVerificationPage from '../features/verification/pages/AdminVerificationPage.jsx'
import { GuestOnly, RedirectByRole, RequireAuth, RequireRole } from '../routes/guards/guards.jsx'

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
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/forbidden', element: <Forbidden /> },
      { path: '/suspended', element: <Suspended /> },
      { path: '/no-profile', element: <NoProfile /> },
      { element: <RequireAuth />, children: [{ path: '/dashboard', element: <RedirectByRole /> }] },
      ...(import.meta.env.DEV ? [{ path: '/setup-check', element: <SetupCheck /> }] : []),
      { path: '*', element: <NotFound /> },
    ],
  },
  dashboard('farmer', [
    { path: '/farmer/verification', element: <VerificationPage /> },
    { path: '/farmer/products', element: <MyProductsPage /> },
    { path: '/farmer/products/new', element: <ProductFormPage /> },
    { path: '/farmer/products/:id/edit', element: <ProductFormPage /> },
    { path: '/farmer/profile', element: <FarmerProfilePage /> },
    { path: '/farmer/offers', element: <OffersListPage role="farmer" /> },
    { path: '/farmer/offers/:id', element: <OfferDetailPage role="farmer" /> },
    { path: '/farmer/orders', element: <OrdersPage role="farmer" /> },
  ]),
  dashboard('buyer', [
    { path: '/buyer/offers', element: <OffersListPage role="buyer" /> },
    { path: '/buyer/offers/:id', element: <OfferDetailPage role="buyer" /> },
    { path: '/buyer/orders', element: <OrdersPage role="buyer" /> },
    { path: '/buyer/profile', element: <BuyerProfilePage /> },
  ]),
  dashboard('company', [{ path: '/company/verification', element: <VerificationPage /> }]),
  dashboard('admin', [{ path: '/admin/verification', element: <AdminVerificationPage /> }]),
]

export const router = createBrowserRouter(routes)
