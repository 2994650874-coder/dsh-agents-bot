/** Visual overlays never hide failure or a request for human input. */
export function selectVisualState(base: string, interaction?: 'dragging', waking = false): string {
  if (base === 'turntable' || base === 'alerting' || base === 'failed' || base === 'blocked') return base
  if (interaction === 'dragging') return 'dragging'
  return waking ? 'waking' : base
}
export function shouldWake(previous: string | null, next: string): boolean {
  return previous === 'sleeping' && !['sleeping', 'turntable', 'alerting', 'failed', 'blocked', 'spawning'].includes(next)
}
