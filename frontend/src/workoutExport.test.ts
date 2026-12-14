
import { describe, expect, it } from 'vitest'
import { workoutsToCSV } from './workoutExport'
import type { Workout } from './data'

const workout: Workout = {
    id: 'w1',
    name: 'Push Day',
    date: '2026-12-13',
    duration: 45,
    exercises: [
        {
            id: 'e1',
            name: 'Bench Press',
            sets: [
                { id: 's1', reps: 8, weight: 135 },
                { id: 's2', reps: 10, weight: 115 }
            ]
        }
    ]
}

describe('Workout CSV export', () => {
    it('includes the CSV headers', () => {
        expect(workoutsToCSV([])).toBe(
            'Date,Workout,Duration (minutes),Exercise,Set,Reps,Weight (lb)'
        )
    })

    it('exports correct workout information', () => {
        const csv = workoutsToCSV([workout])

        expect(csv).toContain(
            '"2026-12-13","Push Day","45","Bench Press",1,8,135'
        )
    })

    it('exports every exercise set', () => {
        const csv = workoutsToCSV([workout])

        expect(csv).toContain(
            '"2026-12-13","Push Day","45","Bench Press",2,10,115'
        )

        expect(csv.split('\r\n')).toHaveLength(3)
    })

    it('handles commas in workout names', () => {
        const csv = workoutsToCSV([
            { ...workout, name: 'Push, Pull' }
        ])

        expect(csv).toContain('"Push, Pull"')
    })

    it('escapes quotation marks correctly', () => {
        const csv = workoutsToCSV([
            { ...workout, name: 'My "Heavy" Workout' }
        ])

        expect(csv).toContain('"My ""Heavy"" Workout"')
    })

    it('prevents spreadsheet formula injection', () => {
        const csv = workoutsToCSV([
            { ...workout, name: '=1+1' }
        ])

        expect(csv).toContain(`"'=1+1"`)
    })

    it('handles workouts without exercises', () => {
        const csv = workoutsToCSV([
            { ...workout, exercises: [] }
        ])

        expect(csv).toContain(
            '"2026-12-13","Push Day","45",,,,'
        )
    })

    it('exports multiple workouts', () => {
        const csv = workoutsToCSV([
            workout,
            { ...workout, id: 'w2', name: 'Pull Day' }
        ])

        expect(csv).toContain('Push Day')
        expect(csv).toContain('Pull Day')
        expect(csv.split('\r\n')).toHaveLength(5)
    })
})
