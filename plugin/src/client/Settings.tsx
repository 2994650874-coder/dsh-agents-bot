import { DockControls } from './dockPreferences'
/**
 * 设置页：通用配置。
 *
 * ── 它在哪 ──────────────────────────────────────────────────────────
 * 「设置 → 插件 → dsh-agents-bot」详情页里，描述与组件列表之间。
 * 走的是 `plugins.bundle.config` slot（keyed，键 = 包名），和官方那几个
 * 设置页、以及 dsh-connect-workbuddy 同一个位置 —— 不是 `plugins.item`
 * （那个是「官方插件」分组里的卡片，只有官方四个页面用）。
 *
 * ── 为什么这里只有「通用」的东西 ────────────────────────────────────
 * 分界线一句话：**设置页是对整个通用的，右栏留下的是针对个体的。**
 *
 *  · 帧率、每个活动配哪个动画、休眠阈值 = 「这台机器上所有 agent 都这样
 *    反应」→ 配置，放这里
 *  · 身形、配色、表情 = 「我喜欢这个 bot 长这样」→ 审美，留右栏
 *
 * 试片也在这里，因为它服务于「动画映射」—— 配置和预览必须挨着，
 * 否则配完要来回切。右栏的格子本身就在实时显示真实状态，不需要第二个
 * 预览位。
 *
 * ── 为什么不走宿主设置文档（configForms）──────────────────────────────
 * 官方设置页和 workbuddy 都通过 `ctx.configForms` 把偏好写进宿主设置
 * 文档。那是因为它们管的是 **Host 侧行为**（provider、执行器超时），
 * Host 必须读到。
 *
 * 这里的帧率和动画映射是**纯渲染偏好**，Host 不需要知道。所以继续用
 * localStorage（帧率本来就在那儿），换来三件事：
 *  1. 不依赖 `configForms` 服务 —— 它缺席时页面照样能用
 *  2. 不用处理 `whileServed` 的异步镜像（workbuddy 为此踩过 issue #46：
 *     镜像晚到导致绑定永远 unavailable，勾选框点了没反应）
 *  3. 不在「设置 → 插件」里多出一份重复的通用表单
 *
 * 代价：换一台机器不跟着走。对「我喜欢这个 bot 长这样」这类偏好，
 * 这恰恰是想要的行为。
 *
 * ── 一条硬约束 ──────────────────────────────────────────────────────
 * **不要在这里读 `useSessions` / `useSessionStatus`。** 设置页是 root
 * 作用域的 slot，没有 session 绑定；那几个 hook 是 per-session 的。
 * 预览用的 bot 只需要 store 里的配置，不需要真实 agent。
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Bot } from './Bot'
import { BalancedChips } from './BalancedChips'
import { OFFICIAL_GROUPS, OFFICIAL_STATES, resolveOfficialShape, resolveOfficialExpression } from '../official/catalog'
import {
  ACTIVITY_LABEL,
  ACTIVITY_ORDER,
  ANIMATION_OPTIONS,
  DEFAULT_ROTATION,
  MAX_PLAYS,
  MAX_ROTATION_ITEMS,
  MIN_PLAYS,
  SLEEP_OPTIONS,
  type Activity,
  type Rotation
} from './activities'
import { COLOR_OPTIONS, EXPRESSION_OPTIONS, inkOf, PRESET_MAX, PRESET_MIN, SHAPE_OPTIONS } from './look'
import {
  addPresetRow,
  DWELL_OPTIONS,
  FPS_OPTIONS,
  playRotationInPreview,
  presetChanged,
  previewSlotOf,
  removePresetAt,
  resetAllRotation,
  resetPreset,
  resetRotation,
  rotationChanged,
  setDwellMs,
  setFps,
  setLook,
  setPresetAt,
  setPreview,
  setPreviewColor,
  setPreviewExpression,
  setPreviewShape,
  setRotation,
  setSleepMinutes,
  stopPreviewRotation,
  useUi
} from './store'

/**
 * 动画 id → 中文名。用 `ANIMATION_OPTIONS` 推，不另列。
 */
const ANIMATION_LABEL = new Map(ANIMATION_OPTIONS.map((o) => [o.id, o.label]))

