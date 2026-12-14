import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import App from './App'
import { VolumeChart } from './VolumeChart'
import type { Workout } from './data'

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

const workouts: Workout[] = [
  { id: 'a', name: 'Push Day', date: '2026-12-11', duration: 62, exercises: [
    { id: 'b', name: 'Bench Press', sets: [{ id: '1', reps: 5, weight: 185 }, { id: '2', reps: 5, weight: 185 }] },
    { id: 'o', name: 'Overhead Press', sets: [{ id: '1', reps: 8, weight: 95 }] },
  ] },
  { id: 'c', name: 'Leg Day', date: '2026-12-13', duration: 48, exercises: [
    { id: 's', name: 'Squat', sets: [{ id: '1', reps: 5, weight: 225 }] },
  ] },
]

it('pins the exact volume of a tapped bar until you tap elsewhere', () => {
  render(<VolumeChart workouts={workouts} />)
  const [push] = screen.getAllByRole('img')
  fireEvent.pointerDown(push, { pointerId: 1, pointerType: 'touch' })
  fireEvent.pointerUp(push, { pointerId: 1, pointerType: 'touch' })
  const tip = screen.getByRole('status')
  expect(tip).toHaveTextContent('Dec 11, 2026')
  expect(tip).toHaveTextContent('2,610 lb')
  expect(tip).toHaveTextContent('Push Day')
  expect(tip).toHaveTextContent('3 sets · 2 exercises · 62 min')
  expect(push.querySelector('.bar')).toHaveClass('selected')

  fireEvent.pointerDown(document.body, { pointerId: 2, pointerType: 'touch' })
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

it('steps through bars with the arrow keys', () => {
  render(<VolumeChart workouts={workouts} />)
  const chart = screen.getByLabelText(/^Training volume chart/)
  fireEvent.keyDown(chart, { key: 'ArrowRight' })
  expect(screen.getByRole('status')).toHaveTextContent('Push Day')
  fireEvent.keyDown(chart, { key: 'ArrowRight' })
  expect(screen.getByRole('status')).toHaveTextContent('1,125 lb')
  expect(screen.getByRole('status')).toHaveTextContent('1 set · 1 exercise · 48 min')
  fireEvent.blur(chart)
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

it('is not interactive with no workouts', () => {
  render(<VolumeChart workouts={[]} />)
  expect(screen.getByText('Log a workout to see your volume trend.')).toBeInTheDocument()
  expect(screen.queryByLabelText(/^Training volume chart/)).not.toBeInTheDocument()
})
