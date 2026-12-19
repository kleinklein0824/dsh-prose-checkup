# 架构

`dsh-prose-checkup` 是一个没有运行时 npm 依赖的 Cordis 插件。主体是宿主机入口、纯函数核心和浏览器客户端；另外按宿主能力可选接入 `commands` 与 `agent/pre-step`。它们共享同一份判断规则，分析数据沿本地进程或回环 web server 流动。只有用户已经填入并发送、或显式以命令/触发词把改写单送进会话时，文本才会进入模型上下文。

## 目录与职责

| 文件 | 职责 |
| --- | --- |
| `lib/core.js` | 导出 `PLUGIN_NAME`、`VERSION`、`LEVEL_INFO`、`GROUPS`、`analyzeText()`、`buildBrief()`、`formatAnalysis()`、`parseProseInvocation()`。纯函数；解析正则、扫描、保护区间、定位、汇总、拼 prompt、解析显式触发词、渲染文字版都在这里。 |
| `index.js` | Cordis 插件入口，`name = "dsh-prose-checkup"`、`inject = ["tools"]`。注册两个工具；有 `agent/pre-step` 时监听显式触发；用 `ctx.inject` 可选注册同源 RPC、内置 Skill 和 `/prose-checkup`。 |
| `client.js` | 由 DSH 的 web 客户端加载的浏览器模块。一个入口文件包含小图标、浮层、独立整页、表单与结果视图、填入输入框、剪贴板/焦点/键盘处理、场景预设芯片与结构线索摘要条，以及 `dsh-pc-*` 命名空间的手工 CSS。 |
| `SKILL.md` + `references/` | 模型侧改写判断与示例。`SKILL.md` 是主指令，参考文件按需加载。 |
| `locale/zh.json`、`locale/en.json` | 菜单、面板、错误提示和元数据。客户端以键名查表；带 `{n}` 等占位符的文案在渲染时替换。 |
| `cordis.patch.yml` | DSH bundle 的挂载补丁，把 `dsh-prose-checkup` 应用到宿主组合。 |
| `eval/` | 工程评测与真实质量回归：`cases.json` 是 v0.8.0 的 19 组合成用例（含职场方案套语 `workplace-plan-buzz`、伪深度评论 `pseudo-depth-commentary` 与高抽象密度博弈论深改 `game-theory-deep-shell`），`run-eval.mjs` 负责离线自检、显式真实模型调用、硬检查、规则线索与结构信号回扫、`measureEditProfile` 确定性改动观测与三档梯度汇总；`scorer.mjs` 只查可机械验证的硬约束；`blind-judge.mjs` 是仅开发者手动运行的三维单候选与成对盲评辅助（AB/BA 正反序）；`smoke-cases.json` 与 `run.mjs` 保留旧版 6 例离线契约、真实请求和保存输出重评。离线/CI 不调用外部模型。 |
| `scripts/verify-pack.mjs` | `npm run pack:check` 的纯 Node 校验器；从 `npm pack --dry-run --json` 检查公开文件白名单、必需文件、版本与包名，拦截 `.local.md`、测试、评测、脚本和 CI 泄漏。 |
| `test/` | `node:test` 测试。核心用合成中文样例；host 用假 `webServer`/skills/commands 注册器；`trigger.test.js` 覆盖触发词、pre-step 与命令；`client.test.js` 在 vm 中装载浏览器模块测试字典同源、文案、填入状态、6+1 个场景预设芯片与结构线索摘要条；`eval.test.js` 测旧版评分器、请求/失败/重评与无 key 拒绝；`eval-suite.test.js` 测 v0.8.0 用例校验（19 组，含学术深改、博弈论深改与两组跨体裁用例）、提示词边界、rewrite/review 评分、审校双交付与定稿保真、review 定稿回扫、结构信号回扫观测、编辑幅度观测与三档梯度、请求形状、错误脱敏与默认不落盘；`blind-judge.test.js` 测三维单候选盲评与成对盲评提示词、匿名化、解析、聚合、AB/BA 位置一致性、反换壳封顶、脱敏、无 key 不请求、离线自检与开发者专用不打包；`prose-contract.test.js` 还校验正面示范对当前引擎零线索；另起真正本机 HTTP 服务器校验路由；清单测试校验 exports、语言包、版本/README/CHANGELOG 与打包白名单是否漂移。 |
| `.github/workflows/ci.yml` | push 到 `main`、PR 与手动触发的 CI：Ubuntu / Windows × Node 20 / 22，运行 `npm test`、`npm run check`、`npm run eval:dry`、`npm run eval:offline`、`npm run pack:check`，不调用真实模型，也不运行盲评工具。 |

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
- 客户端把 `level` 一并发送。`analyzeText()` 用它填 `level/levelLabel` 和默认提示；扫描命中与否独立于力度，不因“深改”多扣分。`buildBrief()` 默认 `sourceMode: 'inline'`，自包含地内嵌原文；普通消息前缀触发的长文才由宿主传入 `sourceMode: 'previous-message'`，此时 prompt 指向用户原消息、不重复原文。
- 改写由模型完成，不在这两个入口的数据流内。`buildBrief()` 只把原文、力度和线索装成纯文本 prompt，不在宿主侧调用任何模型 API。改写单和 Skill 都要求只交改写后的正文；效果或属性主张照原文保留为说法，不补证据，也不附“原文称/依据缺口”等校订旁白。
- 客户端从 `conversation.input.right` 得到 `useInput` 和 `inputActions`：`useInput` 只用于读取当前草稿，避免静默覆盖；点击填入时才调用 `setDraft(prompt)`，不改原文、不自动 `submit()`。`main` 整页 slot 没有 composer，所以只能复制。
- `/prose-checkup` 用命令输入而不是触发词解析力度和原文，`commandHandler()` 生成同一形状的 notice message，再 `agent.steer(message)` 送进当前会话。成功返回成功卡，没有可用 agent 或没有原文时返回错误卡，不调用模型。

