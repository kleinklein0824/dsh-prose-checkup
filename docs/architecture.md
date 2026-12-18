# 架构

`dsh-prose-checkup` 是一个没有运行时 npm 依赖的 Cordis 插件。主体是宿主机入口、纯函数核心和浏览器客户端；另外按宿主能力可选接入 `commands` 与 `agent/pre-step`。它们共享同一份判断规则，分析数据沿本地进程或回环 web server 流动。只有用户已经填入并发送、或显式以命令/触发词把改写单送进会话时，文本才会进入模型上下文。

## 目录与职责

| 文件 | 职责 |
| --- | --- |
| `lib/core.js` | 导出 `PLUGIN_NAME`、`VERSION`、`LEVEL_INFO`、`GROUPS`、`analyzeText()`、`buildBrief()`、`formatAnalysis()`、`parseProseInvocation()`。纯函数；解析正则、扫描、保护区间、定位、汇总、拼 prompt、解析显式触发词、渲染文字版都在这里。 |
| `index.js` | Cordis 插件入口，`name = "dsh-prose-checkup"`、`inject = ["tools"]`。注册两个工具；有 `agent/pre-step` 时监听显式触发；用 `ctx.inject` 可选注册同源 RPC、内置 Skill 和 `/prose-checkup`。 |
| `client.js` | 由 DSH 的 web 客户端加载的浏览器模块。一个入口文件包含小图标、浮层、独立整页、表单与结果视图、填入输入框、剪贴板/焦点/键盘处理，以及 `dsh-pc-*` 命名空间的手工 CSS。 |
| `SKILL.md` + `references/` | 模型侧改写判断与示例。`SKILL.md` 是主指令，参考文件按需加载。 |
| `locale/zh.json`、`locale/en.json` | 菜单、面板、错误提示和元数据。客户端以键名查表；带 `{n}` 等占位符的文案在渲染时替换。 |
| `cordis.patch.yml` | DSH bundle 的挂载补丁，把 `dsh-prose-checkup` 应用到宿主组合。 |
| `eval/` | 工程评测闭环：`cases.json` 是 6 个合成用例，`scorer.mjs` 只查可机械验证的硬约束，`run.mjs` 支持离线契约检查（默认）、显式真实请求和保存输出重评。离线/CI 不调用外部模型。 |
| `scripts/verify-pack.mjs` | `npm run pack:check` 的纯 Node 校验器；从 `npm pack --dry-run --json` 检查公开文件白名单、必需文件、版本与包名，拦截 `.local.md`、测试、评测、脚本和 CI 泄漏。 |
| `test/` | `node:test` 测试。核心用合成中文样例；host 用假 `webServer`/skills/commands 注册器；`trigger.test.js` 覆盖触发词、pre-step 与命令；`client.test.js` 在 vm 中装载浏览器模块测试字典同源、文案与填入状态；`eval.test.js` 测评分器、请求/失败/重评与无 key 拒绝；另起真正本机 HTTP 服务器校验路由；清单测试校验 exports、语言包、版本/README/CHANGELOG 与打包白名单是否漂移。 |
| `.github/workflows/ci.yml` | push 到 `main`、PR 与手动触发的 CI：Ubuntu / Windows × Node 20 / 22，运行 `npm test`、`npm run check`、`npm run eval:offline`、`npm run pack:check`，不调用真实模型。 |

## 数据流

```text
浏览器（client.js）
  ├─ 本地草稿/力度/filter/brief 视图在 React state 内
  ├─ composer slot 的 inputActions.setDraft(brief.prompt)（不 submit）
  └─ POST /dsh-prose-checkup/api { method, args }
          │  同源校验、POST 校验、256 KiB 上限、JSON 解析
          ▼
    index.js 路由
          ├─ health
          ├─ analyze ──┐
          └─ brief ────┤
                       ▼
                 lib/core.js
                       ▲
模型工具 prose_checkup / prose_brief ─┘
                       ▲
/prose-checkup ────────┤ parseProseInvocation + buildBrief
          agent.steer(plugin:dsh-prose-checkup notice)

普通消息开头的显式触发
          agent/pre-step ── parseProseInvocation + buildBrief
          └─ 给本轮 enter 决策附加 plugin:dsh-prose-checkup 上下文
```

