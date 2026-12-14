import { describe, expect, it } from 'vitest'
import type { Workout } from '../data'
import { fakeClient, stepsOf } from '../test/fakeSupabase'
import {
  WORKOUT_SELECT, deleteWorkout, errorMessage, fetchExerciseNames, fetchWorkouts,
  rowToWorkout, saveWorkout, updateProfile, updateWorkout, workoutToPayload,
} from './workoutsApi'
import type { WorkoutRow } from './workoutsApi'

const row: WorkoutRow = {
  id: 'w1', name: 'Push Day', workout_date: '2026-12-01', duration_minutes: 60, notes: null,
  workout_exercises: [
    { id: 'we2', position: 2, exercises: { name: 'Lateral Raises' }, workout_sets: [{ id: 's3', set_number: 1, reps: 12, weight: '20.00' }] },
    { id: 'we1', position: 1, exercises: { name: 'Bench Press' }, workout_sets: [
      { id: 's2', set_number: 2, reps: 6, weight: 145 },
      { id: 's1', set_number: 1, reps: 8, weight: '135.50' },
    ] },
  ],
}

const workout: Workout = {
  id: 'local-id', name: '  Leg Day ', date: '2026-12-02', duration: 45, notes: ' felt good ',
  exercises: [{ id: 'e1', name: ' Squat ', sets: [{ id: 's1', reps: 5, weight: 225 }] }],
}

describe('rowToWorkout', () => {
  it('orders exercises and sets and turns numeric strings into numbers', () => {
    expect(rowToWorkout(row)).toEqual({
      id: 'w1', name: 'Push Day', date: '2026-12-01', duration: 60,
      exercises: [
        { id: 'we1', name: 'Bench Press', sets: [{ id: 's1', reps: 8, weight: 135.5 }, { id: 's2', reps: 6, weight: 145 }] },
        { id: 'we2', name: 'Lateral Raises', sets: [{ id: 's3', reps: 12, weight: 20 }] },
      ],
    })
  })

  it('keeps notes and tolerates missing children', () => {
    const workout = rowToWorkout({ ...row, notes: 'Easy', workout_exercises: [
      { id: 'x', position: 1, exercises: null, workout_sets: null },
    ] })
    expect(workout.notes).toBe('Easy')
    expect(workout.exercises).toEqual([{ id: 'x', name: 'Unknown exercise', sets: [] }])
    expect(rowToWorkout({ ...row, workout_exercises: null }).exercises).toEqual([])
  })
})

describe('workoutToPayload', () => {
  it('sends trimmed names and only reps and weight for each set', () => {
    expect(workoutToPayload(workout)).toEqual({
      name: 'Leg Day', date: '2026-12-02', duration: 45, notes: 'felt good',
      exercises: [{ name: 'Squat', sets: [{ reps: 5, weight: 225 }] }],
    })
    expect(workoutToPayload({ ...workout, notes: undefined }).notes).toBe('')
  })
})

describe('errorMessage', () => {
  it('reads the message of Supabase errors and Errors', () => {
    expect(errorMessage({ message: 'permission denied' })).toBe('permission denied')
    expect(errorMessage(new Error('offline'))).toBe('offline')
    expect(errorMessage(null)).toBe('Something went wrong. Try again.')
    expect(errorMessage({ message: '' })).toBe('Something went wrong. Try again.')
  })
})

describe('fetchWorkouts', () => {
  it('loads workouts with their exercises and sets, newest first', async () => {
    const fake = fakeClient(() => ({ data: [row], error: null }))
    const workouts = await fetchWorkouts(fake.client)
    expect(workouts.map(w => w.id)).toEqual(['w1'])
    expect(fake.calls[0].table).toBe('workouts')
    expect(fake.calls[0].steps).toEqual([
      ['select', WORKOUT_SELECT],
      ['order', 'workout_date', { ascending: false }],
      ['order', 'created_at', { ascending: false }],
    ])
  })

  it('returns an empty list for a new user and throws database errors', async () => {
    expect(await fetchWorkouts(fakeClient(() => ({ data: null, error: null })).client)).toEqual([])
    await expect(fetchWorkouts(fakeClient(() => ({ data: null, error: { message: 'boom' } })).client)).rejects.toEqual({ message: 'boom' })
  })
})

