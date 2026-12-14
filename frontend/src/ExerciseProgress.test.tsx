import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

describe('ExerciseProgress tooltip', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })
  const dots = () => within(screen.getByRole('list')).getAllByRole('listitem')
  const tap = (element: Element) => {
    fireEvent.pointerDown(element, { pointerId: 1, pointerType: 'touch' })
    fireEvent.pointerUp(element, { pointerId: 1, pointerType: 'touch' })
  }

  it('pins the details of a tapped point until you tap somewhere else', () => {
    render(<ExerciseProgress workouts={workouts} />)
    tap(dots()[1])
    const tip = screen.getByRole('status')
    expect(tip).toHaveTextContent('Nov 7, 2026')
    expect(tip).toHaveTextContent('145 lb × 6')
    expect(tip).toHaveTextContent('Est. 1-rep max 174 lb')
    expect(tip).toHaveTextContent('+15 lb vs last session')
    expect(dots()[1]).toHaveClass('active')

    tap(dots()[2])
    expect(screen.getByRole('status')).toHaveTextContent('-10 lb vs last session')

    fireEvent.pointerDown(document.body, { pointerId: 2, pointerType: 'touch' })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('closes when the open point is tapped again', () => {
    render(<ExerciseProgress workouts={workouts} />)
    tap(dots()[0])
    expect(screen.getByRole('status')).not.toHaveTextContent('vs last session')
    tap(dots()[0])
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows the details while held and clears them on release', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    render(<ExerciseProgress workouts={workouts} />)
    fireEvent.pointerDown(dots()[2], { pointerId: 1, pointerType: 'touch' })
    expect(screen.getByRole('status')).toHaveTextContent('135 lb × 10')
    vi.advanceTimersByTime(600)
    fireEvent.pointerUp(dots()[2], { pointerId: 1, pointerType: 'touch' })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('clears when the browser takes the touch to scroll', () => {
    render(<ExerciseProgress workouts={workouts} />)
    fireEvent.pointerDown(dots()[1], { pointerId: 1, pointerType: 'touch' })
    fireEvent.pointerCancel(dots()[1], { pointerId: 1, pointerType: 'touch' })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows the one-rep max estimate and steps through points with the keyboard', () => {
    render(<ExerciseProgress workouts={workouts} />)
    fireEvent.click(screen.getByRole('button', { name: 'Est. 1-rep max' }))
    const chart = screen.getByLabelText(/^Progress chart/)
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(screen.getByRole('status')).toHaveTextContent('180 lb')
    expect(screen.getByRole('status')).toHaveTextContent('Est. from 135 lb × 10')
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(screen.getByRole('status')).toHaveTextContent('174 lb')
    fireEvent.keyDown(chart, { key: 'Escape' })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('clears the selection when switching exercise', () => {
    render(<ExerciseProgress workouts={workouts} />)
    tap(dots()[1])
    fireEvent.change(screen.getByRole('combobox', { name: 'Exercise' }), { target: { value: 'squat' } })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
