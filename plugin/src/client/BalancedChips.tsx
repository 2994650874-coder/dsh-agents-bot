import { Children, useEffect, useRef, useState, type ReactNode } from 'react'

/** Measure available width, balance row counts, keep equal compact widths and leave spare cells empty. */
export function BalancedChips({ count, children, className = 'davs-balanced-chips' }: { count: number; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [rows, setRows] = useState(count > 13 ? 2 : 1)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const update = () => {
      if (node.clientWidth <= 0) return
      const capacity = Math.max(1, Math.floor((node.clientWidth + 5) / 53))
      const columns = count > 13 ? Math.min(Math.ceil(count / 2), capacity) : capacity
      setRows(Math.max(1, Math.ceil(count / columns)))
    }
    const observer = new ResizeObserver(update)
    observer.observe(node); update()
    return () => observer.disconnect()
  }, [count])
  const items = Children.toArray(children)
  const base = Math.floor(count / rows), extra = count % rows
  const columns = Math.ceil(count / rows)
  let offset = 0
  return <div ref={ref} className={className} style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0, width: '100%' }}>
    {Array.from({ length: Math.min(rows, count) }, (_, index) => {
      const length = base + (index < extra ? 1 : 0)
      const row = items.slice(offset, offset + length)
      offset += length
      return <div key={index} className="dav-balanced-row" style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, maxWidth: columns * 64 + (columns - 1) * 5 }}>{row}</div>
    })}
  </div>
}
