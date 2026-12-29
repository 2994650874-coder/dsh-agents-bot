import { useLayoutEffect, useState } from 'react'
type Point = { x: number; y: number; mask: string }
const selector =
  '[data-conversation-content][data-conversation-variant="main"][data-conversation-session]'
export function measure(id: string, side: string) {
  const roots = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => el.dataset.conversationSession === id && el.getClientRects().length,
  )
  if (roots.length !== 1) return null
  const root = roots[0]
  if (root.querySelector('[data-conversation-composer-overlay]')) return null
  const card =
    root.querySelector('[data-composer-seat] [data-composer-card]') ||
    root.querySelector('[data-composer-seat]')
  if (!card) return null
  const box = card.getBoundingClientRect()
  if (box.width < 105 || box.top < 70 || box.top > innerHeight || box.height < 1) return null
  const plus = card
    .querySelector('input[type="file"][multiple][hidden]')
    ?.parentElement?.querySelector('button[aria-haspopup="listbox"]')
  const button = side === 'left' ? plus : card.querySelector('button[aria-busy]')
  const b = button?.getBoundingClientRect()
  let center =
    side === 'center'
      ? box.left + box.width / 2
      : b?.width
        ? b.left + b.width / 2
        : side === 'left'
          ? box.left + 24
          : box.right - 24
  const end = root
    .querySelector(
      '[data-conversation-overscroll="none"]:not([data-chat-following-tail]) + div > button[type="button"][aria-label],button[aria-label="回到底部"],button[aria-label="Back to bottom"]',
    )
    ?.getBoundingClientRect()
  if (
    end?.width &&
    end.bottom > box.top - 68 &&
    end.top < box.top &&
    center + 32 > end.left &&
    center - 32 < end.right
  )
    center = end.left - 38
  if (center < 24 || center > innerWidth - 24) return null
  const l = box.left,
    r = box.right,
    y = box.top,
    w = innerWidth,
    h = innerHeight
  const css = getComputedStyle(card)
  const tl = Math.min(parseFloat(css.borderTopLeftRadius) || 0, box.height / 2)
  const tr = Math.min(parseFloat(css.borderTopRightRadius) || 0, box.height / 2)
  const mask =
    "path('M0 0 H" +
    w +
    ' V' +
    h +
    ' H' +
    r +
    ' V' +
    (y + tr) +
    ' A' +
    tr +
    ' ' +
    tr +
    ' 0 0 0 ' +
    (r - tr) +
    ' ' +
    y +
    ' H' +
    (l + tl) +
    ' A' +
    tl +
    ' ' +
    tl +
    ' 0 0 0 ' +
    l +
    ' ' +
    (y + tl) +
    ' V' +
    h +
    " H0 Z')"
  return { x: Math.round(center - 40), y: Math.round(y - 66), mask }
}
export function useAnchor(id: string, side: string) {
  const [point, setPoint] = useState<Point | null>(null)
  useLayoutEffect(() => {
    let card: Element | null = null
    const refresh = () => {
      const next = measure(id, side)
      setPoint((p) => (p?.x === next?.x && p?.y === next?.y && p?.mask === next?.mask ? p : next))
      const found = Array.from(document.querySelectorAll<HTMLElement>(selector))
        .find((el) => el.dataset.conversationSession === id)
        ?.querySelector('[data-composer-seat] [data-composer-card]')
      if (card !== found) {
        observer.disconnect()
        card = found ?? null
        if (card) observer.observe(card)
      }
    }
    const observer = new ResizeObserver(refresh)
    refresh()
    // The seat can be replaced without resizing the window, e.g. during approval.
    const timer = setInterval(refresh, 250)
    window.addEventListener('resize', refresh)
    return () => {
      clearInterval(timer)
      observer.disconnect()
      window.removeEventListener('resize', refresh)
    }
  }, [id, side])
  return point
}
