import { useState, useSyncExternalStore, useMemo } from 'react'
import { useUi } from './store'
import { Bot } from './Bot'
import { COLOR_OPTIONS, SHAPE_OPTIONS, inkOf } from './look'
import { resolveOfficialShape } from '../official/catalog'

// One fixed ordering per dimension. A complete pair repeats only at lcm(25,11).
const bodies =
  'blob leaf gem capsule heart cylinder cloud egg sparkle arch bean clover hex teardrop tablet star pebble shield flower square dome crystal squircle house wedge'.split(
    ' ',
  )
const colors = 'blue brown magenta cyan orange violet gray green red black yellow'.split(' ')
const key = 'dsh-agents-bot:daily-v1'
const dayMs = 86400000
function localDay() {
  const date = new Date()
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / dayMs
}
const start = Date.UTC(2026, 0, 1) / dayMs
const mod = (n: number, d: number) => ((n % d) + d) % d
export function pair(day: number) {
  return {
    shape: bodies[mod(day - start, bodies.length)],
    color: colors[mod(day - start, colors.length)],
  }
}
type Flags = { shape: boolean; color: boolean }
let flags: Flags = { shape: false, color: false }
try {
  const saved = JSON.parse(localStorage.getItem(key) || '{}')
  flags = { shape: saved.shape === true, color: saved.color === true }
} catch {}
let snapshot = { ...flags, day: localDay() }
const listeners = new Set<() => void>()
let timer: number
function update() {
  const day = localDay()
  if (day !== snapshot.day || flags.shape !== snapshot.shape || flags.color !== snapshot.color) {
    snapshot = { ...flags, day }
    for (const notify of listeners) notify()
  }
  window.clearTimeout(timer)
  if (listeners.size) {
    const next = new Date()
    next.setHours(24, 0, 0, 0)
    timer = window.setTimeout(update, Math.max(10, Math.min(60000, next.getTime() - Date.now() + 5)))
  }
}
function subscribe(fn: () => void) {
  listeners.add(fn)
  if (listeners.size === 1) {
    window.addEventListener('focus', update)
    window.addEventListener('pageshow', update)
    document.addEventListener('visibilitychange', update)
    update()
  }
  return () => {
    listeners.delete(fn)
    if (!listeners.size) {
      clearTimeout(timer)
      window.removeEventListener('focus', update)
      window.removeEventListener('pageshow', update)
      document.removeEventListener('visibilitychange', update)
    }
  }
}
export function setDaily(k: keyof Flags, on: boolean) {
  flags = { ...flags, [k]: on }
  try {
    localStorage.setItem(key, JSON.stringify(flags))
  } catch {}
  update()
}
const useDaily = () =>
  useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => snapshot,
  )
export function useDailyLook() {
  const base = useUi('look'),
    s = useDaily()
  return useMemo(() => {
    const today = pair(s.day)
    return {
      ...base,
      shape: s.shape ? today.shape : base.shape,
      color: s.color ? today.color : base.color,
    }
  }, [base, s])
}
const fmt = (day: number) => new Date(day * dayMs).toISOString().slice(0, 10).replaceAll('-', '.')
export function Daily() {
  const s = useDaily(),
    base = useUi('look'),
    [page, go] = useState(0),
    [expanded, expand] = useState(false)
  const active = s.shape || s.color
  const length = s.shape && !s.color ? 25 : s.color && !s.shape ? 11 : 275
  const last = Math.ceil(length / 11) - 1
  const index = Math.min(last, page)
  function at(d: number) {
    const p = pair(s.day + d)
    return {
      ...base,
      shape: s.shape || !active ? p.shape : resolveOfficialShape(base.shape),
      color: s.color || !active ? p.color : base.color,
    }
  }
  const today = at(0)
  return (
    <section className="daily">
      <div className="daytog">
        {(['shape', 'color'] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={s[k]}
            onClick={() => {
              go(0)
              setDaily(k, !s[k])
            }}
          >
            {k === 'shape' ? '每天换身材' : '每天换颜色'}
            <i />
          </button>
        ))}
      </div>
      <div className="dayline">
        {active
          ? '今天 · ' + SHAPE_OPTIONS[today.shape] + ' / ' + COLOR_OPTIONS[today.color] + '色'
          : '当前使用手动搭配'}
        <button type="button" aria-expanded={expanded} onClick={() => expand(!expanded)}>
          {expanded ? '收起' : '轮换表'} {expanded ? '−' : '＋'}
        </button>
      </div>
      {expanded && (
        <div className="daytable">
          <div>
            {active ? '当前轮换' : '双开预览'} · {length} 天一轮
          </div>
          {Array.from({ length: Math.min(11, length - index * 11) }, (_, n) => {
            const d = index * 11 + n,
              look = at(d)
            return (
              <div className="dayrow" key={s.day + d}>
                <Bot look={{ ...look, size: 40 }} state="idle" frozenAt={0.7} paper="#ffffff" />
                <time>
                  {fmt(s.day + d)}
                  {d === 0 ? ' 今天' : d === 1 ? ' 明天' : ''}
                </time>
                <span>{SHAPE_OPTIONS[look.shape]}</span>
                <span>
                  <em style={{ background: inkOf(look.color) }} />
                  {COLOR_OPTIONS[look.color]}
                </span>
              </div>
            )
          })}
          {last > 0 && (
            <div className="daynav">
              <button disabled={index === 0} onClick={() => go(index - 1)}>
                上一页
              </button>
              <button onClick={() => go(0)}>
                {index + 1} / {last + 1}
              </button>
              <button disabled={index === last} onClick={() => go(index + 1)}>
                下一页
              </button>
            </div>
          )}
        </div>
      )}
      <small>按本地日期零点换装。手选身形或颜色会关闭对应轮换。</small>
    </section>
  )
}