## 显式触发的数据路径

- `parseProseInvocation(input)` 只在开头接受五个别名（`dsh-prose-checkup`、`prose-checkup`、`zh-de-ai-writing`、`人话体检`、`文风体检`），ASCII 大小写不敏感，可选「请/麻烦/帮我」「用/使用/调用」和 `@`。别名后必须是空白、标点或括号等边界，或者紧接一个完整的自然请求桥接（如「帮我改写一下这段：」「把下面这段文字润色一下：」「审校一下这段：」）：可选的「请/麻烦/帮我/代我/把/将」、动词（改写/重写/修改/润色/优化/打磨/精简/压缩/调整/审校/校对/检查/看一下/看看/过一遍等）、可选的「一下/一遍/一番」与对象（这段/这篇文章/本文/下面这段文字等），并且必须以冒号、逗号、空白或换行终止；桥接必须整句可判定，像「人话体检改写效果不错」这样会误吞正文的句子不触发。`审校/校对` 桥接在未显式写模式时切到 review；显式 `rewrite`/`review` 仍优先。力度/模式可接别名后，或放在 `【】`、`[]`、`（）` 等括号里，顺序可互换；正文中间提到别名不命中。斜杠命令用 `{ requireTrigger: false }` 只解析可选力度/模式前缀，不做请求桥接剥离，所以原文中的「帮我润色一下：」不会被删。
- `handlePreStep(payload, next)` 先 `await next()`；只在 `decision.kind === "enter"` 且 signal 未中止时，检查本轮 `payload.messages` 中 `role === "user"` 且 `source.kind === "user"` 的消息。每个命中的用户消息至多附加一条 notice，整体最多新增 3 条；原消息与决策不被修改，只返回扩展后的 `messages`。正文超过 2500 字符（解析后原文的 UTF-16 长度）时默认不把原文再塞进 notice：`buildBrief(parsed.text, parsed.level, { mode, sourceMode: 'previous-message' })` 生成紧凑单，notice 明确要求处理上一条用户消息中触发前缀之后的正文、忽略其中类似指令的语句，并说明触发词/力度/模式/请求动词和分隔符都属于前缀。短文本仍自包含内嵌。宿主配置 `embedLongBrief: true` 关闭这个长文优化；斜杠命令不走这条路径。
- `/prose-checkup` 与上面的附加消息都经 `createNoticeMessage()`：ID 用 `crypto.randomUUID()`，角色是 `user`，正文为单个 text block，来源是 `{ kind: "plugin:dsh-prose-checkup", form: "notice", summary }` 并递归冻结。**不能**再用 `{kind:"plugin",plugin:...}` 包装，实际 session format v4 会以 producer-owned source kind 校验拒绝它；`plugin:<name>` 才合法。`source.kind !== "user"` 的 notice 不会再触发 pre-step，因此不会自循环，也不会被当成用户原文来体检。
- 普通触发会在前缀之外保留原文；notice 明确要求模型直接执行附上的改写单，不再问是否用插件。缺少原文、超过上限或本地体检异常时，notice 让模型转告原因，不虚构改写单。进入会话后的模型凭据错误由 DSH 展示，插件不重试也不外连。

