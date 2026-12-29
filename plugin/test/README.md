> 0.5.0 维护入口见 [架构总览](../../工程文档/当前架构总览.md)。下文保留旧版记录，涉及侧栏监控和双 Bot 的内容仅供历史回归。

# 测试入口

当前默认回归以 plugin/package.json 的 test 列表为准，包含官方引擎、快照、队列、顺位、实际浏览器子页和信息绑定，共36项。

main-overlay、isolation-controls 等浏览器脚本是按能力选用的补充验证，须核对依赖、端口与宿主条件；不在默认集合内不等于已经执行。旧 smoke-engine、morph、rotation、overlay 等面向旧引擎的脚本不再是当前动画验收入口，历史依赖在 历史归档/restricted-web-history 中。

宿主和客户端冒烟默认读取 plugin/lib（已安装包）；验证候选时须设置 GROKBOT_TEST_HOST_LIB / GROKBOT_TEST_CLIENT_LIB 指向对应候选，不能把运行包测试说成候选测试。
