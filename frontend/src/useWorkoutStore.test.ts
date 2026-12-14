import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { seedWorkouts } from './data'
import type { Workout } from './data'
import { fakeClient } from './test/fakeSupabase'
import type { Result } from './test/fakeSupabase'
import type { WorkoutRow } from './lib/workoutsApi'
import { STORAGE_KEY, useWorkoutStore } from './useWorkoutStore'

const workout = (id: string, name: string): Workout => ({
  id, name, date: '2026-12-14', duration: 30,
  exercises: [{ id: `${id}-e`, name: 'Squat', sets: [{ id: `${id}-s`, reps: 5, weight: 100 }] }],
})
const row = (id: string, name: string): WorkoutRow => ({
  id, name, workout_date: '2026-12-14', duration_minutes: 30, notes: null,
  workout_exercises: [{ id: `${id}-e`, position: 1, exercises: { name: 'Squat' }, workout_sets: [{ id: `${id}-s`, set_number: 1, reps: 5, weight: 100 }] }],
})

// The initial fetch stays in flight until `finish` is called.
function slowFetch() {
  let finish!: (result: Result) => void
  const pending = new Promise<Result>(resolve => { finish = resolve })
  const fake = fakeClient(call => call.table === 'workouts' && call.steps[0]?.[0] === 'select' ? pending : { data: null, error: null })
  return { fake, finish }
}
const names = (list: Workout[]) => list.map(item => item.name)

describe('useWorkoutStore with Supabase', () => {
  afterEach(cleanup)

  it('keeps a workout saved while the initial fetch is still in flight', async () => {
    const { fake, finish } = slowFetch()
    fake.rpc.mockResolvedValueOnce({ data: 'new-id', error: null })
    const { result } = renderHook(() => useWorkoutStore(fake.client))
    expect(result.current.loading).toBe(true)

    await act(() => result.current.add(workout('local', 'Back Day')))
    // the fetch read the database before the save committed
    await act(async () => finish({ data: [row('old', 'Leg Day')], error: null }))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(names(result.current.workouts)).toEqual(['Back Day', 'Leg Day'])
    expect(result.current.workouts[0].id).toBe('new-id')
  })

  it('does not duplicate a saved workout that the fetch already returned', async () => {
    const { fake, finish } = slowFetch()
    fake.rpc.mockResolvedValueOnce({ data: 'new-id', error: null })
    const { result } = renderHook(() => useWorkoutStore(fake.client))

    await act(() => result.current.add(workout('local', 'Back Day')))
    await act(async () => finish({ data: [row('new-id', 'Back Day'), row('old', 'Leg Day')], error: null }))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(names(result.current.workouts)).toEqual(['Back Day', 'Leg Day'])
  })

  it('keeps a workout deleted during the initial fetch deleted', async () => {
    const { fake, finish } = slowFetch()
    fake.rpc.mockResolvedValueOnce({ data: 'new-id', error: null })
    const { result } = renderHook(() => useWorkoutStore(fake.client))

    await act(() => result.current.add(workout('local', 'Back Day')))
    await act(() => result.current.remove('new-id'))
    await act(async () => finish({ data: [row('new-id', 'Back Day')], error: null }))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.workouts).toEqual([])
  })

  it('keeps writes made during a fetch that fails, and reports the error', async () => {
    const { fake, finish } = slowFetch()
    fake.rpc.mockResolvedValueOnce({ data: 'new-id', error: null })
    const { result } = renderHook(() => useWorkoutStore(fake.client))

    await act(() => result.current.add(workout('local', 'Back Day')))
    await act(async () => finish({ data: null, error: { message: 'network down' } }))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('network down')
    expect(names(result.current.workouts)).toEqual(['Back Day'])
  })

  it('applies writes after loading normally', async () => {
    const fake = fakeClient(call => call.table === 'workouts' ? { data: [row('old', 'Leg Day')], error: null } : { data: null, error: null })
    fake.rpc.mockResolvedValueOnce({ data: 'new-id', error: null })
    const { result } = renderHook(() => useWorkoutStore(fake.client))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(() => result.current.add(workout('local', 'Back Day')))
    await act(() => result.current.update({ ...workout('old', 'Heavy Legs') }))
    expect(names(result.current.workouts)).toEqual(['Back Day', 'Heavy Legs'])
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})

describe('useWorkoutStore in demo mode', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => { cleanup(); localStorage.clear() })

  it('starts from the sample workouts and keeps changes in localStorage', async () => {
    const { result } = renderHook(() => useWorkoutStore(null))
    expect(result.current.loading).toBe(false)
    expect(result.current.workouts).toEqual(seedWorkouts)

    await act(() => result.current.add(workout('local', 'Back Day')))
    await act(() => result.current.remove('demo-2'))
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as Workout[]
    expect(names(saved)).toEqual(['Back Day', 'Push Day', 'Upper Body'])

    act(() => result.current.replaceAll(seedWorkouts))
    expect(result.current.workouts).toEqual(seedWorkouts)
  })
})
