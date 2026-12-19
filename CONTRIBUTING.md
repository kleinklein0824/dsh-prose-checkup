# 参与贡献

谢谢愿意帮忙。这个项目很小，目标是把中文文风提示做得**可靠、可解释、可关掉**，而不是扩大成 AI 检测器。

## 本地开发

- 需要 Node.js ≥ 20（验证环境 Node 26.7、npm 12.0.2）；不需要安装依赖、不需要构建。
- 改完先跑：

  ```powershell
  npm test
  npm run check
  npm run eval:dry
  npm run eval:offline
  npm run pack:check
  ```

- `npm run eval:dry` 是 v0.8.0 的 19 组套件离线自检（含 `game-theory-deep-shell`、`workplace-plan-buzz`、`pseudo-depth-commentary`）：只读 `eval/cases.json` 与 `SKILL.md`、调用本地 `buildBrief()` 和评分器，检查提示词契约、样例、负向守卫（含反换壳分袋、均匀问句排比与换词免责）、规则线索回扫、结构信号前后观测、编辑幅度观测与三档梯度汇总，不联网、不需要 key，离线/CI 与提交前检查都走这条路径。提示词/契约/示范改动后需同步 `SKILL.md`、`references/examples.md`、`test/prose-contract.test.js`、`test/eval-suite.test.js` 与 `eval/run-eval.mjs` 的检查字符串；新增规则时必须补英文文案（纯 ASCII）与 `test/core.test.js` 的中英文正反例；新增结构信号时同步中英文文案、`stats`、客户端摘要与测试夹具。`eval/blind-judge.mjs`（`npm run eval:judge`）是仅开发者手动运行的三维单候选与 AB/BA 成对盲评辅助，不进 `files` 白名单，也**不要**加进 `npm test` 或 CI；它的离线自检是 `node eval/blind-judge.mjs --dry`（含 `--dry --compare` / `--dry --vs-source` 的报告校验；不读 key、不发请求、不写文件）。`npm run eval:offline` 是旧版 6 例 smoke 离线入口，也仍可运行。
- `npm run eval`（以及旧版 `npm run eval:real`）会按合成用例调用真实模型、可能产生费用，只由贡献者显式提供自己的 `EVAL_API_KEY` 后运行；逐例一次请求、`temperature: 0`、不自动重试，单例失败会记录并继续，全部硬检查通过才返回 0。默认只打印不含模型原文的摘要；`--out <路径>` 才写 JSON，写入 `eval/results/`（已被 `.gitignore` 忽略）。普通测试、CI、提交前检查都不调用真实模型。
- 改评测用例时只向 `eval/cases.json` 添加合成的、无隐私且有权使用的文本，并为它准备人工 `sampleOutput` 和正反守卫；不要放入真实用户原文、真实对话摘录或模型私有输出。`EVAL_API_KEY` 只放环境变量或本地密钥管理，不要写进脚本、命令行、issue 或提交。`eval/`、测试与脚本不随 `npm pack` 发布。
- 版本号、CHANGELOG 标题、README 的测试徽章与示例版本、VALIDATION 的计数、`package.json` 的 `files` 白名单都有自动漂移断言；改其中一处时同步其余文档，不要靠放宽断言绕过。
- 真实 DSH 中验收 UI 时，优先用临时 `DSH_HOME` 起一个隔离的 web profile；不要拿真实用户数据或桌面 profile 做破坏性测试。测试端口用 `--port 0` 或专用端口，并给临时目录写服务的 URL/token 留好清理边界，不要提交到仓库。

## 改规则时

1. 在 `lib/core.js` 里加/改规则，保持纯函数、确定性，不读文件、不联网、不调用模型。
2. 至少补一个会命中的真例句和一个不应命中的边界句；若改动重叠优先级、位置或保护逻辑，补对应的回归测试。
3. 规则提示要说“可能”“可留意”，不能把效果/属性主张直接判成假话或 AI 写作。涉及引用、代码、链接、数字和否定时尤其保守。
4. 只在 `client.js` 里重做展示，不要把一份扫描逻辑复制到客户端。
5. 用户可见文案同时改 `locale/zh.json` 与 `locale/en.json`，并同步 `client.js` 顶部内嵌的 `NESTED` 字典；`npm test` 会检查键集合和三份字典逐值一致。

## 改改写单、Skill 或示例时

- 默认改写**只交付改写后的纯正文**：不加标题、前言、事实核查、依据缺口、置信度、删改说明或“未保留”等前后附注。没有数据的属性或效果主张保留为原文的说法，去掉空程度词，但不补证据、不升格为已证实，也不在正文添加“原文称/依据不足”等审校旁白。
- 审校模式先列逐条意见，再在末尾固定标题下附一段完整、可直接复制的围栏定稿；只有用户明确要求“只要意见、不要成稿”时才省略定稿。审校附注不得混入改写正文，也不要用 JSON 双区块把它硬塞回默认对话输出。
- 同步检查 `lib/core.js` 的 `buildBrief()` 与规则提示、`index.js` 的触发/命令 wrapper、`SKILL.md`、`references/`、README 与 `test/prose-contract.test.js`。先跑 `npm test`，确保没有重新要求“文末说明”的旧契约。

## 改 UI 或 RPC 时

- 保留 `aria-*`、键盘关闭/确认、焦点返回、`inert`/隐藏态和 390px 宽独立页的无横向溢出。
- RPC 的方法名和错误码是接口的一部分；新增字段可向后兼容，删除/重命名要先在 `CHANGELOG.md` 记录。
- `enabled: false` 必须保持完全不注册。没有 `webServer` 或 `skills` 的 headless profile 仍应能加载工具。
- 触发词与 `/prose-checkup` 的变更要同步 `test/trigger.test.js` 和 README；触发只认用户消息开头，notice 的 `source.kind` 要是合法的 producer-owned 字符串，绝不能注入后再自触发。没有 `commands` 或事件服务的旧宿主仍要保留面板、工具与 Skill。
- 改填入输入框的行为时，保留「空草稿一次填入、非空草稿二次确认、草稿变化重新确认、不自动发送」以及无 composer 时的复制回退。验收脚本不要进发布包。

## 隐私红线

**不要提交**：私人语气画像、原始聊天记录、测试用的真实用户原文、个人目录绝对路径、API key/token（含 `EVAL_API_KEY`）、带账号信息的截图、`.env`、`.local`、`*.local.md`、真实的 `eval/results/` 输出。公开示例与评测用例必须是合成的。如果要在本机保留 `references/voice-profile.local.md`，确认它被 `.gitignore` 忽略，且 `npm pack --dry-run` 的文件清单里没有它。

发现隐私或安全问题，按 [SECURITY.md](SECURITY.md) 私下报告，不要先开公开 issue。

## 提交与许可

- 提交前查看 `git diff --check` 与 `git status`，只带本次修改；不要顺手重排大文件。
- commit 用清楚的一句话说明改动和原因（示例见 `git log`）。
- 贡献即表示同意以 [MIT License](LICENSE) 授权你的贡献；请不要加入你无权授权的文本、代码或图片。
