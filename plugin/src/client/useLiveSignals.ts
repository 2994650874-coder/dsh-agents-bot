import { useEffect, useState } from 'react'
import { watchLiveSignals, type SessionChange, type LivePhase, type SessionService } from './liveSignals'
let sessions: SessionService | undefined
export function bindSignalSessions(service: SessionService) {
  sessions = service
  return () => { if (sessions === service) sessions = undefined }
}
export function useLiveSignals(ids: readonly string[], onDelta?: (id: string, change: SessionChange) => void): ReadonlyMap<string, LivePhase> {
  const key = JSON.stringify(ids.slice(0, 9))
  const [phases, setPhases] = useState<ReadonlyMap<string, LivePhase>>(new Map())
  useEffect(() => {
    setPhases(new Map())
    const watcher = watchLiveSignals(() => sessions, JSON.parse(key), setPhases, Date.now, onDelta)
    const timer = window.setInterval(watcher.reconcile, 500)
    return () => { window.clearInterval(timer); watcher.dispose() }
  }, [key, onDelta])
  return phases
}
