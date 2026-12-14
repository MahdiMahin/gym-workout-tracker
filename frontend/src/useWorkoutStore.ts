import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { seedWorkouts } from './data'
import type { Workout } from './data'
import { deleteWorkout, errorMessage, fetchWorkouts, saveWorkout, updateWorkout } from './lib/workoutsApi'

// Demo mode (no Supabase configured) keeps workouts in this browser.
export const STORAGE_KEY = 'gwt_demo_workouts_v1'

export function loadLocalWorkouts(): Workout[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return seedWorkouts
    const parsed: unknown = JSON.parse(saved)
    return Array.isArray(parsed) ? parsed as Workout[] : seedWorkouts
  } catch {
    return seedWorkouts
  }
}

export type WorkoutStore = {
  workouts: Workout[]
  loading: boolean
  error: string
  add: (workout: Workout) => Promise<void>
  update: (workout: Workout) => Promise<void>
  remove: (id: string) => Promise<void>
  replaceAll: (workouts: Workout[]) => void
}

// With a client: the signed-in user's workouts in Supabase (no sample data).
// Without one: the local demo, stored in localStorage.
export function useWorkoutStore(client: SupabaseClient | null): WorkoutStore {
  const [workouts, setWorkouts] = useState<Workout[]>(() => client ? [] : loadLocalWorkouts())
  const [loading, setLoading] = useState(Boolean(client))
  const [error, setError] = useState('')

  useEffect(() => {
    if (!client) localStorage.setItem(STORAGE_KEY, JSON.stringify(workouts))
  }, [client, workouts])

  useEffect(() => {
    if (!client) return
    let active = true
    setLoading(true)
    fetchWorkouts(client)
      .then(list => { if (active) { setWorkouts(list); setError('') } })
      .catch(caught => { if (active) setError(errorMessage(caught)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [client])

  // Each write goes to Supabase first; local state changes only once it succeeded.
  const add = useCallback(async (workout: Workout) => {
    const saved = client ? { ...workout, id: await saveWorkout(client, workout) } : workout
    setWorkouts(previous => [saved, ...previous])
  }, [client])

  const update = useCallback(async (workout: Workout) => {
    if (client) await updateWorkout(client, workout)
    setWorkouts(previous => previous.map(item => item.id === workout.id ? workout : item))
  }, [client])

  const remove = useCallback(async (id: string) => {
    if (client) await deleteWorkout(client, id)
    setWorkouts(previous => previous.filter(item => item.id !== id))
  }, [client])

  // Demo mode only: "Reset demo" puts the sample workouts back.
  const replaceAll = useCallback((next: Workout[]) => { if (!client) setWorkouts(next) }, [client])

  return { workouts, loading, error, add, update, remove, replaceAll }
}
