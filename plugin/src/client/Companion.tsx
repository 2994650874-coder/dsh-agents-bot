import { useHeight } from './Heights'
import { useDailyLook } from './Daily'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { activeSessionOf, avatarProjectionOf } from './agents'
import { useLiveSignals } from './useLiveSignals'
import { useUi } from './store'
import { setDock, useDock } from './dockPreferences'
import { openWardrobeTab } from './mainOverlayMode'
import { MainAnimationLayer } from './MainAnimationLayer'
import { useAnchor } from './dockAnchor'
import type { ListSnapshot } from './agents'
import type { SessionStatus, SessionRow, AvatarProjection } from './derive'
import type { SessionChange } from './liveSignals'
import { chooseActivity, settlement, type Settlement } from './companionActivity'
export { chooseActivity, settlement } from './companionActivity'

type Selector<S> = <T>(select: (state: S) => T) => T
interface CompanionProps {
  useSessions: Selector<ListSnapshot | undefined>
  useSessionStatus: Selector<ReadonlyMap<string, SessionStatus> | undefined>
}
interface CurrentProps {
  id: string
  row: SessionRow
  status?: SessionStatus
  proj?: AvatarProjection
}
export function Companion({ useSessions, useSessionStatus }: CompanionProps) {
  const enabled = useDock().enabled
  const list = useSessions((s) => s)
  const statuses = useSessionStatus((s) => s)
  const id = enabled && list?.phase === 'ready' ? activeSessionOf(list) : undefined
  if (!id || !list?.byId[id] || !statuses?.get) return null
  return (
    <Current
      key={id}
      id={id}
      row={list.byId[id]}
      status={statuses.get(id)}
      proj={avatarProjectionOf(list, id)}
    />
  )
}
function Current({ id, row, status, proj }: CurrentProps) {
  const { side } = useDock()
  const point = useAnchor(id, side)
  const [end, setEnd] = useState<Settlement>()
  const delta = useCallback((_: string, change: SessionChange) => {
    if (
      change?.kind === 'replace' ||
      (change?.kind === 'append' &&
        change.entries?.some((x) => ['turn/start', 'turn/end', 'user/message'].includes(x.event?.type)))
    ) {
      const now = Date.now()
      setEnd((old) => settlement(old, change, now))
    }
  }, [])
  const phase = useLiveSignals([id], delta).get(id)
  const minutes = useUi('sleepMinutes')
  const [, tick] = useState(0)
  const now = Date.now()
  const sleepAt =
    minutes > 0 && row.updatedAt !== undefined && row.updatedAt > 0
      ? row.updatedAt + minutes * 60000
      : Infinity
  const deadline = Math.min(
    ...[sleepAt, (end?.at ?? 0) + 8000, (proj?.errorAt ?? 0) + 8000, Infinity].filter((t) => t > now),
  )
  useEffect(() => {
    if (!Number.isFinite(deadline)) return
    const timeout = setTimeout(() => tick((t) => t + 1), Math.max(1, deadline - Date.now() + 1))
    return () => clearTimeout(timeout)
  }, [deadline])
  const activity = chooseActivity(
    { ...status, running: status?.running ?? row.running },
    proj,
    phase,
    end,
    now,
    now >= sleepAt,
  )
  return point ? <Pet point={point} activity={activity} /> : null
}
const pool = [
  'excited',
  'laughing',
  'proud',
  'playful',
  'shy',
  'surprised',
  'approving',
  'humming',
  'celebrate',
]
const clickPool = ['happy', ...pool]
function Pet({ point, activity }: { point: { x: number; y: number; mask: string }; activity: string }) {
  const { preview } = useDock()
  const look = useDailyLook(),
    fps = useUi('fps')
  const primary = useMemo(() => ({ ...point, look: { ...look, size: 80 } }), [point, look])
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const urgent = ['waiting', 'error', 'system_error', 'warning'].includes(activity)
  const { mode } = useHeight()
  const [visit, move] = useState<number>()
  const [returning, setReturning] = useState<number>()
  useEffect(() => {
    if (returning === undefined) return
    const timer = window.setTimeout(() => setReturning(undefined), 750)
    return () => clearTimeout(timer)
  }, [returning])
  const arrival = useRef<number>()
  function returnHome() {
    setReturning(undefined)
    clearTimeout(arrival.current)
    move(undefined)
  }
  useEffect(() => () => clearTimeout(arrival.current), [])
  useEffect(() => {
    returnHome()
  }, [mode, urgent, preview, reduced])
  const [reaction, react] = useState<string>()
  const [ask, show] = useState(false),
    [paused, pause] = useState(false),
    [error, fail] = useState(false)
  const last = useRef(''),
    single = useRef<number>(),
    root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(mq.matches)
    mq.addEventListener('change', update)
    return () => {
      mq.removeEventListener('change', update)
      clearTimeout(single.current)
    }
  }, [])
  useEffect(() => {
    if (urgent) {
      if (preview) setDock({ preview: undefined })
      clearTimeout(single.current)
      single.current = undefined
      react(undefined)
      show(false)
    }
  }, [urgent, preview])
  useEffect(() => {
    if (!reaction) return
    const t = setTimeout(() => {
      react(undefined)
      setReturning(visit)
      move(undefined)
    }, reaction === 'happy' ? 1550 : 2600)
    return () => clearTimeout(t)
  }, [reaction, visit])
  useEffect(() => {
    if (!ask) {
      root.current?.querySelector<HTMLElement>('.grok-invite :focus')?.blur()
      return
    }
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) show(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') show(false)
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', esc)
    const t = paused ? undefined : setTimeout(() => show(false), 6500)
    return () => {
      clearTimeout(t)
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', esc)
    }
  }, [ask, paused])
  function randomReaction(animations: string[]) {
    const choices = animations.filter((x) => x !== last.current)
    last.current = choices[Math.floor(Math.random() * choices.length)]
    react(last.current)
  }
  function invite() {
    returnHome()
    clearTimeout(single.current)
    single.current = undefined
    if (!urgent && !ask) {
      pause(false)
      fail(false)
      show(true)
    }
  }

  const left = point.x + 40 < innerWidth / 2 ? point.x + 77 : point.x - 173
  return (
    <div className="davf-g1-shell grok-companion" data-testid="companion" data-height={visit ?? mode} data-return={returning}>
      <div className="pet-clip" style={{ clipPath: point.mask }}>
        <div className="pet-motion">
          <MainAnimationLayer
            primary={primary}
            sessionKey="companion"
            activity={activity}
            reaction={urgent ? undefined : (preview ?? reaction)}
            dragging={false}
            notifying={false}
            fps={fps}
            reduced={reduced}
          />
        </div>
      </div>
      <div ref={root}>
        <div className="pet-clip" style={{ clipPath: point.mask }}>
          <div className="pet-motion">
            <button
              type="button"
              aria-label="对话伴侣，单击摸头，双击换装"
              aria-expanded={ask}
              className="davf-g1-hit"
              style={{
                inset: 'auto',
                left: point.x,
                top: point.y,
                width: 80,
                height: 80,
                cursor: 'pointer',
                WebkitTapHighlightColor: 'transparent',
                userSelect: 'none',
                touchAction: 'manipulation',
              }}
              onDoubleClick={invite}
              onClick={(e) => {
                if (ask || urgent) return
                if (e.detail !== 1 || single.current !== undefined) {
                  invite()
                  return
                }
                single.current = window.setTimeout(() => {
                  single.current = undefined
                  if (reduced || preview) return randomReaction(clickPool)
                  clearTimeout(arrival.current)
                  react(undefined)
                  const current = visit ?? mode
                  const targets = [0, 1, 2].filter((h) => h !== mode && h !== current)
                  setReturning(undefined)
                  move(targets[Math.floor(Math.random() * targets.length)])
                  arrival.current = window.setTimeout(() => randomReaction(clickPool), 340)
                }, 310)
              }}
            />
          </div>
        </div>
        <div
          className="grok-invite"
          aria-hidden={!ask}
          role="dialog"
          aria-label="换装邀请"
          style={{
            position: 'absolute',
            left: Math.max(4, Math.min(left, innerWidth - 180)),
            top: Math.max(4, point.y - (mode === 1 ? 36 : 20)),
            width: 168,
            padding: 12,
            boxSizing: 'border-box',
            borderRadius: 16,
            transformOrigin: point.x + 40 < innerWidth / 2 ? '0% 80%' : '100% 80%',
            background: 'var(--dsw-alias-bg-layer-1,Canvas)',
            color: 'var(--dsw-alias-label-primary,CanvasText)',
            boxShadow: '0 3px 18px #0002',
            pointerEvents: ask ? 'auto' : 'none',
            fontSize: 14,
          }}
          onMouseEnter={() => pause(true)}
          onMouseLeave={(e) => pause(e.currentTarget.contains(document.activeElement))}
          onFocus={() => pause(true)}
          onBlur={(e) =>
            pause(e.currentTarget.matches(':hover') || e.currentTarget.contains(e.relatedTarget))
          }
        >
          {error ? '暂时无法打开侧栏' : '是要给我穿衣服吗？'}
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button
              type="button"
              className="davs-chip"
              style={{ flex: 1 }}
              onClick={() => {
                setDock({ wardrobe: true })
                if (openWardrobeTab()) show(false)
                else {
                  setDock({ wardrobe: false })
                  fail(true)
                }
              }}
            >
              {error ? '重试' : '是'}
            </button>
            <button
              type="button"
              className="davs-chip"
              style={{ flex: 1 }}
              onClick={() => {
                show(false)
                randomReaction(pool)
              }}
            >
              不是
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
