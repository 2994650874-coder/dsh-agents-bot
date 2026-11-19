import { useEffect, useRef, useState } from 'react'
import { selectVisualState, shouldWake } from './visualSignals'
type StateId = string // Persisted legacy IDs are resolved by the official catalog.
import type { AvatarLook } from './look'
import type { Rotation } from './activities'
import { officialStateForActivity, resolveOfficialState, resolveOfficialShape, resolveOfficialExpression, officialInk } from '../official/catalog'
import { createCharacter, bodyId, appearance, frozenOfficialSvg, type OfficialOptions } from '../official/runtime'

let uidSeed = 0
export interface BotProps {
  state: StateId | string
  activity?: string
  /** Stable session identity also provides the official scheduler's random seed. */
  instanceKey?: string
  rotation?: Rotation
  rotationStart?: number
  look: AvatarLook
  frozenAt?: number
  paper?: string
  ink?: string
  follow?: boolean
  /** Compatibility only: official controllers own their animation clocks. */
  frameGroup?: string
  fps?: number
  interaction?: 'dragging'
}

export function Bot({ state, activity, instanceKey, look, frozenAt, paper = '#ffffff', ink, follow = false, fps, interaction }: BotProps) {
  const host = useRef<HTMLSpanElement | null>(null)
  const uid = useRef('')
  if (!uid.current) uid.current = `official-bot-${(uidSeed++).toString(36)}`
  const controller = useRef<ReturnType<typeof createCharacter> | null>(null)
  const previousState = useRef<string | null>(null)
  const baseState = activity ? officialStateForActivity(activity) : resolveOfficialState(state)
  const wakeFrom = useRef<{ key?: string; state: string } | null>(null)
  const [waking, setWaking] = useState(false)
  useEffect(() => {
    const previous = wakeFrom.current
    wakeFrom.current = { key: instanceKey, state: baseState }
    const wake = frozenAt === undefined && !!activity && previous?.key === instanceKey && shouldWake(previous?.state ?? null, baseState)
    setWaking(wake)
    if (wake) { const timer = window.setTimeout(() => setWaking(false), 1600); return () => window.clearTimeout(timer) }
  }, [baseState, instanceKey, frozenAt !== undefined, !!activity])
  const selected = selectVisualState(baseState, interaction, waking && frozenAt === undefined)
  const body = resolveOfficialShape(look.shape)
  const expression = resolveOfficialExpression(look.expression)
  const paint = ink ?? officialInk(look.color)
  const options: OfficialOptions = { id: uid.current, seed: instanceKey ?? uid.current, state: selected, body, expression, ink: paint, paper, size: look.size, fps, follow }
  const latest = useRef(options)
  latest.current = options

  useEffect(() => {
    if (!host.current) return
    const node = host.current
    if (frozenAt !== undefined) {
      node.innerHTML = frozenOfficialSvg(latest.current, frozenAt)
      return () => { node.replaceChildren() }
    }
    const initial = latest.current
    const character = createCharacter({ id: initial.id, seed: initial.seed, state: initial.state, body: bodyId(initial.body), appearance: appearance(initial.ink, initial.paper), size: initial.size, maxFrameRate: initial.fps ?? 60, isFollowingPointer: initial.follow })
    controller.current = character
    if (initial.state === 'idle') character.holdFace(initial.expression)
    previousState.current = initial.state
    const detach = character.attach({ host: node, canvas: node })
    return () => { detach(); controller.current = null; node.replaceChildren() }
  }, [frozenAt !== undefined, instanceKey])

  useEffect(() => {
    if (frozenAt !== undefined) {
      if (host.current) host.current.innerHTML = frozenOfficialSvg(latest.current, frozenAt)
      return
    }
    const character = controller.current
    if (!character) return
    if (previousState.current === 'idle' && selected !== 'idle') character.holdFace(null)
    character.setState(selected)
    previousState.current = selected
    character.setBody(bodyId(body))
    character.update({ appearance: appearance(paint, paper), size: look.size, maxFrameRate: fps ?? 60, isFollowingPointer: follow })
    // Upstream recipes own all active faces; customization only applies at idle.
    if (selected === 'idle') character.holdFace(expression)
  }, [selected, body, expression, paint, paper, look.size, fps, follow, frozenAt, instanceKey])

  return <span ref={host} role="img" aria-label="agent 头像" data-state={selected} data-engine="grok-bot-1.0.1" style={{ display: 'block', width: look.size, height: look.size, overflow: 'visible' }} />
}