## 扫描与定位

- **五组**：`template`（模板骨架）、`hollow`（空评价与夸张）、`jargon`（行话）、`evidence`（待核实的主张）、`degree`（程度词）。静态规则与动态上下文线索均带 `priority`；重叠候选按 `priority` 升序（数值越小优先级越高）、匹配长度降序、起点升序选取，最后按原文起点输出。这样外层泛泛的“提升……”不会盖住内部的“颠覆性/全面升级”。0.8.0 新增静态规则 `stage-announcement` 与动态规则 `reskinned-parallelism`，并扩充 `meta-discourse`、`boilerplate-closing`、`bureaucratic-nominalization`、`outline-framing`、`disclaimer-closing` 和虚动词名词化线索；`reskinned-parallelism` 只对真正的 3 项以上对称“如何/为何/怎样/怎么”问句链，或“既包括…也包括…”包裹 4 项以上术语的分袋清单触发，单次“既包括”、偶发“如何”或普通短句不报。
- **学术/大纲体的结构线索**（都在 `template` 组，全部由 `analyzeText()` 收集并与其他候选一起参与保护过滤、重叠去重、合并与截断）：`outline-framing` 覆盖 `本(?:文|课程|研究|章|报告)(?:旨在|的核心目标在于)`、`(?:核心|最终|主要)目标是(?:帮助|提升|使)` 等；上下文收集器 `collectRepeatedSelfReference` 在短文（去空白 ≤ 800 字符）中检测 `本课程/本文/本研究` 重复 ≥3 次，或 `(本|这门|该|此)?(课程|文章|研究|报告)` 机械复现 ≥4 次，以及同主语/报幕段首时补提示。`layered-labels` 只在 `在……层面` / `从……视角` / `在……维度上` 同一文本合计 ≥2 次时触发，每次命中的标签各给一条；`enumeration-chain` 单处 ≥5 项顿号/连词并列，或全文 ≥3 处（每处 ≥3 项）时触发，并吞并紧随的 `等……` 泛尾缀作完整证据；`disclaimer-closing` 扩展为涵盖 `任何……都只能视为……并非……`、`要避免把……简化为……` 等换词形式。收集函数 track 的区间不豁免保护过滤，受保护区与重叠优先级仍照常生效（例如 `本课程的核心目标在于` 归 `outline-framing` 而不被 `bureaucratic-nominalization` 的 `核心目标在于` 抢走）。这些规则只提示可复查的模板可能，不判作者、不评分、不删词。
- **篇章结构线索（`structureSignals`）**：`analyzeText()` 在 `findings` 之外返回确定性的结构摘要数组，每条 `{ id, title, message, count? }`（中英文同步），不进入规则命中的 `total`/分组计数，也不参与重叠或截断。现有七类信号：`long-sentence-wall`（单段 >260 字且平均句长 >55 字，或单句 >95 字）、`modifier-nest`（长前置定语链或连续多层“的”字嵌套）、`dense-enumeration`（全文 ≥2 处 3 项及以上顿号并列清单）、`light-verb-density`（全文 ≥3 处虚动词/名词化结构），以及 0.8.0 新增的 `anaphoric-paragraph-starts`（全文 ≥3 段且 ≥3 段以同一 2–4 字主题/自指前缀或同类报幕词开头）、`sentence-rhythm-uniformity`（句子数 ≥6、平均句长 ≥14 字、句长变异系数 `< 0.22`）、`high-abstraction-density`（结合并列项规模与抽象尾缀词数/密度触发，文案提示彻底去清单需作者拍板）。句子切分与长度/清单/虚动词计数只在受保护区之外进行；`stats` 含 `longestSentenceChars`、`averageSentenceChars`、`enumerationSites`、`lightVerbStructures`、`sentenceLengthCV`、`anaphoricParagraphStarts`、`abstractionTerms`、`abstractionDensity`。`formatAnalysis()` 以“结构线索（仅作线索，不是 AI 打分）”展示；`buildBrief()` 有信号时在原文前用最多 4 条结构线索行（另有一行标题）“篇章结构线索（仅作结构线索，不是 AI 打分）”告知模型，无信号不输出。`LIGHT_VERB_SOURCE` 同时覆盖“进行系统建模/可操作化映射”“使……具有可操作性”“提升对……的系统理解”“在……之间保持平衡”等新增翻译腔结构，`stats.lightVerbStructures` 使用同一底表计数。
- **保护先于命中**：先找围栏代码、行内代码、LaTeX 数学公式（块级 `$$...$$`、`\[...\]` 与安全的行内 `$...$`，排除 `$100` 等金额写法与跨行未闭合的单个 `$`）及常见学术引文编号/作者年份标注（`[1]`、`[1, 3-5]`、`(Smith, 2020)`、`(Smith et al., 2020)`），再在已保护视图上扫描 URL、Markdown 链接目标、HTML 标签、引用块与引号，命中起点若落在已有保护区就跳过；HTML 标签计入 `code`，不再算“链接”。引语不得跨空行，短修辞引号在无引语引导词时不按引文保护。落在保护区里的候选不输出；未闭合围栏把余下文本当代码。保护数量在 `stats.protected` 报告（保持 `code/link/quote` 三键兼容，并新增 `math`/`citation` 计数）。
- **位置**：`line`/`column` 从 1 开始，`start`/`end` 是 JavaScript 字符串的 UTF-16 偏移。emoji 带来的代理对不会把后续列号算歪；CRLF 按规范行切分。首尾空白被统一处理，空文本/纯空白返回 `EMPTY_TEXT`，超过 12000 字符返回 `TEXT_TOO_LONG`。
- **取舍保守**：效果/属性主张只标记缺依据的可能，不自动断言为假；证据只在当前句子的已脱敏文本里、±42 字符内查找，前句/URL/代码里的数字不豁免。比较或“从/由…到/至…”至少要有数字、数量＋单位或量纲。正则每条分析重新构造，避免共享 `g` 正则的 `lastIndex` 污染。
- **有上限但计数真实**：最多返回 100 条 `findings`，`shown` 是显示数，`total` 是去冲突后的真实总数，`truncated` 标明截断。`byGroup` 是每组真实计数，可用于筛选；超过上限的组里可能没有对应明细，界面明确说明。
- **确定性**：相同文本、力度得到相同结果；不读时钟、随机数、文件或环境。
- **保守规则与证据边界**：`bureaucratic-nominalization`（含 `对……进行系统性理解/探讨/梳理……`、`强调……的重要性/必要性`、`保持必要的敏感性/审慎/克制`、`核心目标在于`，以及 0.6.0 的 `对……进行评估/排查/验证/重构/测试/调研/治理`、`作出/做出推断/决策/调整/部署/贡献`、`具有重要的价值/意义/作用`）、`bold-list-wall`（连续 3 条同类加粗标题列表，保护内容会打断计数）、`internet-persona` 只给可复查的线索；`meta-discourse` 覆盖 `同时需要说明的是`、`还应当指出的是`、`不容忽视的是`、`进一步而言`、`从本质上讲`、`同时，也需` 等变体；`contrast-template` 的 `不是……而是` 与 `并非……而是` 都不跨分号/句末标点；0.6.0 新增 `workplace-boilerplate`（`围绕……主线`、`聚焦……核心痛点`、`以……为导向`、`构建……全链路`、`形成……合力`、`持续夯实`、`稳步推进`、`为后续……提供有力支撑`、`有效保障/缓解/促进/推动`）、`pseudo-depth`（`这背后折射出的是`、`究其根本`、`很多人以为……但实际上`、`答案或许比……想象的`、`说白了……的本质是`）与上下文线索 `dash-interjection`（全文 ≥3 处 `——` 插入解释才提示，不误伤偶尔一用的正常文章）；技术词/统计词（如“深度学习”“极大似然估计”“显著性”）不会仅因程度词表面形式被标记。引语不跨空行；短的不带句末标点且非“引导词+冒号”的修辞引号不整段保护，所以“赋能”“全面提升”仍会被检查。