/**
 * 点了要先确认一次的按钮（二级确认）。
 *
 * ── 为什么需要它（2026-10-31）────────────────────────────────────────
 * 用户：「动画映射和自动分配顺位的恢复默认都增加一个二级确定，不然很容易
 * 点到」。
 *
 * 这不是多余的谨慎：这两个按钮都是**一键抹掉全部手工配置**，而且它们就躺在
 * 收起胶囊左边 —— 想点「收起」时手指偏一格就中了。`恢复默认` 一旦点下去
 * 没有撤销，也没有二次机会（旧值直接被覆盖）。
 *
 * ── 为什么不用 window.confirm ────────────────────────────────────────
 * 原生弹窗会**阻塞渲染线程**，而设置页里有一个 60fps 的预览 bot 在跑；
 * 弹窗期间它停住，关掉之后跳一帧。用内联的两段式按钮就没有这个问题，
 * 而且样式和页面一致。
 *
 * ── 交互 ─────────────────────────────────────────────────────────────
 * 第一次点 → 文字变成确认语（红色边框），3 秒内再点才真的执行；
 * 超时或点别处就退回原样。不做成「两枚按钮并排」是因为标题行右侧空间
 * 只够一枚，硬塞会把它挤成两行。
 */
function ConfirmButton({
  className,
  label,
  confirmLabel,
  title,
  onConfirm
}: {
  className?: string
  label: string
  confirmLabel: string
  title?: string
  onConfirm: () => void
}) {
  const [armed, setArmed] = useState(false)

  /*
   * 3 秒后自动退回。为什么要超时：否则「误点一次」之后按钮进确认态并且
   * 一直停在那儿，下次再误点一下就真的执行了 —— 等于把防误触变成了延迟
   * 误触。收回的计时器必须在卸载/重新进入时清掉，否则会对着已卸载的组件
   * setState。
   */
  useEffect(() => {
    if (!armed) return
    const id = setTimeout(() => setArmed(false), 3000)
    return () => clearTimeout(id)
  }, [armed])

  return (
    <button
      className={`${className ?? ''}${armed ? ' is-armed' : ''}`}
      title={armed ? '再点一次才会执行' : title}
      onClick={() => {
        if (!armed) {
          setArmed(true)
          return
        }
        setArmed(false)
        onConfirm()
      }}
    >
      {armed ? confirmLabel : label}
    </button>
  )
}

export function SettingsPage() {
  return <OfficialSettings />
}

function OfficialSettings() {
  const fps = useUi('fps')
  const dwellMs = useUi('dwellMs')
  const sleepMinutes = useUi('sleepMinutes')
  const look = useUi('look')
  const previewShape = useUi('previewShape')
  const previewColor = useUi('previewColor')
  const previewExpression = useUi('previewExpression')
  const previewLook = { ...look, shape: previewShape ?? look.shape, color: previewColor ?? look.color, expression: previewExpression ?? look.expression }
  return <div className="davs">
    <OfficialPreview look={previewLook} />
    <DockControls /><Outfit />
    <PresetSection />
    <details className="davs-section"><summary>高级设置</summary>
    <div className="davs-section"><h4 className="davs-title">休眠</h4><div className="davs-chips">{SLEEP_OPTIONS.map(o=><button key={o.id} className={`davs-chip${sleepMinutes===o.id?' is-on':''}`} onClick={()=>setSleepMinutes(o.id)}>{o.label}</button>)}</div></div>
    <div className="davs-section"><h4 className="davs-title">帧率</h4><div className="davs-chips">{FPS_OPTIONS.map(o=><button key={o.id} className={`davs-chip${fps===o.id?' is-on':''}`} onClick={()=>setFps(o.id)}>{o.label}</button>)}</div></div>
    <div className="davs-section"><h4 className="davs-title">侧栏状态切换缓冲</h4><p className="davs-desc">减少短任务造成的快速闪切，不改变官方动作。仅作用于侧栏；关闭后直接跟随实时活动。</p><div className="davs-chips">{DWELL_OPTIONS.map(o=><button key={o.id} className={`davs-chip${dwellMs===o.id?' is-on':''}`} onClick={()=>setDwellMs(o.id)}>{o.label}</button>)}</div></div>
    </details>
  </div>
}

