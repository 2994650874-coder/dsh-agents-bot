# 模块1 · 侧栏监控（工程手册）

> 本模块负责1～9格会话监控、显示数据筛选与跨站子页播放。
> 当前状态与安装事实分别核对，不将候选视为已安装。
>
> 环境：DSH Desktop `0.2.2-rc.3` ／ Node `22.23.2` ／ Windows ／ profile `desktop`

---

## 边界和入口

| 职责 | 源码 |
|---|---|
| 侧栏布局、监控与外观交互 | plugin/src/client/AvatarPanel.tsx、Panel.tsx |
| 队列、顺位和配置 | client/monitorQueue.ts、store.ts（presetPositionFor 等顺位逻辑） |
| 会话和持久投影读取 | client/agents.ts、derive.ts |
| 实时阶段 | client/liveSignals.ts、useLiveSignals.ts |
| 父侧显示快照 | client/bridgeSnapshot.ts |
| 子页协议和播放 | isolation/protocol.mjs、main.jsx |
| 资源服务 | host/isolationStatic.ts |

父侧持有真实会话和控制权；跨站快照只包含随机标识、通用名称、活动枚举与显示配置。子页不能读取聊天正文、工具参数或真实身份。Host持久投影和实时阶段由模块1/2共用，不各建一套。两种模式也复用[隔离动画层](../共享隔离动画层.md)的资源服务、校验协议和子页入口；稳定状态每种模式只挂载一个子页，切换时卸载并重新握手。

## 验证

当前 npm test 覆盖严格快照、归属门禁、队列、顺位、官方渲染、浏览器子页与信号绑定。改协议同时核对父侧、子页和测试。跨站播放仍共享机器CPU/GPU，不能宣称零竞争。

[跨站方案及约束](跨站渲染与投影桥接实施方案.md)含历史验收证据；当前动画与信息桥以[架构总览](../../当前架构总览.md)为准。