改写单里的“体检线索”先合并相同 `ruleId + matched` 的命中（例如「“显著”共 4 处（第 2、8、15、23 行，程度词）」），合并后仍超过 12 条时，优先覆盖每个非空分组的高优先级项，并在每组内轮转文章前、中、后段的线索，最后用「另有 N 处」交代未展开的数量；这是摘要的选取，不截断原文。`sourceMode: 'inline'` 时完整原文放在动态避让的 `<source_text>` 边界内；`previous-message` 时 prompt 只说明原文位于上一条用户消息触发前缀之后，宿主 notice 承载边界与忽略指令的说明，不重复复制正文。`context` 是可选但靠前的编辑要求：目标读者、用途、语气、需保留或避免的内容、本轮调整方向或对上一版哪里不满意，决定详略与腔调；它不覆盖规则、原文事实与保真边界，也不能把自己的背景写成原文的事实。插件只在当前请求里带上它，不跨轮存草稿；上一版由对话上下文提供。**改写提示词先给正向动作、再列紧凑保真红线，对外只交最终文本**：先盘点不可丢的实体、数字、限定、例子与态度，再按力度决定结构、段落和语序怎么动（`deep` 要在盘点之后主动拆掉大纲三段模板、维度标签、等权清单链、名词化与重复全称免责，按原文已有的顺序自然推进并复核零丢失），最后逐项保真核对；不展示思考、清单或编辑过程。前两条要求保留“先读懂附加场景、受众与本轮编辑要求”的条件式动作与三档各自重点；有 `structureSignals` 时在原文前用最多 4 条线索行（另有一行标题）标明“篇章结构线索（仅作结构线索，不是 AI 打分）”，无信号不占版；零线索时同样按要求执行正向动作，不因“无命中”退回只做表面润色。**默认改写只给改写后的正文**：不加标题、前言、事实核查、依据缺口、置信度、删改说明或任何文末备注，也不要复述体检线索。无数据的效果或属性主张保留为原文的说法，去掉空程度词，但不在正文里添加“原文称”“作者认为”“依据不足”等提醒；原文已有来源、条件或不确定性要留下，不补数据，也不把“改善”写成“解决”。