- `prose_checkup` 的 `execute()` 调 `analyzeText()`；`prose_brief` 调 `buildBrief()`。工具结果的文字渲染分别用 `formatAnalysis()` 或组装好的改写单说明。
- 客户端把 `level` 一并发送。`analyzeText()` 用它填 `level/levelLabel` 和默认提示；扫描命中与否独立于力度，不因“深改”多扣分。
- 改写由模型完成，不在这两个入口的数据流内。`buildBrief()` 只把原文、力度和线索装成纯文本 prompt，不在宿主侧调用任何模型 API。改写单和 Skill 都要求只交改写后的正文；效果或属性主张照原文保留为说法，不补证据，也不附“原文称/依据缺口”等校订旁白。
- 客户端从 `conversation.input.right` 得到 `useInput` 和 `inputActions`：`useInput` 只用于读取当前草稿，避免静默覆盖；点击填入时才调用 `setDraft(prompt)`，不改原文、不自动 `submit()`。`main` 整页 slot 没有 composer，所以只能复制。
- `/prose-checkup` 用命令输入而不是触发词解析力度和原文，`commandHandler()` 生成同一形状的 notice message，再 `agent.steer(message)` 送进当前会话。成功返回成功卡，没有可用 agent 或没有原文时返回错误卡，不调用模型。

## 显式触发的数据路径

- `parseProseInvocation(input)` 只在开头接受五个别名（`dsh-prose-checkup`、`prose-checkup`、`zh-de-ai-writing`、`人话体检`、`文风体检`），ASCII 大小写不敏感，可选「请/麻烦/帮我」「用/使用/调用」和 `@`。别名后必须是空白、标点或括号等边界；力度可接别名后，或放在 `【】`、`[]`、`（）` 等括号里。正文中间提到别名不命中。斜杠命令用 `{ requireTrigger: false }` 只解析可选力度前缀。
- `handlePreStep(payload, next)` 先 `await next()`；只在 `decision.kind === "enter"` 且 signal 未中止时，检查本轮 `payload.messages` 中 `role === "user"` 且 `source.kind === "user"` 的消息。每个命中的用户消息至多附加一条 notice，整体最多新增 3 条；原消息与决策不被修改，只返回扩展后的 `messages`。
- `/prose-checkup` 与上面的附加消息都经 `createNoticeMessage()`：ID 用 `crypto.randomUUID()`，角色是 `user`，正文为单个 text block，来源是 `{ kind: "plugin:dsh-prose-checkup", form: "notice", summary }` 并递归冻结。**不能**再用 `{kind:"plugin",plugin:...}` 包装，实际 session format v4 会以 producer-owned source kind 校验拒绝它；`plugin:<name>` 才合法。`source.kind !== "user"` 的 notice 不会再触发 pre-step，因此不会自循环，也不会被当成用户原文来体检。
- 普通触发会在前缀之外保留原文；notice 明确要求模型直接执行附上的改写单，不再问是否用插件。缺少原文、超过上限或本地体检异常时，notice 让模型转告原因，不虚构改写单。进入会话后的模型凭据错误由 DSH 展示，插件不重试也不外连。

## 扫描与定位

- **五组**：`template`（模板骨架）、`hollow`（空评价与夸张）、`jargon`（行话）、`evidence`（待核实的主张）、`degree`（程度词）。规则带 `priority`；重叠候选按 `priority` 升序（数值越小优先级越高）、匹配长度降序、起点升序选取，最后按原文起点输出。这样外层泛泛的“提升……”不会盖住内部的“颠覆性/全面升级”。新增 `bureaucratic-nominalization`、`bold-list-wall`、`internet-persona` 等保守线索。
- **保护先于命中**：先找围栏代码、行内代码，再在已保护视图上扫描 URL、Markdown 链接目标、HTML 标签、引用块与引号，命中起点若落在已有保护区就跳过；HTML 标签计入 `code`，不再算“链接”。引语不得跨空行，短修辞引号在无引语引导词时不按引文保护。落在保护区里的候选不输出；未闭合围栏把余下文本当代码。保护数量在 `stats.protected` 报告（保持 `code/link/quote` 三键兼容）。
- **位置**：`line`/`column` 从 1 开始，`start`/`end` 是 JavaScript 字符串的 UTF-16 偏移。emoji 带来的代理对不会把后续列号算歪；CRLF 按规范行切分。首尾空白被统一处理，空文本/纯空白返回 `EMPTY_TEXT`，超过 12000 字符返回 `TEXT_TOO_LONG`。
- **取舍保守**：效果/属性主张只标记缺依据的可能，不自动断言为假；证据只在当前句子的已脱敏文本里、±42 字符内查找，前句/URL/代码里的数字不豁免。比较或“从/由…到/至…”至少要有数字、数量＋单位或量纲。正则每条分析重新构造，避免共享 `g` 正则的 `lastIndex` 污染。
- **有上限但计数真实**：最多返回 100 条 `findings`，`shown` 是显示数，`total` 是去冲突后的真实总数，`truncated` 标明截断。`byGroup` 是每组真实计数，可用于筛选；超过上限的组里可能没有对应明细，界面明确说明。
- **确定性**：相同文本、力度得到相同结果；不读时钟、随机数、文件或环境。
- **保守规则与证据边界**：`bureaucratic-nominalization`、`bold-list-wall`（连续 3 条同类加粗标题列表，保护内容会打断计数）、`internet-persona` 只给可复查的线索；技术词/统计词（如“深度学习”“极大似然估计”“显著性”）不会仅因程度词表面形式被标记。引语不跨空行；短的不带句末标点且非“引导词+冒号”的修辞引号不整段保护，所以“赋能”“全面提升”仍会被检查。

