import { useLayoutEffect, useEffect, useRef, useState, useSyncExternalStore } from 'react'
const key = 'grokbot-height-v1'
const labels = ['停靠', '悬浮', '下沉']
const valid = (h: number) => Number.isFinite(h) && h >= 0.1 && h <= 8760
let prefs = { mode: 0, auto: false, hours: 1, start: Date.now() }
try {
  const p = JSON.parse(localStorage.getItem(key) || '{}')
  if (
    [0, 1, 2].includes(p.mode) &&
    Number.isFinite(p.hours) &&
    p.hours >= 0.01 &&
    p.hours <= 8760 &&
    Number.isFinite(p.start)
  )
    prefs = { ...p, hours: Math.max(0.1, Math.round(p.hours * 10) / 10), auto: p.auto === true }
} catch {}
const listeners = new Set<() => void>()
let timer: number,
  view = prefs
function refresh() {
  clearTimeout(timer)
  const ms = Math.round(prefs.hours * 10) * 360000,
    elapsed = Math.max(0, Date.now() - prefs.start)
  const mode = prefs.auto ? (prefs.mode + Math.floor(elapsed / ms)) % 3 : prefs.mode
  if (view.mode !== mode || view.auto !== prefs.auto || view.hours !== prefs.hours) {
    view = { ...prefs, mode }
    listeners.forEach((f) => f())
  }
  if (prefs.auto && listeners.size)
    timer = window.setTimeout(refresh, Math.min(60000, ms - (elapsed % ms) + 5))
}
function change(patch: Partial<typeof prefs>) {
  prefs = { ...view, ...patch, start: Date.now() }
  try {
    localStorage.setItem(key, JSON.stringify(prefs))
  } catch {}
  refresh()
}
function subscribe(f: () => void) {
  listeners.add(f)
  if (listeners.size === 1) {
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    refresh()
  }
  return () => {
    listeners.delete(f)
    if (!listeners.size) {
      clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }
}
refresh()
export const useHeight = () =>
  useSyncExternalStore(
    subscribe,
    () => view,
    () => view,
  )
export function Segments({
  name,
  items,
  index,
  select,
}: {
  name: string
  items: string[]
  index: number
  select: (i: number) => void
}) {
  return (
    <div role="group" aria-label={name} className="segments">
      <span aria-hidden="true" style={{ transform: 'translateX(' + index * 100 + '%)' }} />
      {items.map((label, i) => (
        <button key={label} type="button" aria-pressed={index === i} onClick={() => select(i)}>
          {label}
        </button>
      ))}
    </div>
  )
}
export function Heights() {
  const { mode, auto, hours } = useHeight()
  return (
    <div className="heights">
      <Segments name="停靠方式" items={labels} index={mode} select={(i) => change({ mode: i })} />
      <div className="cycle">
        <button type="button" role="switch" aria-checked={auto} onClick={() => change({ auto: !auto })}>
          自动变化
          <i />
        </button>
        <Stepper hours={hours} />
      </div>
    </div>
  )
}
/*!
Adapted from UI Moments odometer-stepper, a82d4693aa965034e676f0abf3bd4fcbdac8243c
MIT License

Copyright (c) 2026 guanmo-ai

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
function Digit({ digit, value }: { digit: number; value: number }) {
  const strip = useRef<HTMLSpanElement>(null),
    last = useRef({ digit, value })
  useLayoutEffect(() => {
    const el = strip.current!,
      old = last.current
    last.current = { digit, value }
    if (old.digit === digit || reduced()) return
    const rising = value > old.value
    const from =
      old.digit + 10 + (rising && old.digit > digit ? -10 : !rising && old.digit < digit ? 10 : 0)
    const offset = (n: number) => ({ transform: 'translateY(' + -100 * n + '%)' })
    const motion = el.animate([offset(from), offset(10 + digit)], {
      duration: 420,
      easing: 'cubic-bezier(.25,1.35,.45,1)',
    })
    return () => motion.cancel()
  }, [digit, value])
  return (
    <span className="g-reel">
      <span ref={strip} style={{ transform: 'translateY(' + -100 * (10 + digit) + '%)' }}>
        {Array.from({ length: 30 }, (_, i) => (
          <span key={i}>{i % 10}</span>
        ))}
      </span>
    </span>
  )
}
function Stepper({ hours }: { hours: number }) {
  const [draft, set] = useState<string | null>(null)
  const timer = useRef<number>(),
    box = useRef<HTMLDivElement>(null),
    skip = useRef(false)
  const value = Math.round(hours * 10),
    text = hours.toFixed(1)
  function stop() {
    clearTimeout(timer.current)
    timer.current = undefined
  }
  useEffect(() => {
    window.addEventListener('blur', stop)
    return () => {
      stop()
      window.removeEventListener('blur', stop)
    }
  }, [])
  function step(delta: number) {
    const current = Math.round(prefs.hours * 10)
    const next = Math.min(87600, Math.max(1, current + delta))
    if (next === current) {
      stop()
      const x = delta > 0 ? 4 : -4
      if (!reduced())
        box.current?.animate(
          [
            { translate: '0' },
            { translate: x + 'px' },
            { translate: -x / 2 + 'px' },
            { translate: '0' },
          ],
          { duration: 300, easing: 'ease-out' },
        )
      return false
    }
    change({ hours: next / 10 })
    return true
  }
  function button(d: number) {
    return (
      <button
        type="button"
        aria-label={d > 0 ? '增加 0.1 小时' : '减少 0.1 小时'}
        aria-disabled={d > 0 ? value === 87600 : value === 1}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return
          stop()
          e.currentTarget.setPointerCapture(e.pointerId)
          if (!step(d)) return
          let interval = 140
          function tick() {
            if (step(d)) {
              interval = Math.max(45, interval * 0.86)
              timer.current = window.setTimeout(tick, interval)
            }
          }
          timer.current = window.setTimeout(tick, 420)
        }}
        onClick={(e) => {
          if (e.detail === 0) step(d)
        }}
        onLostPointerCapture={stop}
        onPointerUp={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => e.preventDefault()}
      >
        {d > 0 ? '+' : '−'}
      </button>
    )
  }
  return (
    <div className="g-interval">
      每
      <div className="g-step">
        {button(-1)}
        <div ref={box} className="g-value">
          <div
            aria-hidden="true"
            style={{ visibility: draft === null ? 'visible' : 'hidden', display: 'flex' }}
          >
            {[...text].map((c, i) =>
              c === '.' ? (
                <span key="dot">.</span>
              ) : (
                <Digit key={text.length - i} digit={+c} value={value} />
              ),
            )}
          </div>
          <input
            type="text"
            inputMode="decimal"
            role="spinbutton"
            aria-label="切换间隔（小时）"
            aria-valuemin={0.1}
            aria-valuemax={8760}
            aria-valuenow={hours}
            aria-valuetext={hours + ' 小时'}
            value={draft ?? text}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => {
              if (draft === null) {
                set(text)
                e.currentTarget.select()
              }
            }}
            onChange={(e) => set(e.target.value.replace(/[,，。]/g, '.'))}
            onBlur={() => {
              const n = Number(draft)
              if (!skip.current && valid(n) && Math.round(n * 10) !== value)
                change({ hours: Math.round(n * 10) / 10 })
              skip.current = false
              set(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                skip.current = e.key === 'Escape'
                e.currentTarget.blur()
                return
              }
              const d: Record<string, number> = {
                ArrowUp: 1,
                ArrowRight: 1,
                ArrowDown: -1,
                ArrowLeft: -1,
                PageUp: 10,
                PageDown: -10,
                Home: -87600,
                End: 87600,
              }
              if (Object.hasOwn(d, e.key)) {
                e.preventDefault()
                e.stopPropagation()
                set(null)
                step(d[e.key])
                e.currentTarget.select()
              }
            }}
            data-editing={draft !== null}
          />
        </div>
        {button(1)}
      </div>
      小时
    </div>
  )
}
