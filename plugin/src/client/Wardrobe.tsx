import { Daily, useDailyLook, setDaily } from './Daily'
import { DockControls, useDock, setDock } from './dockPreferences'
import { BalancedChips } from './BalancedChips'
import {
  OFFICIAL_GROUPS,
  OFFICIAL_STATES,
  resolveOfficialShape,
  resolveOfficialExpression,
} from '../official/catalog'
import { COLOR_OPTIONS, EXPRESSION_OPTIONS, inkOf, SHAPE_OPTIONS } from './look'
import { SLEEP_OPTIONS } from './activities'
import {
  FPS_OPTIONS,
  setFps,
  setSleepMinutes,
  useUi,
  setLook,
  setPreviewShape,
  setPreviewExpression,
  setPreviewColor,
} from './store'
export function Wardrobe() {
  const { preview, enabled } = useDock()
  const fps = useUi('fps'),
    sleepMinutes = useUi('sleepMinutes')
  const labels: Record<string, string> = {
    Lifecycle: '活动状态',
    Reactions: '情绪反应',
    Morphs: '变形特效',
    Product: '产品动作',
    Brand: '品牌展示',
  }
  return (
    <div className="davs">
      <DockControls />
      <Outfit />
      <section className="davs-section davs-state-browser" aria-label="姿态展示">
        <div className="preview-title">
          <h4 className="davs-title">姿态展示</h4>
          {preview && (
            <button className="davs-chip" onClick={() => setDock({ preview: undefined })}>
              恢复跟随
            </button>
          )}
        </div>
        <p className="davs-desc">
          {enabled ? '点击预览，再点一次或关闭衣橱即可恢复。' : '开启对话伴侣后可预览动作。'}
        </p>
        {OFFICIAL_GROUPS.map((group) => (
          <section className="davs-state-group" key={group.id}>
            <h5>{labels[group.id]}</h5>
            <BalancedChips count={group.states.length}>
              {group.states.map((id) => (
                <button
                  disabled={!enabled}
                  type="button"
                  key={id}
                  data-preview-state={id}
                  aria-pressed={preview === id}
                  title={id}
                  className={'davs-chip' + (preview === id ? ' is-on' : '')}
                  onClick={() => setDock({ preview: preview === id ? undefined : id })}
                >
                  {OFFICIAL_STATES.find((item) => item.id === id)?.label ?? id}
                </button>
              ))}
            </BalancedChips>
          </section>
        ))}
      </section>
      <details className="davs-section">
        <summary>休眠与帧率</summary>{' '}
        <div className="davs-section">
          <h4 className="davs-title">休眠</h4>
          <div className="davs-chips">
            {SLEEP_OPTIONS.map((o) => (
              <button
                key={o.id}
                className={`davs-chip${sleepMinutes === o.id ? ' is-on' : ''}`}
                onClick={() => setSleepMinutes(o.id)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <div className="davs-section">
          <h4 className="davs-title">帧率</h4>
          <div className="davs-chips">
            {FPS_OPTIONS.map((o) => (
              <button
                key={o.id}
                className={`davs-chip${fps === o.id ? ' is-on' : ''}`}
                onClick={() => setFps(o.id)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      </details>
    </div>
  )
}
export function Outfit() {
  const base = useUi('look'),
    look = useDailyLook()
  return (
    <div className="davs-section">
      <h4 className="davs-title">外观</h4>
      <Daily />
      <h5>身形</h5>
      <BalancedChips count={Object.keys(SHAPE_OPTIONS).length}>
        {Object.entries(SHAPE_OPTIONS).map(([id, label]) => (
          <button
            key={id}
            className={`davs-chip${resolveOfficialShape(look.shape) === id ? ' is-on' : ''}`}
            onClick={() => {
              setDaily('shape', false)
              setLook(undefined, { ...base, shape: id })
              setPreviewShape(null)
            }}
          >
            {label}
          </button>
        ))}
      </BalancedChips>
      <h5>颜色</h5>
      <div className="davs-chips">
        {Object.entries(COLOR_OPTIONS).map(([id, label]) => (
          <button
            key={id}
            className={`davs-chip${look.color === id ? ' is-on' : ''}`}
            onClick={() => {
              setDaily('color', false)
              setLook(undefined, { ...base, color: id })
              setPreviewColor(null)
            }}
          >
            <i className="color-dot" style={{ background: inkOf(id) }} />
            {label}
          </button>
        ))}
      </div>
      <h5>默认表情</h5>
      <BalancedChips count={Object.keys(EXPRESSION_OPTIONS).length}>
        {Object.entries(EXPRESSION_OPTIONS).map(([id, label]) => (
          <button
            key={id}
            className={`davs-chip${resolveOfficialExpression(look.expression) === id ? ' is-on' : ''}`}
            onClick={() => {
              setLook(undefined, { ...base, expression: id })
              setPreviewExpression(null)
            }}
          >
            {label}
          </button>
        ))}
      </BalancedChips>
    </div>
  )
}
