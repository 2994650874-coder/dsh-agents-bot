# 模块2 · 主窗口双Bot（工程手册）

> 本模块负责DSH主页面内的主Bot与消息Bot，以及侧栏/主窗口显式切换。
> 当前状态与安装事实分别核对，不将候选视为已安装。
>
> 环境：DSH Desktop `0.2.2-rc.3` ／ Node `22.23.2` ／ Windows ／ profile `desktop`

---

## 当前能力

主Bot和消息Bot仍显示在DSH主窗口内，不是独立操作系统窗口。两个Bot和侧栏关机动画由同一个透明跨站子页绘制；主页面保留拖动、点击、状态文字、待处理提醒和外观编辑。每个官方角色的动画循环在子页内运行，侧栏关闭不销毁主窗口动画层。G4真实故障恢复、G5连续流式性能仍待验。

## 维护定位

| 想改什么 | 入口 |
|---|---|
| 双Bot布局、拖动、交互 | plugin/src/client/MainOverlayG2.tsx |
| 活动与外观输入 | client/overlaySessionData.ts、store.ts、look.ts |
| 透明动画层、侧栏关机锚点 | client/MainAnimationLayer.tsx |
| 跨站生命周期与官方角色 | client/IsolatedGrid.tsx、isolation/main.jsx、client/Bot.tsx |
| 拖动/唤醒覆盖顺序 | client/visualSignals.ts |
| 侧栏返回、注册与显式切换 | client/index.tsx、AvatarPanel.tsx |

公共Host投影、实时阶段和动画目录与模块1共用。警示、失败与人工处理等待不能被拖动遮挡；卸载必须释放监听与动画循环。

## 验证与证据

日常先跑 npm test；其中 unified-animation-browser 覆盖共享子页、点击穿透、拖动、通知、警示、唤醒、缩放、断更和恢复。旧 overlay 试片保留历史布局判据，不作为当前动画挂载结构的权威。共享实现见[隔离动画层手册](../共享隔离动画层.md)。真实Desktop故障与真实持续流式的原始数据仍缺，模拟通过不代签。

隔离评测（本机工程资料）保留原始数据。旧实施审计（本机工程资料）保留G0～G5原始判据及来源；其中旧引擎、共享帧泵和装机版本不得覆盖当前架构。
