// DSH 运行时提供这些服务。只声明本插件实际消费的接口。
import type { ComponentType } from 'react'
import type { Companion } from './Companion'
import type { SessionService, bindSystemErrorRemote } from './liveSignals'

type Dispose = () => void
type Slots = {
  'shell.overlay': typeof Companion
  'sidebar.right.pane.tab': ComponentType
  'sidebar.right.pane.tab.title': ComponentType
}
interface Services {
  sessions: SessionService
  remote: Parameters<typeof bindSystemErrorRemote>[0]
  layout: { panels?: { setRightbar?(width: number): void } }
  sidebarRight: { openTab(kind: string, options?: { paneId?: string }): void }
  sidebarRightTabs: { register?(def: Record<string, unknown>): Dispose }
}
export interface Context {
  inject<K extends keyof Services>(
    keys: [K],
    setup: (scope: Context & Pick<Services, K>) => void | Dispose,
  ): { dispose?(): void } | undefined
  effect(setup: () => Dispose, label: string): void
  slots: {
    inject(name: keyof Slots, setup: () => Dispose): Dispose
    register<K extends keyof Slots>(
      slot: { name: K; id?: string; key?: string },
      component: Slots[K],
    ): Dispose
  }
}
