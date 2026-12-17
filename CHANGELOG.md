# 更新日志

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 的写法；版本号采用 [Semantic Versioning](https://semver.org/lang/zh-CN/)。在 1.0 前，接口和插件清单仍可能随 DSH 的快速变化调整。

## [0.1.0] - 2026-12-17

首个公开插件版本。

### 新增

- `dsh-prose-checkup` DSH bundle：会话输入框工具行触发按钮、左侧栏固定入口、独立整页。
- 本地确定性体检引擎：模板骨架、空评价与夸张、行话、待核实的主张、程度词五组线索；行/列位置、可筛选分组、受保护区跳过、条数上限与真实总数。
- 三档改写力度（轻修 / 标准 / 深改）与可复制的「给 DeepSeek 的改写单」。
- Host 工具 `prose_checkup` 和 `prose_brief`，与面板共用 `lib/core.js`。
- 同源本地 RPC `POST /dsh-prose-checkup/api`（`health` / `analyze` / `brief`），带方法、来源、请求体大小和错误码处理。
- 随插件挂载的 `zh-de-ai-writing` Skill，使用宿主 `skills` 服务的 runtime 注册。
- 中英文字典；面板的键盘操作、焦点回归、关闭保留状态、移动端独立页适配。
- 26 项 `node:test` 测试、隔离 DSH `0.3.0-rc.3` 上的 UI 验收与截图；Windows 桌面端安装记录。
- MIT 许可、贡献指南、安全说明与开源前的隐私清理：公开包只带通用语气原则，不带私人语气画像或私人对话摘录。

### 已知限制

- 仅基于规则，不做语义理解或作者鉴定；不保证覆盖所有套路，也可能误报。
- 不直接改写，不调用模型；改写质量和是否保留细节取决于后续模型与上下文。
- 文本上限 12000 字符；最多展示 100 条线索。
- 在 DSH `0.3.0-rc.3` 的测试环境验证；更旧/更新版本的插件 API 可能不同。
