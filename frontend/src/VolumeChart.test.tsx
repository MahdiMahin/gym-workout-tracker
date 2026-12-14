import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import App from './App'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

it('shows the newest seven same-day sessions and keeps zero volume at zero', () => {
  const sessions = Array.from({ length: 8 }, (_, i) => ({
    id: String(i), name: 'Session ' + i, date: '2026-05-05', duration: 10,
    exercises: [{ id: 'ex', name: 'Squat', sets: [{ id: 'set', reps: 1, weight: i }] }]
  }))
  localStorage.setItem('gwt_demo_workouts_v1', JSON.stringify(sessions))
  render(<App />)
  const bars = screen.getAllByRole('img', { name: /^Session / })
  expect(bars).toHaveLength(7)
  expect(bars[0]).toHaveAccessibleName(/Session 6, .*6 lb/)
  expect(bars[6]).toHaveAccessibleName(/Session 0, .*0 lb/)
  expect(bars[6].querySelector('.bar')).toHaveStyle({ height: '0%' })
})
