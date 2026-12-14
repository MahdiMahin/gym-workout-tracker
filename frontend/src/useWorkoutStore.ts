import { useCallback, useEffect, useRef, useState } from 'react'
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

type Change = (list: Workout[]) => Workout[]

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
  // Writes made while the first fetch is in flight. Its result may predate them,
  // so they are replayed on top of it instead of being overwritten.
  const loadingRef = useRef(Boolean(client))
  const changesDuringLoad = useRef<Change[]>([])

  const apply = useCallback((change: Change) => {
    if (loadingRef.current) changesDuringLoad.current.push(change)
    setWorkouts(change)
  }, [])

  useEffect(() => {
    if (!client) localStorage.setItem(STORAGE_KEY, JSON.stringify(workouts))
  }, [client, workouts])

  useEffect(() => {
    if (!client) return
    let active = true
    loadingRef.current = true
    changesDuringLoad.current = []
    setLoading(true)
    fetchWorkouts(client)
      .then(list => {
        if (!active) return
        setWorkouts(changesDuringLoad.current.reduce((current, change) => change(current), list))
        setError('')
      })
      // On failure the state already holds every write made meanwhile
      .catch(caught => { if (active) setError(errorMessage(caught)) })
      .finally(() => {
        if (!active) return
        loadingRef.current = false
        changesDuringLoad.current = []
        setLoading(false)
      })
    return () => { active = false }
  }, [client])

  // Each write goes to Supabase first; local state changes only once it succeeded.
  // The changes are idempotent, so a fetch that already includes a write is safe.
  const add = useCallback(async (workout: Workout) => {
    const saved = client ? { ...workout, id: await saveWorkout(client, workout) } : workout
    apply(list => [saved, ...list.filter(item => item.id !== saved.id)])
  }, [client, apply])

  const update = useCallback(async (workout: Workout) => {
    if (client) await updateWorkout(client, workout)
    apply(list => list.map(item => item.id === workout.id ? workout : item))
  }, [client, apply])

  const remove = useCallback(async (id: string) => {
    if (client) await deleteWorkout(client, id)
    apply(list => list.filter(item => item.id !== id))
  }, [client, apply])

  // Demo mode only: "Reset demo" puts the sample workouts back.
  const replaceAll = useCallback((next: Workout[]) => { if (!client) setWorkouts(next) }, [client])

  return { workouts, loading, error, add, update, remove, replaceAll }
}
