export interface SessionEntry {
  type?: string
  event: {
    type: string
    time: number
    data?: {
      attemptId?: string
      chunk?: {type: string; blockType: string}
      reason?: {kind?: string}
    }
  }
}
export type SessionChange = {
  kind: string
  entries?: readonly SessionEntry[]
  attemptId?: string
} | undefined
/** Read only DSH's already-retained SessionBinding feeds. Never open history or retain a session. */
export type LivePhase = 'thinking' | 'streaming' | 'sending' | 'receiving' | 'system-error'
const recentSystemErrors = new Map<string, number>()
const systemErrorListeners = new Set<(id: string) => void>()
/** Live only: retain neither error text nor historical lastAgentError snapshots. */
export function bindSystemErrorRemote(remote: { $on?: (event: string, listener: (id: string, message: string) => void) => (() => void) } | undefined) {
  if (typeof remote?.$on !== 'function') return () => {}
  const stop = remote.$on('api-session/error', (id, message) => {
    if (typeof id !== 'string' || !id || typeof message !== 'string' || !message.trim()) return
    for (const listener of systemErrorListeners) listener(id)
  })
  return () => { stop?.(); recentSystemErrors.clear() }
}
export interface LiveSignal { phase: LivePhase; at: number; attempt?: string }

/** SessionEventSource has already checked generation, revision and dense chunk ordering. */
export function reduceLiveSignal(previous: LiveSignal | undefined, change: SessionChange, now: number): LiveSignal | undefined {
  if (!change || change.kind === 'prepend') return previous
  if (change.kind === 'settle-assistant') return !previous?.attempt || previous.attempt === change.attemptId ? undefined : previous
  let next = change.kind === 'replace' ? undefined : previous
  for (const entry of change.entries ?? []) {
    const event = entry?.event
    if (!event) continue
    if (event.type === 'assistant/live-chunk' && entry.type === 'transient') {
      const chunk = event.data?.chunk
      const attempt = event.data?.attemptId
      if (typeof attempt !== 'string' || !Number.isFinite(event.time) || now - event.time > 30000 || event.time > now + 1000) continue
      if (next?.attempt !== attempt) next = undefined
      let phase: LivePhase | undefined
      if (chunk?.type === 'text-delta' || (chunk?.type === 'block-start' && chunk.blockType === 'text')) phase = 'streaming'
      if (chunk?.type === 'reasoning-delta' || chunk?.type === 'tool-call-delta' || (chunk?.type === 'block-start' && ['reasoning', 'tool-call'].includes(chunk.blockType))) phase = 'thinking'
      if (chunk?.type === 'finish') { next = undefined; continue }
      if (phase) next = { phase, at: event.time, attempt }
    } else if (['assistant/message', 'assistant/attempt', 'step/end', 'turn/end', 'tool/call', 'compaction/start'].includes(event.type)) next = undefined
    // Historical input is never replayed as a fresh reaction on baseline replacement.
    else if (change.kind === 'append' && event.type === 'user/message' && Number.isFinite(event.time) && Math.abs(now - event.time) < 2000) next = { phase: 'receiving', at: event.time }
  }
  return next
}

export function effectiveLivePhase(signal: LiveSignal | undefined, now: number): LivePhase | undefined {
  if (!signal || now < signal.at - 1000 || now - signal.at > (signal.attempt ? 30000 : 1400)) return undefined
  return signal.phase
}

export interface EventSource { getSnapshot(): {entries?: readonly SessionEntry[]; change?: SessionChange}; subscribe(fn: () => void): () => void }
export interface SessionService { binding(id: string): { eventSource: EventSource } | undefined }

/** One feed subscription per visible session, bounded to nine. Publications contain only enums. */
export function watchLiveSignals(service: () => SessionService | undefined, ids: readonly string[], publish: (phases: ReadonlyMap<string, LivePhase>) => void, clock = Date.now, onDelta?: (id: string, change: SessionChange) => void) {
  const targets = [...new Set(ids)].slice(0, 9)
  const feeds = new Map<string, { source: EventSource; stop: () => void; signal?: LiveSignal }>()
  const errors = new Map<string, number>()
  for (const id of targets) { const at = recentSystemErrors.get(id); if (at !== undefined && clock() >= at && clock() - at < 15000) errors.set(id, at) }
  let last = new Map<string, LivePhase>(), closed = false
  const emit = () => {
    if (closed) return
    const next = new Map<string, LivePhase>()
    for (const [id, feed] of feeds) { const phase = effectiveLivePhase(feed.signal, clock()); if (phase) next.set(id, phase) }
    for (const [id, at] of errors) {
      if (clock() < at || clock() - at >= 15000) errors.delete(id)
      else next.set(id, 'system-error')
    }
    if (next.size === last.size && [...next].every(([id, phase]) => last.get(id) === phase)) return
    last = next; publish(next)
  }
  const reconcile = () => {
    if (closed) return
    for (const id of targets) {
      const source = service()?.binding(id)?.eventSource
      const old = feeds.get(id)
      if (old?.source === source) continue
      if (old) { onDelta?.(id, {kind: "replace"}); errors.delete(id); recentSystemErrors.delete(id) }
      old?.stop(); feeds.delete(id)
      if (!source || typeof source.subscribe !== 'function' || typeof source.getSnapshot !== 'function') continue
      const feed = { source, stop: () => {}, signal: undefined as LiveSignal | undefined }
      feeds.set(id, feed)
      const read = () => {
        const change = source.getSnapshot().change
        onDelta?.(id, change)
        const at = errors.get(id)
        if (change?.kind === 'replace') { errors.delete(id); recentSystemErrors.delete(id) }
        if (at !== undefined && (change?.entries ?? []).some(entry => entry.event?.time >= at && ['user/message', 'assistant/attempt', 'turn/end'].includes(entry.event?.type))) { errors.delete(id); recentSystemErrors.delete(id) }
        feed.signal = reduceLiveSignal(feed.signal, change, clock()); emit()
      }
      feed.stop = source.subscribe(read)
      // Only this initial read materializes the existing tail; live updates use the delta.
      feed.signal = reduceLiveSignal(undefined, { kind: 'replace', entries: source.getSnapshot().entries }, clock())
    }
    emit()
  }
  const receiveError = (id: string) => { if (!closed && targets.includes(id)) { errors.set(id, clock()); recentSystemErrors.delete(id); recentSystemErrors.set(id, clock()); if (recentSystemErrors.size > 32) recentSystemErrors.delete(recentSystemErrors.keys().next().value!); emit() } }
  systemErrorListeners.add(receiveError)
  reconcile()
  return { reconcile, dispose() { closed = true; systemErrorListeners.delete(receiveError); errors.clear(); for (const feed of feeds.values()) feed.stop(); feeds.clear() } }
}