describe('workout writes', () => {
  it('saves through the save_workout RPC and returns the new id', async () => {
    const fake = fakeClient()
    fake.rpc.mockResolvedValueOnce({ data: 'new-id', error: null })
    expect(await saveWorkout(fake.client, workout)).toBe('new-id')
    expect(fake.rpc).toHaveBeenCalledWith('save_workout', { payload: workoutToPayload(workout) })
  })

  it('reports a failed save', async () => {
    const fake = fakeClient()
    fake.rpc.mockResolvedValueOnce({ data: null, error: { message: 'exercise 1 has no sets' } })
    await expect(saveWorkout(fake.client, workout)).rejects.toEqual({ message: 'exercise 1 has no sets' })
    fake.rpc.mockResolvedValueOnce({ data: null, error: null })
    await expect(saveWorkout(fake.client, workout)).rejects.toThrow('Workout was not saved')
  })

  it('updates through the update_workout RPC', async () => {
    const fake = fakeClient()
    await updateWorkout(fake.client, workout)
    expect(fake.rpc).toHaveBeenCalledWith('update_workout', { p_workout_id: 'local-id', payload: workoutToPayload(workout) })
    fake.rpc.mockResolvedValueOnce({ data: null, error: { message: 'workout x not found' } })
    await expect(updateWorkout(fake.client, workout)).rejects.toEqual({ message: 'workout x not found' })
  })

  it('deletes the workout row by id', async () => {
    const fake = fakeClient(() => ({ data: null, error: null }))
    await deleteWorkout(fake.client, 'w1')
    expect(fake.calls[0].table).toBe('workouts')
    expect(fake.calls[0].steps).toEqual([['delete'], ['eq', 'id', 'w1']])
    await expect(deleteWorkout(fakeClient(() => ({ data: null, error: { message: 'no' } })).client, 'w1')).rejects.toEqual({ message: 'no' })
  })
})

describe('fetchExerciseNames', () => {
  it('returns unique names from the exercise library', async () => {
    const fake = fakeClient(() => ({ data: [{ name: 'Bench Press' }, { name: 'Bench Press' }, { name: 'Squat' }], error: null }))
    expect(await fetchExerciseNames(fake.client)).toEqual(['Bench Press', 'Squat'])
    expect(fake.calls[0].table).toBe('exercises')
    await expect(fetchExerciseNames(fakeClient(() => ({ data: null, error: { message: 'x' } })).client)).rejects.toEqual({ message: 'x' })
  })
})

describe('updateProfile', () => {
  it('trims the fields, stores blanks as null and returns the saved row', async () => {
    const saved = { id: 'u1', display_name: 'Dom', username: 'dom', bio: null, experience_level: 'advanced' }
    const fake = fakeClient(() => ({ data: saved, error: null }))
    expect(await updateProfile(fake.client, 'u1', { display_name: ' Dom ', bio: '  ', experience_level: 'advanced' })).toEqual(saved)
    expect(fake.calls[0].table).toBe('profiles')
    expect(fake.calls[0].steps[0]).toEqual(['update', { display_name: 'Dom', bio: null, experience_level: 'advanced' }])
    expect(stepsOf(fake.calls[0])).toEqual(['update', 'eq', 'select', 'single'])
  })

  it('throws when the update is rejected', async () => {
    const fake = fakeClient(() => ({ data: null, error: { message: 'violates check constraint' } }))
    await expect(updateProfile(fake.client, 'u1', { display_name: null, bio: null, experience_level: null }))
      .rejects.toEqual({ message: 'violates check constraint' })
  })
})
