import type { SupabaseClient } from '@supabase/supabase-js'
import type { Workout } from '../data'
import type { Profile, ProfilePatch } from './auth-context'

// Data access for a signed-in user. Every query runs with the user's session,
// so Row Level Security limits it to their own rows (and the global exercise library).

// One request returns each workout with its exercises (and their library names) and sets.
export const WORKOUT_SELECT =
  'id, name, workout_date, duration_minutes, notes, ' +
  'workout_exercises(id, position, exercises(name), workout_sets(id, set_number, reps, weight))'

export const PROFILE_SELECT = 'id, display_name, username, bio, experience_level'

type SetRow = { id: string; set_number: number; reps: number; weight: number | string }
type ExerciseRow = { id: string; position: number; exercises: { name: string } | null; workout_sets: SetRow[] | null }
export type WorkoutRow = {
  id: string
  name: string
  workout_date: string
  duration_minutes: number
  notes: string | null
  workout_exercises: ExerciseRow[] | null
}

// Supabase errors are plain objects with a message, not Error instances.
export function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' && error.message) {
    return error.message
  }
  return 'Something went wrong. Try again.'
}

// Database row (workouts + children) -> the Workout shape the UI already uses.
export function rowToWorkout(row: WorkoutRow): Workout {
  const exercises = [...(row.workout_exercises ?? [])]
    .sort((a, b) => a.position - b.position)
    .map(exercise => ({
      id: exercise.id,
      name: exercise.exercises?.name ?? 'Unknown exercise',
      sets: [...(exercise.workout_sets ?? [])]
        .sort((a, b) => a.set_number - b.set_number)
        // numeric columns can arrive as strings; the charts need numbers
        .map(set => ({ id: set.id, reps: Number(set.reps), weight: Number(set.weight) })),
    }))
  const workout: Workout = {
    id: row.id,
    name: row.name,
    date: row.workout_date,
    duration: row.duration_minutes,
    exercises,
  }
  if (row.notes) workout.notes = row.notes
  return workout
}

// Workout -> payload for the save_workout / update_workout RPCs.
// Exercises are sent by name; the database matches them to the library
// (or creates a custom exercise for this user).
export function workoutToPayload(workout: Workout) {
  return {
    name: workout.name.trim(),
    date: workout.date,
    duration: workout.duration,
    notes: workout.notes?.trim() ?? '',
    exercises: workout.exercises.map(exercise => ({
      name: exercise.name.trim(),
      sets: exercise.sets.map(set => ({ reps: set.reps, weight: set.weight })),
    })),
  }
}

// All of the user's workouts, newest first.
export async function fetchWorkouts(client: SupabaseClient): Promise<Workout[]> {
  const { data, error } = await client
    .from('workouts')
    .select(WORKOUT_SELECT)
    .order('workout_date', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return ((data ?? []) as unknown as WorkoutRow[]).map(rowToWorkout)
}

// Saves a new workout with its exercises and sets in one transaction; returns its id.
export async function saveWorkout(client: SupabaseClient, workout: Workout): Promise<string> {
  const { data, error } = await client.rpc('save_workout', { payload: workoutToPayload(workout) })
  if (error) throw error
  if (typeof data !== 'string') throw new Error('Workout was not saved. Try again.')
  return data
}

// Replaces a logged workout's details, exercises and sets in one transaction.
export async function updateWorkout(client: SupabaseClient, workout: Workout): Promise<void> {
  const { error } = await client.rpc('update_workout', { p_workout_id: workout.id, payload: workoutToPayload(workout) })
  if (error) throw error
}

// Deletes a workout; its exercises and sets are removed by the database (on delete cascade).
export async function deleteWorkout(client: SupabaseClient, workoutId: string): Promise<void> {
  const { error } = await client.from('workouts').delete().eq('id', workoutId)
  if (error) throw error
}

// Exercise names the user can pick: the global library plus their own custom exercises.
export async function fetchExerciseNames(client: SupabaseClient): Promise<string[]> {
  const { data, error } = await client.from('exercises').select('name').order('name')
  if (error) throw error
  const names = ((data ?? []) as { name: string }[]).map(row => row.name)
  return [...new Set(names)]
}

// Updates the editable profile fields and returns the saved row.
export async function updateProfile(client: SupabaseClient, userId: string, patch: ProfilePatch): Promise<Profile> {
  const { data, error } = await client
    .from('profiles')
    .update({
      display_name: patch.display_name?.trim() || null,
      bio: patch.bio?.trim() || null,
      experience_level: patch.experience_level || null,
    })
    .eq('id', userId)
    .select(PROFILE_SELECT)
    .single()
  if (error) throw error
  return data as Profile
}
