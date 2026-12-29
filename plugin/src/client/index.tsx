import type { Context } from './hostContext'
import { Closet, bindClosetWidth } from './Closet'
import { GuideIcon } from './GuideIcon'
import { Companion } from './Companion'
import { setSidebarNavigator } from './mainOverlayMode'
import { PET_STYLE } from './petStyle'
import { STYLE } from './style'
import { bindSignalSessions } from './useLiveSignals'
import { bindSystemErrorRemote } from './liveSignals'

/**
 * tab 类型 id。
 *
 * 必须全局唯一；包名是宿主的自然取值。这个 id 同时也是正文与标题
 * 注册时用的 key —— 三处必须一致，否则正文找不到席位。
 */
const TAB_ID = 'dsh-agents-bot'

/** kind：`openTab('agentsBot')` 用它点名。同一 kind 只能有一份 builtin。 */
const TAB_KIND = 'agentsBot'

/** 引导页入口与 tab 标题的文案。 */
const TITLE = '我的衣橱'
const DESC = '调整对话伴侣的外观、停靠方式与动作。'

export const inject = ['slots']

/** 样式只注入一次，靠 data 标记去重。 */
function installStyle(): void {
  if (typeof document === 'undefined') return
  if (document.querySelector('style[data-plugin-css="dsh-agents-bot"]')) return
  const tag = document.createElement('style')
  tag.dataset.plugin = 'dsh-agents-bot'
  tag.dataset.pluginCss = 'dsh-agents-bot'
  tag.textContent = STYLE + PET_STYLE
  document.head.appendChild(tag)
}

export function apply(ctx: Context): void {
  installStyle()
  ctx.inject(['sessions'], scope => bindSignalSessions(scope.sessions))
  ctx.inject(['remote'], scope => bindSystemErrorRemote(scope.remote))

  // 主窗口仅注册当前会话伴侣。
  const disposeOverlay = ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register(
      { name: 'shell.overlay', id: 'dsh-agents-bot.main-overlay-g0' },
      Companion
    )
  )
  ctx.effect(() => () => {
    if (typeof disposeOverlay === 'function') disposeOverlay()
  }, 'agent-avatar: G2 explicit main overlay registration')

  // Public navigation service survives the sidebar body being hidden or destroyed.
  // DSH rc.5 exposes the same action used by its native resize handle.
  ctx.inject(['layout'], scope=>{
    const actions=scope.layout?.panels
    if(typeof actions?.setRightbar!=='function')return
    bindClosetWidth(px=>actions.setRightbar?.(px))
    return ()=>bindClosetWidth()
  })
  ctx.inject(['sidebarRight'], scope => {
    const service = scope.sidebarRight
    if (!service) return
    setSidebarNavigator((kind, options) => service.openTab(kind, options))
    return () => setSidebarNavigator(undefined)
  })

  /**
   * 右栏注册。
   *
   * 里面每一步都单独 try/catch 收集 disposer：宿主在注册表/席位还没就绪时
   * 会抛错，这时要能把已经成功的部分收回去，而不是留下半截注册。
   */
  const disposeRight = ctx.inject(['sidebarRightTabs'], scope => {
    const registered: (() => void)[] = []
    const track = (d: unknown): void => {
      if (typeof d === 'function') registered.push(d as () => void)
    }

    try {
      const tabs = scope.sidebarRightTabs
      if (tabs === undefined || typeof tabs.register !== 'function') return

      // 1) 类型定义。没有 `patterns` —— 这是「页类型」而不是「资源类型」，
      //    它不对应 `dsh-resource://` 地址，只能按 kind 打开。
      track(
        tabs.register({
          id: TAB_ID,
          kind: TAB_KIND,
          title: () => TITLE,
          guide: [
            {
              order: 30,
              title: () => TITLE,
              description: () => DESC,
              /*
               * 入口卡片的图标。不给的话宿主用内置立方体占位符，
               * 跟「活动 AI」毫无关系。`GuideIcon` 是一个只收
               * `{ size, className }` 的 React 组件，契约见那个文件。
               */
              icon: GuideIcon
            }
          ]
        })
      )

      // 2) 正文。用 slots.inject：席位由别的包声明，声明没出现时直接
      //    register 会失败；inject 会在每次声明生命周期内重跑。
      //    面板要的三个数据 hook 都是该席位的标准注入属性，不用自己接。
      track(
        scope.slots.inject('sidebar.right.pane.tab', () =>
          scope.slots.register(
            { name: 'sidebar.right.pane.tab', key: TAB_ID },
            Closet
          )
        )
      )

      // 3) tab 标题。不给也能显示打开时捕获的 title()；显式注册是为了
      //    和正文共用同一个 key，并留一个将来加图标的位置。
      track(
        scope.slots.inject('sidebar.right.pane.tab.title', () =>
          scope.slots.register(
            { name: 'sidebar.right.pane.tab.title', key: TAB_ID },
            function AvatarTitle() {
              return <span>{TITLE}</span>
            }
          )
        )
      )
    } catch {
      // 半截注册必须收回，否则下次重跑会撞「同一 id 第二次注册抛错」
      for (const d of registered) d()
      return
    }

    return () => {
      for (const d of registered) d()
    }
  })

  ctx.effect(() => () => {
    disposeRight?.dispose?.()
  }, 'agent-avatar: right sidebar registration')
}
