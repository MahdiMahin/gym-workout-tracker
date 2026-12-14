import { useEffect, useMemo, useRef, useState } from 'react'
import { TrendingUp } from 'lucide-react'
import { formatDate } from './data'
import type { Workout } from './data'
import { exerciseOptions, exerciseProgress, progressSummary } from './exerciseStats'
import type { ProgressMetric, ProgressPoint } from './exerciseStats'

const MAX_POINTS = 12
const METRICS: { id: ProgressMetric; label: string }[] = [
  { id: 'weight', label: 'Heaviest set' },
  { id: 'oneRepMax', label: 'Est. 1-rep max' },
]

// The chart is drawn at the panel's real width (measured below), so text keeps its size on phones.
const HEIGHT = 230, LEFT = 46, PAD_RIGHT = 22, TOP = 14, BOTTOM = 190
const DATE_LABEL_WIDTH = 64

const shortDate = (date: string) =>
  new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const lb = (value: number) => `${value.toLocaleString()} lb`
const pointLabel = (point: ProgressPoint, metric: ProgressMetric) => metric === 'weight'
  ? `${formatDate(point.date)}: ${lb(point.weight)} × ${point.reps}`
  : `${formatDate(point.date)}: est. ${lb(point.oneRepMax)} (${lb(point.weight)} × ${point.reps})`

// Evenly spaced point indexes to put a date under, always including the first and last
function labelIndexes(count: number, maxLabels: number): number[] {
  const n = Math.max(1, Math.min(count, maxLabels))
  if (n === 1) return [count - 1]
  return [...new Set(Array.from({ length: n }, (_, i) => Math.round((i * (count - 1)) / (n - 1))))]
}

function useWidth<T extends Element>(fallback: number) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(fallback)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(Math.round(entry.contentRect.width))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

function ProgressLine({ points, metric }: { points: ProgressPoint[]; metric: ProgressMetric }) {
  const [ref, width] = useWidth<HTMLDivElement>(600)
  const RIGHT = width - PAD_RIGHT
  const values = points.map(point => point[metric])
  const high = Math.max(...values), low = Math.min(...values)
  // Pad the range so a flat or tiny change doesn't fill the whole height
  const pad = Math.max((high - low) * 0.15, high * 0.05, 5)
  const min = Math.max(0, low - pad), max = high + pad
  const x = (i: number) => points.length === 1 ? (LEFT + RIGHT) / 2 : LEFT + (i / (points.length - 1)) * (RIGHT - LEFT)
  const y = (value: number) => BOTTOM - ((value - min) / (max - min)) * (BOTTOM - TOP)
  const ticks = [max, (max + min) / 2, min]
  const labelled = labelIndexes(points.length, Math.floor((RIGHT - LEFT) / DATE_LABEL_WIDTH) + 1)
  const anchor = (i: number) => points.length > 1 && i === 0 ? 'start' : points.length > 1 && i === points.length - 1 ? 'end' : 'middle'

  return (
    <div ref={ref} className="progress-chart">
    <svg className="progress-svg" width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={`${METRICS.find(m => m.id === metric)?.label} over the last ${points.length} sessions`}>
      {ticks.map(tick => (
        <g key={tick}>
          <line className="progress-grid" x1={LEFT} x2={RIGHT} y1={y(tick)} y2={y(tick)} />
          <text className="progress-axis" x={LEFT - 8} y={y(tick) + 4} textAnchor="end">{Math.round(tick)}</text>
        </g>
      ))}
      {points.length > 1 && (
        <polyline className="progress-line" points={points.map((point, i) => `${x(i)},${y(point[metric])}`).join(' ')} />
      )}
      <g role="list">
        {points.map((point, i) => (
          <circle key={point.date} role="listitem" aria-label={pointLabel(point, metric)}
            className={i === points.length - 1 ? 'progress-dot latest' : 'progress-dot'}
            cx={x(i)} cy={y(point[metric])} r={i === points.length - 1 ? 6 : 4.5}>
            <title>{pointLabel(point, metric)}</title>
          </circle>
        ))}
      </g>
      {labelled.map(i => (
        <text key={points[i].date} className="progress-axis" x={x(i)} y={BOTTOM + 24} textAnchor={anchor(i)}>{shortDate(points[i].date)}</text>
      ))}
    </svg>
    </div>
  )
}

export function ExerciseProgress({ workouts }: { workouts: Workout[] }) {
  const options = useMemo(() => exerciseOptions(workouts), [workouts])
  const [choice, setChoice] = useState<string | null>(null)
  const [metric, setMetric] = useState<ProgressMetric>('weight')
  // Fall back to the most-trained exercise if the chosen one was deleted
  const selected = options.find(option => option.key === choice) ?? options[0]
  const allPoints = useMemo(() => selected ? exerciseProgress(workouts, selected.key) : [], [workouts, selected])
  const points = allPoints.slice(-MAX_POINTS)
  const summary = progressSummary(allPoints, metric)

  return (
    <section className="panel progress-panel" aria-labelledby="exercise-progress-title">
      <div className="panel-heading">
        <div>
          <h3 id="exercise-progress-title">Progress by exercise</h3>
          <p>Your best set each session, compared over time</p>
        </div>
        {allPoints.length > MAX_POINTS && <span className="period-tag">Last {MAX_POINTS} sessions</span>}
      </div>

      {!selected ? <div className="empty-state">Log a workout to see your progress for each exercise.</div> : <>
        <div className="progress-controls">
          <label className="progress-select">
            <span>Exercise</span>
            <select value={selected.key} onChange={event => setChoice(event.target.value)}>
              {options.map(option => <option key={option.key} value={option.key}>{option.name} ({option.sessions})</option>)}
            </select>
          </label>
          <div className="progress-metric" role="group" aria-label="Measure">
            {METRICS.map(option => (
              <button key={option.id} type="button" aria-pressed={metric === option.id}
                className={metric === option.id ? 'selected' : ''} onClick={() => setMetric(option.id)}>
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {summary && (
          <div className="progress-stats">
            <div><span>Latest</span><strong>{lb(summary.latest)}</strong></div>
            <div><span>Best</span><strong>{lb(summary.best)}</strong></div>
            <div>
              <span>Since first session</span>
              <strong className={summary.change > 0 ? 'up' : summary.change < 0 ? 'down' : ''}>
                {allPoints.length < 2 ? '–' : `${summary.change > 0 ? '+' : ''}${lb(summary.change)}`}
                {allPoints.length >= 2 && summary.percent !== null && <em> ({summary.change > 0 ? '+' : ''}{summary.percent}%)</em>}
              </strong>
            </div>
            <div><span>Sessions</span><strong>{allPoints.length}</strong></div>
          </div>
        )}

        <ProgressLine points={points} metric={metric} />
        {allPoints.length === 1 && (
          <p className="progress-hint"><TrendingUp size={15} /> Log {selected.name} again to see a trend.</p>
        )}
      </>}
    </section>
  )
}
