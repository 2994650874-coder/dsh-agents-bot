# 官方动画引擎（维护导航）

> 当前唯一活动引擎为Grok Bot 1.0.1，负责配方、动作调度与SVG渲染。
> 当前状态与安装事实分别核对，不将候选视为已安装。
>
> 环境：DSH Desktop `0.2.2-rc.3` ／ Node `22.23.2` ／ Windows ／ profile `desktop`

---

| 内容 | 入口 |
|---|---|
| 引擎接入与不变量 | [官方引擎接入手册](官方引擎接入手册.md) |
| 唯一执行代码 | plugin/src/official/vendor/grok-bot-1.0.1.js |
| 提取方法与来源 | vendor/extract-engine.mjs、source.json |
| 适配与生命周期 | official/runtime.ts、client/Bot.tsx |
| 目录、中文名和迁移 | official/catalog.ts、client/look.ts |
| 53态配方和业务调用核对 | [XLSX附件](../../附件/官方53状态与信息绑定核对.xlsx) |
| 原生分析资料 | 原生包分析（本机工程资料） |
| 独立离线预览 | [动画预览](../../预览/官方GrokBot角色动画/本机动画预览.html) |

MIT 插件基座 bloub 及其版权声明保留，当前动画统一使用 Grok Bot 1.0.1 官方提取引擎。预览使用同一官方 vendor；官方提取代码的再分发授权仍待讨论。

定期对比官方新版先进入官方研究与升级流程（本机工程资料），保留旧基线再生成新版本差异报告。
