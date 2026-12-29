import type { SessionChange, LivePhase } from './liveSignals'
import type { SessionStatus, AvatarProjection } from './derive'
import { activityOfTool } from './activities'

export type Settlement = { at: number; result: 'done' | 'error' | 'idle' }
export function settlement(previous: Settlement | undefined, delta: SessionChange, now: number) {
  if (delta?.kind === 'replace') return undefined
  if (delta?.kind !== 'append') return previous
  for (const { event } of delta.entries ?? []) {
    if (event?.type === 'user/message' || event?.type === 'turn/start') previous = undefined
    if (event?.type !== 'turn/end') continue
    const kind = event.data?.reason?.kind
    previous =
      Number.isFinite(event.time) && now >= event.time - 1000 && now - event.time < 8000
        ? { at: event.time, result: kind === 'completed' ? 'done' : kind === 'error' ? 'error' : 'idle' }
        : undefined
  }
  return previous
}
export function chooseActivity(
  status: SessionStatus,
  proj: AvatarProjection | undefined,
  live: LivePhase | undefined,
  end: Settlement | undefined,
  now: number,
  sleep: boolean,
) {
  if (status?.pendingInteraction) return 'waiting'
  if (live === 'system-error') return 'system_error'
  if (proj && proj.errorAt > 0 && now - proj.errorAt < 8000)
    return proj.errorKind === 'http' ? 'warning' : 'error'
  if (live === 'streaming' && status.running) return live
  if (proj && proj.compacting) return 'compacting'
  if (proj && proj.tools > 0 && proj.tool)
    return proj.tool === 'web_fetch' ? 'reading' : activityOfTool(proj.tool)
  if (status.running) return live ?? 'working'
  if (proj && proj.bg > 0) return 'background'
  if (end && now - end.at < 8000) return end.result
  return sleep ? 'sleep' : 'idle'
}