改写单里的“体检线索”最多摘 12 条并提示另有几条，这不是截断原文；原文完整放进 prompt。**默认改写只给改写后的正文**：不得加标题、前言、事实核查、依据缺口、置信度、删改说明或任何文末备注，也不要复述体检线索。无数据的效果或属性主张保留为原文的说法，去掉空程度词，但不在正文里添加“原文称”“作者认为”“依据不足”等提醒；原文已有来源、条件或不确定性要留下，不补数据，也不把“改善”写成“解决”。只有用户明确要求审校、差异或事实核查时，才把原因另列，且不混入要交付的正文。

插件只生成改写单和上下文，**不拦截或清洗模型回复**，所以不能保证任意模型都遵守纯正文约束；提示词、Skill、示例与回归测试共同消除插件自身曾经要求的附注。若某次回复仍带审校说明，这属于模型未遵从，可在对话中要求“只保留改写后的正文”，或改用更遵从指令的模型。

## Host 入口与失败边界

`apply(ctx, config)` 的大致顺序：

1. `config.enabled === false` 时立即返回，不产生注册。
2. 向 `tools` 注册两个工具；如果有 `ctx.effect`，用它可以回收注册。
3. 可选地 `ctx.inject(['webServer'], ...)` 注册 RPC；没有 web 的 headless profile 不需要等 webServer，工具仍能用。
4. 可选地 `ctx.inject(['skills'], ...)` 注册 `zh-de-ai-writing`。失败只记一条 warning，不阻断工具和面板；注册返回宿主给的作用域 disposer，卸载时注销。
5. 有 `ctx.on` 时注册 `agent/pre-step` 监听；有 `ctx.inject` 时独立地等 `commands` 服务注册 `/prose-checkup`。没有 `commands` 或事件接口的宿主仍保留面板、工具和 Skill；没有 `skills` 的旧宿主路径也保留 RPC 兼容分支。
6. 较老宿主没有 `ctx.inject` 时用 `ctx.effect`/直接注册兼容；核心功能不依赖较新的可选服务。

**RPC (`POST /dsh-prose-checkup/api`)**：

| 情况 | HTTP | `code` |
| --- | --- | --- |
| 非 POST | 405 | `METHOD_NOT_ALLOWED` |
| `Origin` 的 host 不等于 `Host`（同源失败） | 403 | `FORBIDDEN_ORIGIN` |
| 请求体 > 256 KiB | 413 | `BODY_TOO_LARGE` |
| 非 JSON 对象 | 400 | `BAD_JSON` |
| 未知 `method` | 400 | `UNKNOWN_METHOD` |
| 核心输入不合法 | 200 JSON 中 `ok:false` | 例如 `EMPTY_TEXT`、`TEXT_TOO_LONG` |
| 意外异常 | 500 | `INTERNAL_ERROR` |

响应一律 `application/json; charset=utf-8`、`cache-control: no-store`。超限时排空请求但不在内存里无限缓冲，保证 413 能在同一 keep-alive 连接读到。请求鉴权/端口的绑定由宿主 web server 负责；插件不监听端口、不自行输出或保存访问日志。

**Skill 注册**使用宿主 `@deepseek-ai/dsh-skill` 的 `SkillRegistration` 形状：

```js
{
  name: 'zh-de-ai-writing',
  description: '…',
  content: BUNDLED_SKILL,
  source: 'plugin',
  resourceBase: { kind: 'directory', path: PLUGIN_ROOT },
}
```

注意 `resourceBase` 在当前宿主是带 `kind` 的联合类型（`{kind:'directory', path, host?}` / `{kind:'url', url}` / `{kind:'opaque', description}`），不是裸 `file:` URL 字符串。实际 DSH `0.3.0-rc.3` 的注册校验较宽松，错误形状可能在展示资源提示时才炸，所以测试直接断言这个形状。注册阅读 `SKILL.md` 的 frontmatter `name` / `description`，不把用户输入拼进指令或资源路径。

