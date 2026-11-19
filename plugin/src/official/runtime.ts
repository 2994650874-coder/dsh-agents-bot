// Local adapter around the unmodified official animation controller and renderer.
// @ts-ignore Vendored upstream JavaScript.
import { createCharacter, createMotion, createStateDriver, bodyId, appearance as upstreamAppearance, renderSvgString } from './vendor/grok-bot-1.0.1.js'
export { createCharacter, bodyId }
// The upstream second argument paints eyes, rather than the SVG background.
// Transparent surfaces need its native cutout mode so eyes remain visible.
export function appearance(ink: string, paper?: string) {
  return upstreamAppearance(ink, paper === 'transparent' || paper === 'none' ? undefined : paper)
}

export interface OfficialOptions {
  id: string
  seed?: string
  state: string
  body: string
  expression: string
  ink: string
  paper: string
  size: number
  fps?: number
  follow?: boolean
}

/** Deterministic thumbnail, sampled without any animation loop or DOM listeners. */
export function frozenOfficialSvg(options: OfficialOptions, seconds: number): string {
  const motion = createMotion({ body: bodyId(options.body) })
  const driver = createStateDriver(motion, options.state, { seed: 1, firstPhase: 0, isCompact: options.size < 48 })
  motion.setBody(bodyId(options.body), { isInstant: true })
  if (options.state === 'idle') motion.holdFace(options.expression)
  // settle face interpolation while keeping the requested animation position stable.
  const time = Math.max(0, Number.isFinite(seconds) ? seconds : 0)
  for (let elapsed = 0; elapsed < time;) {
    const step = Math.min(1 / 60, time - elapsed)
    driver.advance(step)
    motion.advance(step)
    elapsed += step
  }
  if (options.state === 'idle' && time === 0) {
    motion.pause()
    for (let i = 0; i < 60; i++) motion.advance(.1)
  }
  return renderSvgString(motion.frame(), appearance(options.ink, options.paper), options.size * 2, options.id, { displaySize: options.size, extent: '100%' })
}
