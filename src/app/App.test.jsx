import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App.jsx'

describe('App', () => {
  it('shows the home page', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'KisanSetu', level: 1 })).toBeInTheDocument()
  })
})
