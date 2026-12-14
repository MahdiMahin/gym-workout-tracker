import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ExerciseProgress } from './ExerciseProgress'
import type { Workout } from './data'

const session = (date: string, name: string, sets: [number, number][]): Workout => ({
  id: date + name, name: 'Session', date, duration: 45,
  exercises: [{ id: 'e', name, sets: sets.map(([reps, weight], i) => ({ id: String(i), reps, weight })) }],
})

const workouts = [
  session('2026-11-03', 'Bench Press', [[8, 130]]),
  session('2026-11-07', 'Bench Press', [[6, 145]]),
  session('2026-11-10', 'Bench Press', [[10, 135]]),
  session('2026-11-05', 'Squat', [[5, 185]]),
]

const stat = (label: string) => screen.getByText(label).nextElementSibling

describe('ExerciseProgress', () => {
  afterEach(() => cleanup())

  it('charts the most-trained exercise with one point per session', () => {
    render(<ExerciseProgress workouts={workouts} />)
    expect(screen.getByRole('combobox', { name: 'Exercise' })).toHaveValue('bench press')
    const points = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(points).toHaveLength(3)
    expect(points[1]).toHaveAccessibleName('Nov 7, 2026: 145 lb × 6')
    expect(stat('Latest')).toHaveTextContent('135 lb')
    expect(stat('Best')).toHaveTextContent('145 lb')
    expect(stat('Since first session')).toHaveTextContent('+5 lb (+3.8%)')
  })

  it('switches to the estimated one-rep max', () => {
    render(<ExerciseProgress workouts={workouts} />)
    fireEvent.click(screen.getByRole('button', { name: 'Est. 1-rep max' }))
    expect(screen.getByRole('button', { name: 'Est. 1-rep max' })).toHaveAttribute('aria-pressed', 'true')
    expect(stat('Latest')).toHaveTextContent('180 lb')
    expect(within(screen.getByRole('list')).getAllByRole('listitem')[0]).toHaveAccessibleName('Nov 3, 2026: est. 164.7 lb (130 lb × 8)')
  })

  it('switches exercise and asks for another session when there is only one', () => {
    render(<ExerciseProgress workouts={workouts} />)
    fireEvent.change(screen.getByRole('combobox', { name: 'Exercise' }), { target: { value: 'squat' } })
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(1)
    expect(stat('Since first session')).toHaveTextContent('–')
    expect(screen.getByText('Log Squat again to see a trend.')).toBeInTheDocument()
  })

  it('shows only the last 12 sessions but summarises all of them', () => {
    const many = Array.from({ length: 15 }, (_, i) => session(`2026-10-${String(i + 1).padStart(2, '0')}`, 'Squat', [[5, 100 + i * 5]]))
    render(<ExerciseProgress workouts={many} />)
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(12)
    expect(screen.getByText('Last 12 sessions')).toBeInTheDocument()
    expect(stat('Sessions')).toHaveTextContent('15')
    expect(stat('Since first session')).toHaveTextContent('+70 lb (+70%)')
  })

  it('has an empty state with no workouts', () => {
    render(<ExerciseProgress workouts={[]} />)
    expect(screen.getByText('Log a workout to see your progress for each exercise.')).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })
})
