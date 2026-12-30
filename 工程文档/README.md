# Grokbot 开发与恢复

- [架构与源码入口](当前架构总览.md) · [伴侣与衣橱](模块/伴侣与衣橱.md) · [版本变更](阶段交付.md)
- [隔离动画层](模块/共享隔离动画层.md) · [引擎接入](引擎/官方引擎接入手册.md)

## 从 GitHub 恢复

在新目录克隆仓库。DSH 本地安装选择仓库内的 `plugin` 目录；该目录自带构建产物和中英文详情，无需运行 npm。若安装方式是目录链接，请保留此路径。安装包用户解压后选择 `package` 目录。显示偏好保存在 DSH 本地，Git 不同步个人配置。

开发使用 Node 22、npm、Chrome 或 Chromium。在仓库根目录执行以下命令。浏览器定位失败时，将 DSH_CHROME_PATH 设为浏览器可执行文件的完整路径。

~~~sh
npm ci
npm run check
node 工程工具/check-doc-links.mjs
~~~

check 将测试构建写入 .test-build/check。只想验证时无需覆盖已安装产物。旧研究笔记、个人日志和外部运行环境均不参与构建。

## 发布

1. 在独立工作副本修改源码和测试，更新 plugin/package.json 版本。维护 plugin/locale、plugin/docs、图标与仓库首页，确保说明与实际衣橱入口一致。
2. 在根目录运行 npm run check 和 npm run build。每次构建都会生成新的配对值，必须一起交付 plugin/lib 下的全部文件。
3. 在 plugin 目录运行 npm pack --ignore-scripts --pack-destination ../发行包。更新发行包/SHA256SUMS.txt 和首页下载链接，再从仓库根目录运行 node 工程工具/check-doc-links.mjs。
4. 检查归档中的清单、许可、语言文件、配图和构建产物。提交后在新目录重新克隆验证。更新已链接的运行目录后重载 DSH，检查双击衣橱、状态切换和偏好恢复。

旧版侧栏、双 Bot 与桌面实验仅供追溯。当前入口以本页和架构总览为准。