function OfficialPreview({look}: {look: Parameters<typeof Bot>[0]['look']}) {
  const [state, choose] = useState('idle')
  const labels: Record<string,string> = {Lifecycle:'活动状态',Reactions:'情绪反应',Morphs:'变形特效',Product:'产品动作',Brand:'品牌展示'}
  return <div className="davs-preview"><div className="davs-preview-bot"><Bot state={state} look={{...look,size:PREVIEW_SIZE}} paper="transparent" /></div><section className="davs-state-browser" aria-label="官方状态预览"><h4 className="davs-title">官方状态预览</h4><p className="davs-desc">点击状态即可预览；实际使用时由 DSH 活动自动选择。</p>{OFFICIAL_GROUPS.map(group=><section className="davs-state-group" key={group.id} aria-label={labels[group.id]}><h5>{labels[group.id]}</h5><BalancedChips count={group.states.length}>{group.states.map(id=><button type="button" key={id} data-preview-state={id} aria-pressed={state===id} title={id} className={`davs-chip${state===id?' is-on':''}`} onClick={()=>choose(id)}>{OFFICIAL_STATES.find(item=>item.id===id)?.label ?? id}</button>)}</BalancedChips></section>)}</section></div>
}


function PresetSection() {
  const preset = useUi('preset')
  const look = useUi('look')
  const changed = presetChanged()
  const [expanded, setExpanded] = useState(false)

  /** 能选的图案 / 配色 / 表情：全部（包括默认不在表里的水滴、拱门、墨黑）。 */
  const shapeOpts = Object.entries(SHAPE_OPTIONS)
  const colorOpts = Object.entries(COLOR_OPTIONS)
  const exprOpts = Object.entries(EXPRESSION_OPTIONS)

  const tooFew = preset.length < PRESET_MAX

  return (
    /* 和「动画映射」同一种外壳：圆角边框 + 标题行右侧工具区。
       v0.3.11 起两块真正长得一样 —— 之前只有动画映射有壳、收起胶囊
       还沉在标题下面，用户要求「收起挪到和动画映射一样的位置」。 */
    <section className="davs-card" data-block="preset">
      <div className="davs-card-head">
        <div>
          <h4 className="davs-title">自动分配顺位</h4>
          <p className="davs-desc">
            加第 N 个格子时，它长什么样 —— 每行一个「形状 + 配色 + 表情」。
            第 1 格永远是当前窗口，由右栏的「外观 · 全局」决定，不在这里。
            所以 {PRESET_MAX} 行正好覆盖第 2~{PRESET_MAX + 1} 格。
            行数少于格子数会「从头重复」。
          </p>
        </div>
        <div className="davs-card-tools">
          {/* 无条件显示，理由同「动画映射」那一处：烧录后 `changed` 恒为 false，
              带条件的按钮会永远消失。见那段长注释。 */}
          <ConfirmButton
            className="davs-btn"
            label="恢复默认"
            confirmLabel="确认恢复顺位？"
            title={changed ? '恢复成默认顺位（当前已改）' : '恢复成默认顺位（当前没有改动）'}
            onConfirm={resetPreset}
          />
          <button
            className={`davs-chip davs-chip-toggle${expanded ? ' is-on' : ''}`}
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? '收起这一块' : '展开这一块'}
          >
            {expanded ? '收起' : '展开调整'}
          </button>
        </div>
      </div>

      {expanded ? (
        <>
          <div className="davs-rows davs-rows-preset">
            {preset.map((slot, i) => (
              <div className="davs-row" key={i}>
                <div className="davs-row-name">
                  <span className="davs-row-label">第 {i + 2} 格</span>
                </div>

                <div className="davs-row-slots">
                  {/* 缩略图：图案 + 配色 + 表情的真实组合。size 24 足够分辨轮廓，
                      再大就把这一行撑成两行高。frozenAt 用「第一次眨眼前」，
                      这样眼睛是睁着的（否则可能撞上眨眼，看着像闭眼）。 */}
                  <span className="davs-preset-thumb" title="这一格的实际样子">
                    <Bot
                      state="idle"
                      look={{
                        ...look,
                        shape: slot.shape,
                        color: slot.color ?? look.color,
                        expression: slot.expression,
                        size: 24
                      }}
                      frozenAt={0.9}
                      paper="transparent"
                    />
                  </span>

                  <select
                    className="davs-select"
                    value={slot.shape}
                    onChange={(e) => setPresetAt(i, { shape: e.target.value })}
                    title={`第 ${i + 2} 格用哪个形状`}
                  >
                    {shapeOpts.map(([optId, label]) => (
                      <option key={optId} value={optId}>
                        {label}
                      </option>
                    ))}
                  </select>

                  {/* 配色：下拉里只有色名，真实颜色看左边缩略图。 */}
                  <select
                    className="davs-select davs-select-color"
                    value={slot.color ?? look.color}
                    onChange={(e) => setPresetAt(i, { color: e.target.value })}
                    title={`第 ${i + 2} 格用哪个配色`}
                  >
                    {colorOpts.map(([optId, label]) => (
                      <option key={optId} value={optId}>
                        {label}
                      </option>
                    ))}
                  </select>

                  <select
                    className="davs-select"
                    value={slot.expression}
                    onChange={(e) => setPresetAt(i, { expression: e.target.value })}
                    title={`第 ${i + 2} 格用哪个表情`}
                  >
                    {exprOpts.map(([optId, label]) => (
                      <option key={optId} value={optId}>
                        {label}
                      </option>
                    ))}
                  </select>

                  {/* 「试播」：把这一行原样搬到上面的试片里 —— 图案 + 配色 + 表情
                      一次全带过去。用户原话：「每一行后面都追加一个试播，
                      然后直接反馈到预览去，这样就不用回到窗口去观察了」。 */}
                  <button
                    className="davs-btn davs-btn-try"
                    onClick={() => previewSlotOf({ ...slot, color: slot.color ?? look.color })}
                    title="把这一行的样子放到上面的试片里看"
                  >
                    试播
                  </button>

                  <button
                    className="davs-icon"
                    onClick={() => removePresetAt(i)}
                    disabled={preset.length <= PRESET_MIN}
                    title={preset.length <= PRESET_MIN ? `至少保留 ${PRESET_MIN} 行` : '去掉这一行'}
                  >
                    −
                  </button>
                </div>
              </div>
            ))}

            {preset.length < PRESET_MAX ? (
              <div className="davs-row davs-row-add">
                <div className="davs-row-name">
                  <span className="davs-row-label davs-row-label-dim">
                    第 {preset.length + 2} 格
                  </span>
                </div>
                <div className="davs-row-slots">
                  <button className="davs-icon davs-order-add" onClick={addPresetRow} title="加一行">
                    ＋
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          {/* 「当前几行」只在展开时才有意义（收起时下面那句摘要已经说了），
              所以留在内容里，不占标题行。 */}
          <p className="davs-fold-note">
            当前 {preset.length} 行
            {tooFew ? ` · 少于 ${PRESET_MAX} 行，第 ${preset.length + 2} 格起会从头重复` : ' · 覆盖满 9 格'}
          </p>
        </>
      ) : (
        /* 和动画映射一样给一句摘要，避免「一片空白、不知道是收起来了还是坏了」 */
        <p className="davs-fold-note">
          已收起 · {preset.length} 行（第 2~{preset.length + 1} 格）
          {changed ? ' · 已改' : ''}
        </p>
      )}
    </section>
  )
}

const PREVIEW_SIZE = 288

export function Outfit(){
  const look=useUi("look")
  return (
    <div className="davs-section"><h4 className="davs-title">外观</h4><p className="davs-desc">官方动作会随活动自动变化；待机时使用默认表情。</p>
      <h5>形状</h5><BalancedChips count={Object.keys(SHAPE_OPTIONS).length}>{Object.entries(SHAPE_OPTIONS).map(([id,label])=><button key={id} className={`davs-chip${resolveOfficialShape(look.shape)===id?' is-on':''}`} onClick={()=>{setLook(undefined,{...look,shape:id});setPreviewShape(null)}}>{label}</button>)}</BalancedChips>
      <h5>颜色</h5><div className="davs-chips">{Object.entries(COLOR_OPTIONS).map(([id,label])=><button key={id} className={`davs-chip${look.color===id?' is-on':''}`} onClick={()=>{setLook(undefined,{...look,color:id});setPreviewColor(null)}} style={{borderBottomColor:inkOf(id)}}>{label}</button>)}</div>
      <h5>默认表情</h5><BalancedChips count={Object.keys(EXPRESSION_OPTIONS).length}>{Object.entries(EXPRESSION_OPTIONS).map(([id,label])=><button key={id} className={`davs-chip${resolveOfficialExpression(look.expression)===id?' is-on':''}`} onClick={()=>{setLook(undefined,{...look,expression:id});setPreviewExpression(null)}}>{label}</button>)}</BalancedChips>
    </div>
  )
}