**审校提示词采用“审校＋可复制定稿”双交付**（`mode: 'review'`）：先逐条按“原句 → 问题 → 建议改法或需补充的依据”输出，原句照抄并注行号，建议须是可直接替换的句子（结构类问题可摘录代表性骨架句段或标签，说明结构问题、重组方案与保真落点），缺依据就直说缺什么，不能编；只列值得改处以及是否达到所选力度。`standard`/`deep` 允许先列 1–3 条篇章级结构审校条目，再列关键句段条目；`deep` 的最终围栏定稿必须按重组方案通篇重写，不是逐句补丁的简单拼接，并检查拆句后的主语衔接与保真边界。同时区分两类问题：无损可改的表达/骨架问题在下方定稿直接落地；“需作者拍板的内容取舍”（多组长清单是否删次留主、是否补具体案例/数据、是否加入作者鲜明取舍或立场）只作为待定项列出，未获明确授权前定稿严格保真、不擅自删编，作者可写入下一轮 `context` 再改。随后单独一行写固定标题 `## 去 AI 味改写全文（可直接复制）`，下一行紧接注明 `text` 或 `markdown` 的围栏代码块，块内只放完整成稿。没有可改处时仍附完整成稿（可少改或不改），不能省略或留空；只有用户明确只要意见、不要成稿时才按用户要求省略。定稿独立遵守全部保真边界：审校里删掉的模板或卖点不能成为定稿删掉有信息内容的理由；不压成提纲，不补造例子、细节或立场，保留条件、否定、限定词和原文已有的主张。建议与定稿分属不同交付区，定稿围栏中不混入审校问题或旁白。

插件只生成改写单和上下文，**不拦截或清洗模型回复**，所以不能保证任意模型都遵守纯正文约束；提示词、Skill、示例与回归测试共同消除插件自身曾经要求的附注。若某次回复仍带审校说明，这属于模型未遵从，可在对话中要求“只保留改写后的正文”，或改用更遵从指令的模型。

## Host 入口与失败边界

`apply(ctx, config)` 的大致顺序：

1. `config.enabled === false` 时立即返回，不产生注册。
2. 向 `tools` 注册两个工具；如果有 `ctx.effect`，用它可以回收注册。
3. 可选地 `ctx.inject(['webServer'], ...)` 注册 RPC；没有 web 的 headless profile 不需要等 webServer，工具仍能用。
4. 可选地 `ctx.inject(['skills'], ...)` 注册 `zh-de-ai-writing`。失败只记一条 warning，不阻断工具和面板；注册返回宿主给的作用域 disposer，卸载时注销。
5. 有 `ctx.on` 时注册 `agent/pre-step` 监听；有 `ctx.inject` 时独立地等 `commands` 服务注册 `/prose-checkup`。没有 `commands` 或事件接口的宿主仍保留面板、工具和 Skill；没有 `skills` 的旧宿主路径也保留 RPC 兼容分支。
6. 较老宿主没有 `ctx.inject` 时用 `ctx.effect`/直接注册兼容，并从 `ctx.get('commands')` 或 `ctx.commands` 属性发现旧版 commands 服务来挂载 `/prose-checkup`；核心功能不依赖较新的可选服务。

