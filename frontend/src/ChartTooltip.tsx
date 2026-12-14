import { useLayoutEffect, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'

type Anchor = { x: number; y: number }
const GAP = 12, EDGE = 4

/**
 * A small card pinned above a chart point. `anchor` returns the point's position relative to
 * the chart container; the card is kept inside the container and flips below the point if
 * there is no room above it.
 */
export function ChartTooltip({ chart, anchor, children }: {
  chart: RefObject<HTMLElement | null>
  anchor: (chart: HTMLElement) => Anchor | null
  children: ReactNode
}) {
  const tipRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const tip = tipRef.current, container = chart.current
    if (!tip || !container) return
    const point = anchor(container)
    if (!point) return
    const width = tip.offsetWidth, height = tip.offsetHeight
    const left = Math.min(Math.max(point.x - width / 2, EDGE), Math.max(EDGE, container.clientWidth - width - EDGE))
    const top = point.y - height - GAP >= 0 ? point.y - height - GAP : point.y + GAP
    tip.style.left = `${left}px`
    tip.style.top = `${top}px`
    tip.style.visibility = 'visible'
  })

  return <div ref={tipRef} className="chart-tip" role="status">{children}</div>
}