**客户端挂载**通过 `@deepseek-ai/dsh-client-ui-conversation` 注入，注册 `conversation.input.right`（输入框工具行的小触发按钮）、`sidebar.panellist`（左侧栏固定入口）、`main`（独立页面，key 为 `dsh-prose-checkup`）。打开独立页时用 CSS 顶到最上层；浮层用 `position: fixed` 和 `role="dialog"`/`aria-modal`，关闭时把焦点还给入口。关闭浮层不丢草稿/结果，**原文改变后旧体检结果标记为 stale**，重新体检才使用新原文。

**填入输入框**只出现在带 composer 的 slot：`CheckupExperienceWithInput` 用 `props.useInput` 订阅当前 `state.draft`，不把 hook 用在没有 composer 的整页上。空草稿点击一次即写入并（浮层中）关闭；非空草稿第一次点击只进入确认态并记住确认时的草稿快照，必须再次点击「覆盖草稿并填入」且草稿仍等于该快照才调用 `setDraft`。草稿变化会要求重新确认，若草稿已经与改写单相同则视为已填入。没有 `inputActions.setDraft` 时显示可读的不可用状态并保留复制入口。填入只改客户端本地输入框状态，不发送消息。

## 为什么不需要语料库或知识库

`analyzeText()` 只使用 `lib/core.js` 内人工维护的规则和固定算法；`buildBrief()` 只用原文、力度、规则线索和模板拼出提示词。没有语言模型、嵌入、向量索引、检索器、语料抓取或训练步骤，也不把规则命中当作者身份判断。模型只会在用户主动发送消息或显式触发之后，由 DSH 按配置提供方调用，并按随包的 `zh-de-ai-writing` Skill 改写。向模型开放工具或 Skill 不改变本地规则的可复现性。更完整的设计参考与非官方声明见 [README](../README.md#为什么不需要语料库或知识库)。

## 评测与验证边界

`npm run eval:offline` 把 6 个合成原文交给 `buildBrief()`，确认改写单要求纯正文并保留原文约束，再用人工合成的 `sampleOutput` 检查评分器会放行合格样例、拒绝“依据缺口”尾巴和删除必含事实的坏样例。它是工程契约回归，不是真实模型质量分数，也不证明某条规则没有误报；规则行为的正反例由 `test/core.test.js` 单独断言。

`npm run eval:real` 仅由用户显式启动，先检查 `PROSE_EVAL_API_KEY` / `DEEPSEEK_API_KEY`，再对每个用例发一次 chat completions 请求（`temperature: 0`、不自动重试），单个失败如实记录并返回非零退出；报告只写入被忽略的 `eval/results/`，不包含 key。保存后可用 `node eval/run.mjs --replay <report>` 在无网络条件下重新应用当前评分器。CI 与 `npm test` 从不调用真实模型。

## 本地性的精确说法

- 插件代码的 I/O 面：读自己的 `SKILL.md` 与资源路径；在宿主进程内注册服务；在 web 模式收到同源回环 HTTP 请求后解析内存 body。没有 `fetch`/`http.request` 外连，不写文件、不建数据库、不打分析结果日志。
- 浏览器状态在页面内存里（React state）。刷新/关闭页面即丢，插件没有 storage、cookie 或服务器持久化。输入法/OS/浏览器自身的剪贴板、拼写检查或崩溃转储不在此承诺内。
- 文本进入对话并发给模型，是 DeepSeek Harness 的会话行为，受用户选择的模型/网关控制。若不想让原文离开本机，不要把它发进模型对话；只使用本地面板体检不会触发模型。
- 细则见 [SECURITY.md](../SECURITY.md)（报告方式）和 [VALIDATION.md](../VALIDATION.md)（已验证/未验证范围）。

## 隐私与开源清理

最初的工作区实验版 `zh-de-ai-writing` 曾附带：

- 从本地会话整理的 `references/voice-profile.md`，含路径、样本条数、个人原话和具体措辞偏好；
- 少数以本机聊天或反馈为素材的示例；
- 研发验证里引用这些内容的记录。

**这些私人内容没有进入公开发行树。** 公开发行版做了三件事：

1. `references/voice-profile.md` 改为不含任何个人数据的通用“语气保留原则”。
2. 最可能带个人内容的示例改成明确的合成例子；验证记录只保留去标识后的方法、结论和修订。
3. 原私人画像在本地改名 `references/voice-profile.local.md`；`.gitignore` 忽略它，`package.json` 的 `files` 对 `references/` 做逐文件白名单，`npm pack` 不会带上。仓库使用 MIT 许可，贡献者不要提交个人数据；截图只用项目自带的合成样文。

因此公开 Skill 不承诺模拟某个特定人的口吻；它要求先听原稿和本轮要求。有私有 calibration 的用户可以自己把本地文件放到同目录，不会随包分发。
