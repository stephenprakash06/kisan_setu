import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../../auth/AuthContext.js'

vi.mock('../api/productsApi.js', () => ({
  getProduct: vi.fn(), countOffers: vi.fn(), createProduct: vi.fn(), updateProduct: vi.fn(),
  uploadProductImage: vi.fn(), removeProductImage: vi.fn(),
}))
vi.mock('../../../lib/imageProcessing.js', async (orig) => ({
  ...(await orig()),
  processProductImage: vi.fn(async () => new Blob(['x'], { type: 'image/webp' })),
}))
import * as api from '../api/productsApi.js'
import ProductFormPage from './ProductFormPage.jsx'

function ListStub() {
  const { state } = useLocation()
  return <p>list page: {state?.notice}</p>
}

function renderAt(path) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const profile = { id: 'f1', role: 'farmer', status: 'active', verification: 'verified', full_name: 'Farmer One' }
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ loading: false, session: { user: { id: 'f1' } }, profile, role: 'farmer', profileError: false, retryProfile() {}, signOut() {} }}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/farmer/products" element={<ListStub />} />
            <Route path="/farmer/products/new" element={<ProductFormPage />} />
            <Route path="/farmer/products/:id/edit" element={<ProductFormPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup({ applyAccept: false })
}

const png = (name = 'a.png') => new File([new Uint8Array(500)], name, { type: 'image/png' })
const existing = {
  id: 'p1', crop_name: 'Tomato', variety: null, description: null, quantity_available: 400, unit: 'kg', quality_grade: 'grade_a',
  expected_price: 30, state: 'Andhra Pradesh', district: 'Kurnool', village: null, harvest_date: null, available_from: null, available_until: null,
  status: 'active', product_images: [{ id: 'i1', storage_path: 'f1/p1/a.webp', sort_order: 0 }],
}

async function fillNew(user) {
  await user.type(screen.getByLabelText('Crop name'), 'Tomato')
  await user.type(screen.getByLabelText('Quantity available'), '100')
  await user.type(screen.getByLabelText('Expected price per unit (₹)'), '25.50')
  await user.type(screen.getByLabelText('District'), 'Kurnool')
}

describe('ProductFormPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.createProduct.mockResolvedValue('new-id')
    api.updateProduct.mockResolvedValue()
    api.uploadProductImage.mockResolvedValue('path')
    api.getProduct.mockResolvedValue(existing)
    api.countOffers.mockResolvedValue(0)
  })

  it('shows errors and saves nothing for an empty form', async () => {
    const user = renderAt('/farmer/products/new')
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    expect(await screen.findByText('Enter the crop name')).toBeInTheDocument()
    expect(screen.getByText('Enter the quantity')).toBeInTheDocument()
    expect(screen.getByText('Enter the price')).toBeInTheDocument()
    expect(screen.getByText('Enter the district')).toBeInTheDocument()
    expect(api.createProduct).not.toHaveBeenCalled()
  })

  it('refuses a price of zero', async () => {
    const user = renderAt('/farmer/products/new')
    await fillNew(user)
    await user.clear(screen.getByLabelText('Expected price per unit (₹)'))
    await user.type(screen.getByLabelText('Expected price per unit (₹)'), '0')
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    expect(await screen.findByText('Must be more than 0')).toBeInTheDocument()
    expect(api.createProduct).not.toHaveBeenCalled()
  })

  it('creates the product, then uploads each picture in order', async () => {
    const user = renderAt('/farmer/products/new')
    await fillNew(user)
    await user.upload(screen.getByLabelText('Add pictures'), [png('a.png'), png('b.png')])
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    await waitFor(() => expect(api.createProduct).toHaveBeenCalledTimes(1))
    const [farmerId, row, publishNow] = api.createProduct.mock.calls[0]
    expect(farmerId).toBe('f1')
    expect(row).toMatchObject({ crop_name: 'Tomato', quantity_available: 100, expected_price: 25.5, unit: 'kg', state: 'Andhra Pradesh', district: 'Kurnool', variety: null })
    expect(publishNow).toBe(true)
    await waitFor(() => expect(api.uploadProductImage).toHaveBeenCalledTimes(2))
    expect(api.uploadProductImage.mock.calls.map((c) => [c[1], c[3]])).toEqual([['new-id', 0], ['new-id', 1]])
    expect(await screen.findByText('list page: Product added.')).toBeInTheDocument()
  })

  it('can save a product as hidden', async () => {
    const user = renderAt('/farmer/products/new')
    await fillNew(user)
    await user.click(screen.getByLabelText('Show this product to buyers now'))
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    await waitFor(() => expect(api.createProduct).toHaveBeenCalled())
    expect(api.createProduct.mock.calls[0][2]).toBe(false)
  })

  it('refuses more than 3 pictures and files of the wrong type', async () => {
    const user = renderAt('/farmer/products/new')
    await user.upload(screen.getByLabelText('Add pictures'), [png('1.png'), png('2.png'), png('3.png'), png('4.png')])
    expect(await screen.findByRole('alert')).toHaveTextContent('limit is 3')
    await user.upload(screen.getByLabelText('Add pictures'), new File(['x'], 'doc.pdf', { type: 'application/pdf' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Use a JPEG, PNG or WebP picture')
  })

  it('shows the database message when saving is refused', async () => {
    api.createProduct.mockRejectedValue({ code: '23514', message: 'Only verified farmers can list products' })
    const user = renderAt('/farmer/products/new')
    await fillNew(user)
    await user.click(screen.getByRole('button', { name: 'Add product' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Only verified farmers can list products')
    expect(api.uploadProductImage).not.toHaveBeenCalled()
  })

  it('loads an existing product for editing and saves changes', async () => {
    const user = renderAt('/farmer/products/p1/edit')
    expect(await screen.findByDisplayValue('Tomato')).toBeInTheDocument()
    expect(screen.getByDisplayValue('400')).toBeInTheDocument()
    const price = screen.getByLabelText('Expected price per unit (₹)')
    await user.clear(price)
    await user.type(price, '33')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.updateProduct).toHaveBeenCalledTimes(1))
    expect(api.updateProduct.mock.calls[0][0]).toBe('p1')
    expect(api.updateProduct.mock.calls[0][1]).toMatchObject({ expected_price: 33, crop_name: 'Tomato', unit: 'kg' })
    expect(await screen.findByText('list page: Product updated.')).toBeInTheDocument()
  })

  it('locks crop name and unit once offers exist, and never sends them', async () => {
    api.countOffers.mockResolvedValue(2)
    const user = renderAt('/farmer/products/p1/edit')
    expect(await screen.findByText(/cannot change because buyers have already made offers/)).toBeInTheDocument()
    expect(screen.getByLabelText('Crop name')).toHaveAttribute('readonly')
    expect(screen.getByLabelText('Unit')).toHaveAttribute('readonly')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.updateProduct).toHaveBeenCalled())
    const row = api.updateProduct.mock.calls[0][1]
    expect(row).not.toHaveProperty('crop_name')
    expect(row).not.toHaveProperty('unit')
  })

  it('removes an existing picture only after confirming', async () => {
    api.removeProductImage.mockResolvedValue()
    const user = renderAt('/farmer/products/p1/edit')
    await user.click(await screen.findByRole('button', { name: 'Remove' }))
    expect(api.removeProductImage).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirm remove' }))
    await waitFor(() => expect(api.removeProductImage).toHaveBeenCalledWith(existing.product_images[0]))
  })
})
