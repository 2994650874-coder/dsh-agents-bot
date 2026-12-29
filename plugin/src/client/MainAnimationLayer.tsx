/** Parent geometry and input stay local; only allowlisted drawing data crosses the frame boundary. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { IsolatedGrid } from './IsolatedGrid'
import { ACTIVITY, createOpaqueIds, displayRows } from '../isolation/protocol.mjs'
import { officialStateForActivity } from '../official/catalog'
import type { AvatarLook } from './look'

type Point = { x: number; y: number }
let anchor: Point | null = null
let owner: HTMLElement | null = null
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const publish = (next: Point | null) => {
  if (anchor?.x === next?.x && anchor?.y === next?.y) return
  anchor = next
  for (const listener of listeners) listener()
}

/** Empty 96px layout anchor. It never renders or ticks an animation in the parent. */
export function ShutdownAnchor() {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    owner = element
    const measure = () => {
      if (owner !== element) return
      const box = element.getBoundingClientRect()
      const body = element.closest('.davf-body')?.getBoundingClientRect()
      // A full-window canvas cannot inherit the sidebar's CSS clipping. Suppress a
      // clipped anchor so the drawing never leaks over its header or controls.
      const visible = element.getClientRects().length > 0 && box.width > 0 && box.height > 0 && box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight &&
        (!body || box.left >= body.left && box.right <= body.right && box.top >= body.top && box.bottom <= body.bottom)
      publish(visible ? { x: box.left, y: box.top } : null)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    if (element.parentElement) observer.observe(element.parentElement)
    const intersection = new IntersectionObserver(measure)
    intersection.observe(element)
    window.addEventListener('resize', measure)
    document.addEventListener('scroll', measure, true)
    measure()
    return () => {
      observer.disconnect(); intersection.disconnect()
      window.removeEventListener('resize', measure)
      document.removeEventListener('scroll', measure, true)
      if (owner === element) { owner = null; publish(null) }
    }
  }, [])
  return <span ref={ref} className="davf-g2-shutdown" aria-hidden="true" />
}

type Drawing = Point & { look: AvatarLook }
const rotation = Object.fromEntries(ACTIVITY.map(activity => [activity, [{ state: officialStateForActivity(activity), plays: 1 }]]))
export function MainAnimationLayer({ primary, secondary, reaction, sessionKey, activity, dragging, notifying, fps, reduced }: {
  primary: Drawing; secondary?: Drawing; reaction?: string; sessionKey: string; activity: string; dragging: boolean; notifying: boolean; fps: number; reduced: boolean
}) {
  const shutdown = useSyncExternalStore(subscribe, () => anchor, () => null)
  const aliases = useRef(createOpaqueIds())
  const [generation, setGeneration] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const retry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const delay = useRef(1000)
  useEffect(() => () => { clearTimeout(retry.current); aliases.current.clear() }, [])
  const unavailable = useCallback((reason: string) => {
    setError(reason)
    clearTimeout(retry.current)
    retry.current = setTimeout(() => setGeneration(value => value + 1), delay.current)
    delay.current = Math.min(30000, delay.current * 2)
  }, [])
  const connected = useCallback(() => { delay.current = 1000; setError(null) }, [])
  const snapshot = useMemo(() => {
    const drawings = [
      { ...primary, key: sessionKey, activity, state: reaction ?? 'idle', useActivity: !reaction, dragging, follow: !reduced },
      ...(secondary ? [{ ...secondary, key: 'message', activity: 'idle', state: notifying ? 'notifying' : 'idle', useActivity: false, dragging: false, follow: !reduced }] : []),
      ...(secondary && shutdown ? [{ ...shutdown, look: { ...primary.look, size: 96 }, key: 'shutdown', activity: 'idle', state: 'powering-down', useActivity: false, dragging: false, follow: false }] : [])
    ]
    const rows = displayRows(drawings.map(drawing => ({ id: drawing.key, activity: drawing.activity, changedAt: 0, isChild: false, childCount: 0, pose: false,
      look: { ...drawing.look, size: Math.round(drawing.look.size) } })), aliases.current)
    if (!rows) return null
    const items = drawings.map((drawing, index) => ({ id: rows[index].id, x: drawing.x, y: drawing.y, state: drawing.state,
      useActivity: drawing.useActivity, dragging: drawing.dragging, follow: drawing.follow, frozen: reduced }))
    return { rows, ui: { fps, dwellMs: 0, rotation, cols: 3, rows: 1, layer: { items } } }
  }, [primary.x, primary.y, primary.look, secondary?.x, secondary?.y, secondary?.look, reaction, sessionKey, activity, dragging, notifying, fps, reduced, shutdown])
  return <>
    {snapshot ? <IsolatedGrid key={generation} snapshot={snapshot} onUnavailable={unavailable} onConnected={connected} /> : null}
    {error ? <span className="davf-g2-error" role="status">动画画面正在重新连接：{error}</span> : null}
  </>
}
