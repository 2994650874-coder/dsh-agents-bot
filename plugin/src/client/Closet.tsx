import { useLayoutEffect, useRef } from 'react'
import { Wardrobe } from './Wardrobe'
import { setDock } from './dockPreferences'

type Resize = (width: number) => void
let resize: Resize | undefined
export function bindClosetWidth(fn?: Resize) {
  resize = fn
}
export function Closet() {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!

    const panel = node.closest<HTMLElement>('[data-sidebar-right-panel]')
    let previous = 0
    function restore() {
      if (previous > 300 && panel && Math.abs(panel.getBoundingClientRect().width - 300) < 2)
        resize?.(previous)
      previous = 0
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        restore()
        setDock({ preview: undefined })
        return
      }
      if (
        !panel ||
        panel.closest('[data-rightbar-fullscreen=true]') ||
        node.closest('[data-dockkit-float]') ||
        panel.querySelectorAll('[data-dockkit-pane]').length > 1
      )
        return
      previous =
        parseFloat(panel.style.getPropertyValue('--dsh-sidebar-right-panel-width')) ||
        panel.getBoundingClientRect().width
      if (previous > 300) resize?.(300)
    })
    observer.observe(node)
    setDock({ wardrobe: true })
    return () => {
      observer.disconnect()
      restore()
      setDock({ wardrobe: false })
    }
  }, [])
  return (
    <div ref={ref} className="grok-closet">
      <Wardrobe />
    </div>
  )
}
