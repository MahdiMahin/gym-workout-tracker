import { describe, expect, it } from 'vitest'
import { estimateOneRepMax, exerciseOptions, exerciseProgress, progressSummary } from './exerciseStats'
import type { Workout } from './data'

const session = (id: string, date: string, exercises: [string, [number, number][]][]): Workout => ({
  id, name: 'Session', date, duration: 45,
  exercises: exercises.map(([name, sets], i) => ({
    id: `${id}-${i}`, name, sets: sets.map(([reps, weight], j) => ({ id: `${id}-${i}-${j}`, reps, weight })),
  })),
})

const workouts = [
  session('a', '2026-11-03', [['Bench Press', [[8, 130], [8, 130]]], ['Squat', [[5, 185]]]]),
  session('b', '2026-11-07', [['bench press', [[8, 135], [6, 145]]]]),
  session('c', '2026-11-10', [['Bench Press ', [[10, 135]]], ['Squat', [[5, 195]]]]),
]

describe('estimateOneRepMax', () => {
  it('uses the Epley formula and leaves single reps as they are', () => {
    expect(estimateOneRepMax(100, 10)).toBe(133.3)
    expect(estimateOneRepMax(225, 1)).toBe(225)
    expect(estimateOneRepMax(0, 12)).toBe(0)
  })
})

describe('exerciseOptions', () => {
  it('lists exercises most-trained first and matches names case-insensitively', () => {
    expect(exerciseOptions(workouts)).toEqual([
      { key: 'bench press', name: 'Bench Press', sessions: 3 },
      { key: 'squat', name: 'Squat', sessions: 2 },
    ])
  })

  it('skips exercises with no valid sets', () => {
    expect(exerciseOptions([session('x', '2026-11-01', [['Deadlift', [[0, 225], [Number.NaN, 200]]]])])).toEqual([])
  })

  it('counts two sessions on the same day once', () => {
    const sameDay = [session('a', '2026-11-03', [['Squat', [[5, 185]]]]), session('b', '2026-11-03', [['Squat', [[5, 195]]]])]
    expect(exerciseOptions(sameDay)[0].sessions).toBe(1)
  })
})

describe('exerciseProgress', () => {
  it('gives one point per day, oldest first, with the heaviest set', () => {
    expect(exerciseProgress(workouts, 'bench press')).toEqual([
      { date: '2026-11-03', weight: 130, reps: 8, oneRepMax: 164.7 },
      { date: '2026-11-07', weight: 145, reps: 6, oneRepMax: 174 },
      { date: '2026-11-10', weight: 135, reps: 10, oneRepMax: 180 },
    ])
  })

  it('takes the best estimated max from any set, not only the heaviest one', () => {
    // 145 x 6 is the heaviest set (est. 174), but 115 x 20 estimates higher (191.7)
    const points = exerciseProgress([session('a', '2026-11-03', [['Bench Press', [[6, 145], [20, 115]]]])], 'bench press')
    expect(points[0]).toMatchObject({ weight: 145, reps: 6, oneRepMax: 191.7 })
  })

  it('breaks weight ties with more reps and merges same-day sessions', () => {
    const sameDay = [session('a', '2026-11-03', [['Squat', [[5, 185]]]]), session('b', '2026-11-03', [['Squat', [[7, 185]]]])]
    expect(exerciseProgress(sameDay, 'squat')).toEqual([{ date: '2026-11-03', weight: 185, reps: 7, oneRepMax: 228.2 }])
  })

  it('returns nothing for an exercise that was never logged', () => {
    expect(exerciseProgress(workouts, 'deadlift')).toEqual([])
  })
})

describe('progressSummary', () => {
  const points = exerciseProgress(workouts, 'bench press')

  it('reports latest, best and change since the first session', () => {
    expect(progressSummary(points, 'weight')).toEqual({ latest: 135, best: 145, change: 5, percent: 3.8 })
    expect(progressSummary(points, 'oneRepMax')).toEqual({ latest: 180, best: 180, change: 15.3, percent: 9.3 })
  })

  it('has no percentage when the first value is zero, and nothing for no data', () => {
    expect(progressSummary([{ date: '2026-11-01', weight: 0, reps: 10, oneRepMax: 0 }], 'weight')?.percent).toBeNull()
    expect(progressSummary([], 'weight')).toBeNull()
  })
})
