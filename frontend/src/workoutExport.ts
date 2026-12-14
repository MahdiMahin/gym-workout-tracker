
import type { Workout } from './data'

function csvCell(value: string | number): string {
    let text = String(value)

    // Prevent spreadsheet formula injection.
    if (typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text)) {
        text = "'" + text
    }

    return `"${text.replace(/"/g, '""')}"`
}

export function workoutsToCSV(workouts: Workout[]): string {
    const rows = [
        'Date,Workout,Duration (minutes),Exercise,Set,Reps,Weight (lb)'
    ]

    for (const workout of workouts) {
        const base = [
            csvCell(workout.date),
            csvCell(workout.name),
            csvCell(workout.duration)
        ].join(',')

        if (workout.exercises.length === 0) {
            rows.push(`${base},,,,`)
            continue
        }

        for (const exercise of workout.exercises) {
            const exerciseName = csvCell(exercise.name)

            if (exercise.sets.length === 0) {
                rows.push(`${base},${exerciseName},,,`)
                continue
            }

            for (let i = 0; i < exercise.sets.length; i++) {
                const set = exercise.sets[i]

                rows.push(
                    `${base},${exerciseName},${i + 1},${set.reps},${set.weight}`
                )
            }
        }
    }

    return rows.join('\r\n')
}

export function downloadWorkoutCSV(workouts: Workout[]): void {
    if (workouts.length === 0) return

    const csv = workoutsToCSV(workouts)
    const blob = new Blob(['\uFEFF', csv], {
        type: 'text/csv;charset=utf-8;'
    })

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = 'workout-history.csv'

    document.body.appendChild(link)
    link.click()
    link.remove()

    setTimeout(() => URL.revokeObjectURL(url), 1000)
}