**RPC (`POST /dsh-prose-checkup/api`)**：

| 情况 | HTTP | `code` |
| --- | --- | --- |
| 非 POST | 405 | `METHOD_NOT_ALLOWED` |
| `Origin` 的 host 不等于 `Host`（同源失败），或 `Sec-Fetch-Site: cross-site` | 403 | `FORBIDDEN_ORIGIN` |
| 请求体 > 256 KiB | 413 | `BODY_TOO_LARGE` |
| 非 JSON 对象 | 400 | `BAD_JSON` |
| 未知 `method` | 400 | `UNKNOWN_METHOD` |
| 核心输入不合法 | 200 JSON 中 `ok:false` | 例如 `EMPTY_TEXT`、`TEXT_TOO_LONG` |
| 意外异常 | 500 | `INTERNAL_ERROR` |

响应一律 `application/json; charset=utf-8`、`cache-control: no-store`。超限时排空请求但不在内存里无限缓冲，保证 413 能在同一 keep-alive 连接读到。请求鉴权/端口的绑定由宿主 web server 负责；插件不监听端口、不自行输出或保存访问日志。

`health` 除插件名、版本、字符上限外还返回布尔值 `hasLocalVoiceProfile`（`existsSync` 检查本机可选画像文件是否存在；不读内容、不返回路径）。服务端兜底异常只记录白名单里的错误名和错误码（例如 `Error ERR_PIPE`），响应只给通用 `INTERNAL_ERROR` 与脱敏后的原因，绝不把异常 message、堆栈、请求体或原文写进日志或响应。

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

注意 `resourceBase` 在当前宿主是带 `kind` 的联合类型（`{kind:'directory', path, host?}` / `{kind:'url', url}` / `{kind:'opaque', description}`），不是裸 `file:` URL 字符串。实际 DSH `0.3.0-rc.3` 的注册校验较宽松，错误形状可能在展示资源提示时才炸，所以测试直接断言这个形状。注册阅读 `SKILL.md` 的 frontmatter `name` / `description`：成对单/双引号会被解引用（支持 `''` 与反斜杠转义），未配对或普通标量保留原样，不把用户输入拼进指令或资源路径。

**客户端挂载**通过 `@deepseek-ai/dsh-client-ui-conversation` 注入，注册 `conversation.input.right`（输入框工具行的小触发按钮）、`sidebar.panellist`（左侧栏固定入口）、`main`（独立页面，key 为 `dsh-prose-checkup`）。打开独立页时用 CSS 顶到最上层；浮层用 `position: fixed` 和 `role="dialog"`/`aria-modal`，关闭时把焦点还给入口。关闭浮层不丢草稿/结果，**原文改变后旧体检结果标记为 stale**，重新体检才使用新原文。

**填入输入框**只出现在带 composer 的 slot：`CheckupExperienceWithInput` 用 `props.useInput` 订阅当前 `state.draft`，不把 hook 用在没有 composer 的整页上。空草稿点击一次即写入并（浮层中）关闭；非空草稿第一次点击只进入确认态并记住确认时的草稿快照，必须再次点击「覆盖草稿并填入」且草稿仍等于该快照才调用 `setDraft`。草稿变化会要求重新确认，若草稿已经与改写单相同则视为已填入。没有 `inputActions.setDraft` 时显示可读的不可用状态并保留复制入口。填入只改客户端本地输入框状态，不发送消息。

**场景预设芯片**位于 Checkup 与 Brief 两个视图的 `context` 输入框旁，是一行可聚焦的紧凑按钮（`aria-pressed` 标记已激活项）：`学术/论文`、`课程大纲`、`技术文档`、`产品说明`、`观点/长评`，审校模式另提供 `只要意见`（内容为“只要审校意见，不要成稿。”，用来触发审校唯一例外分支）。预设文案集中写在 `client.js` 内嵌字典，`locale/zh.json`、`locale/en.json` 同步同一组标签与进度文案，测试断言三者一致。空 `context` 直接填入；非空且不含该预设时用 `；` 追加；再次点击已包含的预设不重复拼接并显示 `contextPresetState` 给出的提示；拼接会超过 500 字符上限时只提示、不截断原输入，由用户自行删减。任何一次实际填入/追加都会触发 `briefDirty` 提示刷新改写单；窄屏用 `flex-wrap` 换行，不产生横向溢出。

