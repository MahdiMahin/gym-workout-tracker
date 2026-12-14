import type { Workout } from './data'

export type ExerciseOption = { key: string; name: string; sessions: number }
export type ProgressPoint = { date: string; weight: number; reps: number; oneRepMax: number }
export type ProgressMetric = 'weight' | 'oneRepMax'

const keyOf = (name: string) => name.trim().toLowerCase()
const validSet = (reps: number, weight: number) =>
  Number.isFinite(reps) && reps > 0 && Number.isFinite(weight) && weight >= 0

// Epley estimate, the same formula as the personal_records view in Supabase.
export function estimateOneRepMax(weight: number, reps: number): number {
  const estimate = reps === 1 ? weight : weight * (1 + reps / 30)
  return Math.round(estimate * 10) / 10
}

// Exercises the user has logged, most-trained first. Names match case-insensitively.
export function exerciseOptions(workouts: Workout[]): ExerciseOption[] {
  const byKey = new Map<string, { name: string; dates: Set<string> }>()
  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      if (!exercise.name.trim() || !exercise.sets.some(set => validSet(set.reps, set.weight))) continue
      const key = keyOf(exercise.name)
      const entry = byKey.get(key) ?? { name: exercise.name.trim(), dates: new Set<string>() }
      entry.dates.add(workout.date)
      byKey.set(key, entry)
    }
  }
  return [...byKey.entries()]
    .map(([key, { name, dates }]) => ({ key, name, sessions: dates.size }))
    .sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name))
}

// One point per training day, oldest first: the heaviest set (ties go to more reps)
// and the best estimated one-rep max from any set that day.
export function exerciseProgress(workouts: Workout[], exerciseKey: string): ProgressPoint[] {
  const byDate = new Map<string, ProgressPoint>()
  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      if (keyOf(exercise.name) !== exerciseKey) continue
      for (const set of exercise.sets) {
        if (!validSet(set.reps, set.weight)) continue
        const point = byDate.get(workout.date)
        const oneRepMax = estimateOneRepMax(set.weight, set.reps)
        if (!point) {
          byDate.set(workout.date, { date: workout.date, weight: set.weight, reps: set.reps, oneRepMax })
          continue
        }
        if (set.weight > point.weight || (set.weight === point.weight && set.reps > point.reps)) {
          point.weight = set.weight
          point.reps = set.reps
        }
        point.oneRepMax = Math.max(point.oneRepMax, oneRepMax)
      }
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export type ProgressSummary = { latest: number; best: number; change: number; percent: number | null }

export function progressSummary(points: ProgressPoint[], metric: ProgressMetric): ProgressSummary | null {
  if (points.length === 0) return null
  const values = points.map(point => point[metric])
  const first = values[0]
  const latest = values[values.length - 1]
  const change = Math.round((latest - first) * 10) / 10
  return {
    latest,
    best: Math.max(...values),
    change,
    percent: first > 0 ? Math.round((change / first) * 1000) / 10 : null,
  }
}
