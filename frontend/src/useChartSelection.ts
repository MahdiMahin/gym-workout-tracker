import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'

// A press longer than this, or one that slides, is a "hold": the tooltip shows while the
// finger is down and clears on release. A quick tap keeps it open until you tap elsewhere.
const HOLD_MS = 350
const MOVE_PX = 8

type Press = { id: number; x: number; y: number; time: number; prev: number | null; moved: boolean }

/**
 * Which point of a chart is selected, from touch, mouse or keyboard.
 * `centers` gives each point's x position relative to the chart's left edge, so a press
 * anywhere on the chart picks the nearest point. Elements with `data-index` win when hit directly.
 * The selection clears whenever `resetKey` changes (different data on the chart).
 */
export function useChartSelection<T extends HTMLElement>(count: number, centers: (chart: T) => number[], resetKey: string) {
  const ref = useRef<T>(null)
  const press = useRef<Press | null>(null)
  const [active, setActive] = useState<number | null>(null)
  const [pinned, setPinned] = useState(false)
  const [key, setKey] = useState(resetKey)

  if (key !== resetKey) {
    setKey(resetKey)
    setActive(null)
    setPinned(false)
  }

  const clear = () => {
    press.current = null
    setActive(null)
    setPinned(false)
  }

  // A tapped-open tooltip closes when the next tap lands outside the chart
  useEffect(() => {
    if (!pinned) return
    const onPointerDown = (event: Event) => {
      if (!ref.current?.contains(event.target as Node)) {
        setActive(null)
        setPinned(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [pinned])

  const indexAt = (event: PointerEvent<T>): number | null => {
    const chart = ref.current
    if (!chart || count === 0) return null
    const hit = (event.target as Element).closest?.('[data-index]')
    if (hit && chart.contains(hit)) return Number(hit.getAttribute('data-index'))
    const local = event.clientX - chart.getBoundingClientRect().left
    const xs = centers(chart)
    if (xs.length === 0) return null
    let best = 0
    xs.forEach((x, i) => { if (Math.abs(x - local) < Math.abs(xs[best] - local)) best = i })
    return best
  }

  const onPointerDown = (event: PointerEvent<T>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const index = indexAt(event)
    if (index === null) return
    // Keep getting moves while the finger slides across the chart
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* unsupported */ }
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, time: Date.now(), prev: pinned ? active : null, moved: false }
    setActive(index)
    setPinned(false)
  }

  const onPointerMove = (event: PointerEvent<T>) => {
    const current = press.current
    if (current && current.id === event.pointerId) {
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > MOVE_PX) current.moved = true
      if (current.moved) {
        const index = indexAt(event)
        if (index !== null) setActive(index)
      }
    } else if (!current && event.pointerType === 'mouse' && !pinned) {
      setActive(indexAt(event))
    }
  }

  const onPointerUp = (event: PointerEvent<T>) => {
    const current = press.current
    if (!current || current.id !== event.pointerId) return
    press.current = null
    const held = current.moved || Date.now() - current.time >= HOLD_MS
    // Releasing a hold clears it; tapping the point that was already open closes it
    if (held || current.prev === active) {
      setActive(null)
      setPinned(false)
    } else {
      setPinned(true)
    }
  }

  // The browser took over the touch to scroll the page
  const onPointerCancel = (event: PointerEvent<T>) => {
    if (press.current?.id === event.pointerId) clear()
  }

  const onPointerLeave = (event: PointerEvent<T>) => {
    if (event.pointerType === 'mouse' && !press.current && !pinned) setActive(null)
  }

  const onKeyDown = (event: KeyboardEvent<T>) => {
    if (count === 0) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const step = event.key === 'ArrowRight' ? 1 : -1
      setActive(current => current === null || current >= count
        ? (step > 0 ? 0 : count - 1)
        : Math.min(count - 1, Math.max(0, current + step)))
      setPinned(true)
    } else if (event.key === 'Escape') {
      clear()
    }
  }

  return {
    ref,
    active: active !== null && active < count ? active : null,
    chartProps: {
      ref,
      tabIndex: 0,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onPointerLeave,
      onKeyDown,
      onBlur: clear,
      // Stops the iPhone long-press menu from opening over the chart
      onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
    },
  }
}
