import { formatDate, workoutSetCount, workoutVolume } from './data'
import type { Workout } from './data'
import { useChartSelection } from './useChartSelection'
import { ChartTooltip } from './ChartTooltip'

const shortDate = (date: string) =>
  new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

// Bar centres relative to the chart's left edge, measured from the laid-out columns
function barCenters(chart: HTMLElement): number[] {
  const left = chart.getBoundingClientRect().left
  return [...chart.querySelectorAll('.bar-column')].map(column => {
    const rect = column.getBoundingClientRect()
    return rect.left - left + rect.width / 2
  })
}

function barTop(chart: HTMLElement, index: number) {
  const bar = chart.querySelectorAll('.bar')[index]
  if (!bar) return null
  const box = chart.getBoundingClientRect(), rect = bar.getBoundingClientRect()
  return { x: rect.left - box.left + rect.width / 2, y: rect.top - box.top }
}

export function VolumeChart({ workouts }: { workouts: Workout[] }) {
  const sorted = [...workouts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7).reverse()
  const values = sorted.map(workoutVolume)
  const max = Math.max(...values, 1)
  const { ref, active, chartProps } = useChartSelection<HTMLDivElement>(
    sorted.length, barCenters, sorted.map(workout => `${workout.id}:${workoutVolume(workout)}`).join())
  const selected = active === null ? null : sorted[active]

  return <div className="chart chart-interactive" {...(sorted.length ? chartProps : {})}
    aria-label={sorted.length ? 'Training volume chart. Tap or hold a bar, or use the arrow keys, to see its details.' : undefined}>
    <div className="chart-grid"><span>{Math.round(max).toLocaleString()}</span><span>{Math.round(max/2).toLocaleString()}</span><span>0</span></div>
    <div className={active === null ? 'bars' : 'bars has-selection'}>
    {sorted.length === 0 ? <div className="empty-chart">Log a workout to see your volume trend.</div> : sorted.map((workout, i) =>
      <div className="bar-column" key={workout.id} data-index={i} role="img" aria-label={`${workout.name}, ${formatDate(workout.date)}, ${values[i].toLocaleString()} lb`}>
        <div className={['bar', i === sorted.length - 1 && 'active', i === active && 'selected'].filter(Boolean).join(' ')} style={{height: `${(values[i] / max) * 100}%`}}/>
        <span>{shortDate(workout.date)}</span>
      </div>)}
    </div>
    {selected && active !== null && (
      <ChartTooltip chart={ref} anchor={chart => barTop(chart, active)}>
        <span>{formatDate(selected.date)}</span>
        <strong>{values[active].toLocaleString()} lb</strong>
        <span className="chart-tip-name">{selected.name}</span>
        <span>{plural(workoutSetCount(selected), 'set')} · {plural(selected.exercises.length, 'exercise')} · {selected.duration} min</span>
      </ChartTooltip>
    )}
  </div>
}
