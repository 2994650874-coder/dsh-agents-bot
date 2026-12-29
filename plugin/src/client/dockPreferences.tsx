import { Heights, Segments } from './Heights'
import { useSyncExternalStore } from 'react'
const key = 'dsh-agents-bot:dock-v1'
const positions = { left: '靠左', center: '居中', right: '靠右' }
type Dock = { side: keyof typeof positions; enabled: boolean; wardrobe: boolean; preview?: string }
let value: Dock = { side: 'left', enabled: true, wardrobe: false }
try {
  const saved = JSON.parse(localStorage.getItem(key) || '{}')
  if (Object.hasOwn(positions, saved.side)) value.side = saved.side
  value.enabled = saved.enabled !== false
} catch {}
const listeners = new Set<() => void>()
function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
export function useDock() {
  return useSyncExternalStore(subscribe, () => value)
}
export function setDock(patch: Partial<Dock>) {
  value = { ...value, ...patch }
  if (!value.enabled || !value.wardrobe) value.preview = undefined
  try {
    localStorage.setItem(key, JSON.stringify({ enabled: value.enabled, side: value.side }))
  } catch {}
  for (const fn of listeners) fn()
}
export function Position() {
  const dock = useDock()
  const sides = Object.keys(positions) as Dock['side'][]
  return (
    <Segments
      name="水平位置"
      items={Object.values(positions)}
      index={sides.indexOf(dock.side)}
      select={(i) => setDock({ side: sides[i], enabled: true })}
    />
  )
}
export function DockControls() {
  const dock = useDock()
  return (
    <section className="davs-section">
      <h4 className="davs-title">
        <label className="master">
          对话伴侣
          <input
            type="checkbox"
            checked={dock.enabled}
            onChange={(e) => setDock({ enabled: e.target.checked })}
          />
        </label>
      </h4>
      <Position />
      <Heights />
    </section>
  )
}