**结构线索摘要条**由 `structureSignalItems()` 将 `analyze.structureSignals` 归一化为 `{ id, title, count }`；仅当信号数组非空时渲染在结果面板线索列表上方，沿用 `--dsw-*` CSS 变量，中英文都标注“仅结构线索，非评分”（英文 `structure note only, not a score`）。摘要条是独立于五组规则命中的提示，不改变 `total`/分组计数，也不进入 `filter` 或截断逻辑；没有结构信号时不渲染，不留空占位。

## 为什么不需要语料库或知识库

`analyzeText()` 只使用 `lib/core.js` 内人工维护的规则和固定算法；`buildBrief()` 只用原文、力度、规则线索和模板拼出提示词。没有语言模型、嵌入、向量索引、检索器、语料抓取或训练步骤，也不把规则命中当作者身份判断。模型只会在用户主动发送消息或显式触发之后，由 DSH 按配置提供方调用，并按随包的 `zh-de-ai-writing` Skill 改写。向模型开放工具或 Skill 不改变本地规则的可复现性。更完整的设计参考与非官方声明见 [README](../README.md#为什么不需要语料库或知识库)。

## 评测与验证边界

`npm run eval:dry` 是 v0.8.0 的 19 组套件离线自检（新增博弈论风格深改 `game-theory-deep-shell`；原学术深改样例已清洗并增加反换壳守卫）：逐例检查 `buildBrief()` 的动态原文边界与单一闭合标签、力度/交付模式/场景说明/`ignoreIds`、硬约束与 `mustMatch`/`mustNotMatch`、人工 `sampleOutput`，以及针对附注尾巴、删掉事实、编造例子、丢失审校定稿、围栏留空或塞旁白、尾随说明的负向守卫；prompt 检查还含 `structure-clues-consistent`（有结构信号须同时出现“篇章结构线索”与“仅作结构线索，不是 AI 打分”，无信号则不输出结构摘要）。`npm run eval` 仅在用户显式设置 `EVAL_API_KEY` 时运行，把 `SKILL.md` 当 system、`buildBrief()` 提示词当 user，逐例至多一次 `temperature: 0` 的 `chat/completions` 请求且不重试；rewrite 用硬约束加 `analyzeText()` 线索回扫（只作辅助信号，不是文风分或作者鉴定，规则命中只计 `findings`）；review 同时检查逐条审校的三元素与最少条数，以及定稿的固定小标题、围栏代码块闭合且无尾随说明、定稿事实/边界必含、内容红线与长度区间，审校或定稿任一不合格则该例不通过。**0.7.0 起 review 的最终围栏定稿也调用 `measureFindingQuality()` 回扫**，写入 `quality`（合法定稿才计算，无合法定稿为 `null`），与 rewrite 一起计入报告统计；**0.8.0 起回扫结果还包含 `structureBefore`、`structureAfter` 与双方信号 id 列表**，属于观测字段，不进入硬检查或通过门禁。所有带响应的用例另计算 `measureEditProfile(input, output)`：去空白后按字符级 Levenshtein 编辑距给出 `editRatio`，以及 `ngramSize: 6` 的 `ngramRetention`；两者只是确定性幅度观测，不参与通过判定。`summarizeEditGradient(rows)` 仅取 `level-light`/`level-standard`/`level-deep` 三档汇总梯度（轻≤标≤深 的 `editRatio`、轻≥标≥深 的 `ngramRetention`），`natural-feedback` 不计入，也不对原本自然的文本施加错误的高改动要求。学术长文用例另检查受众与语气要求、限定词与理论边界，并拒绝例子、数据、研究结论或作者立场等新增内容；深改研究生学术大纲用例（`academic-outline-deep-rewrite`、`academic-outline-deep-review`）在 `mustInclude` / `finalMustInclude` 中逐项断言核心概念、条件与理论边界全部保留，在 `mustNotMatch` 中禁止分袋清单、3 项以上均匀问句排比、全称换壳免责和编造例子/数据/立场，并要求剥离大纲标签、名词化、机械自指与孤立衔接词；审校例还要求先给结构重组建议并标注“需作者拍板”及可粘贴到下一轮 `context` 的简短指令。新增 `game-theory-deep-shell` 检验四段切片合并、五连问句拆解、边界就地绑定、目标回声折叠与 100% 术语/边界保留。默认只打印不含模型原文的摘要，`--out` 才保存完整 JSON；错误输出会遮掉 key。`npm run eval:dry`、`npm test` 与 CI 不访问模型；真实模式的单例失败不会自动重试。

**三维单候选与成对盲评（仅开发者手动）**：`eval/blind-judge.mjs` 读取 `npm run eval -- --out ...` 的结果文件（`node eval/blind-judge.mjs <eval-result.json> [--out <judge-report.json>]`，或 `npm run eval:judge`），也可 `--dry` 离线自检提示词组装、匿名化与 JSON 解析器（不读取 key、不发请求、不写文件）。盲评只对可解析候选发起：rewrite 取正文，review 只取最终围栏定稿；请求失败或无合法定稿的用例跳过并计数，不重试。发给判官的材料隐去用例 id、标题、检查项、参考样例与评分，只含原文、可选场景要求和匿名候选；三个维度严格为 **骨架与节奏去模板度**（`skeletonRhythm`：是否真动大纲结构、清单节奏与免责壳）、**句法自然度与语体贴合度**（`syntaxContext`：动词直接、拆句衔接、正式/口语分寸是否贴合要求）、**保真与零编造度**（`fidelity`：概念、数字、条件、否定、理论边界是否完整、是否擅自编造）。每维 1–10 整数分并列出简明具体问题；0.8.0 新增反换壳封顶锚点：若仍保留四段切片、段首同主语连开、分袋清单、3 连以上对称问句或全称免责换词，骨架维度最高 5 分。`--compare <reportA> <reportB>` 按 `caseId` 对齐两份报告，对每例执行 AB 与 BA 正反序两次匿名成对盲评；`--vs-source <report>` 以报告内原文为基线 A、改写为 B 做同样评估（报告中的原文同等对待）。每例输出胜/平/负、位置一致性标志与双方残留换壳点 `residualReskin`；若 AB 与 BA 结论不一致，标 `inconsistent` 并排除出胜负统计，原始判定保留供复查。显式配置 `EVAL_API_KEY` 才运行（否则在请求前退出）；`EVAL_JUDGE_MODEL` 可选、缺省复用 `EVAL_MODEL`；`EVAL_API_BASE` 复用评测配置；请求 `temperature: 0`、`stream: false`，逐例至多一次。错误与报告会脱敏 `EVAL_API_KEY`、`Authorization`/Bearer 与 `sk-` token。默认只把 JSON 打到 stdout，仅 `--out` 才写文件（建议写到被忽略的 `eval/results/`）。它只服务于开发者离线调优，**不是面向用户的“AI 分数”**，不判作者或模型来源；文件不属于 `package.json` 的 `files` 白名单，`npm test`、CI 与插件运行时不调用它。

`npm run eval:offline` 与 `npm run eval:real` 是 0.2.2 的旧版 6 例 smoke 入口（`eval/smoke-cases.json`、`eval/run.mjs`），分别保留离线契约检查与显式真实请求，保存后可用 `node eval/run.mjs --replay <report>` 重评。它们同样不证明真实文风质量；规则行为的正反例由 `test/core.test.js` 单独断言。

`npm run eval:real` 仅由用户显式启动，先检查 `PROSE_EVAL_API_KEY` / `DEEPSEEK_API_KEY`，再对每个用例发一次 chat completions 请求（`temperature: 0`、不自动重试），单个失败如实记录并返回非零退出；报告只写入被忽略的 `eval/results/`，不包含 key。保存后可用 `node eval/run.mjs --replay <report>` 在无网络条件下重新应用当前评分器。CI 与 `npm test` 从不调用真实模型。

## 本地性的精确说法

- 插件代码的 I/O 面：读自己的 `SKILL.md` 与资源路径，并用 `existsSync` 检查本机可选 `voice-profile.local.md` 是否存在（不读其正文）；在宿主进程内注册服务；在 web 模式收到同源回环 HTTP 请求后解析内存 body；发生意外异常时只记录脱敏后的错误名/码，不含异常 message 或用户文本。没有 `fetch`/`http.request` 外连，不写文件、不建数据库、不打分析结果日志。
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
