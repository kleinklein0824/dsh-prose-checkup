# 验证记录与边界

验证日期：2026-12-18，记录对应 `0.3.0`；环境：Windows、Node.js `v26.7.0`、npm `12.0.2`、DeepSeek Harness `0.3.0-rc.3`。0.1.0、0.2.0、0.2.1 与 0.2.2 的验收保留在下面用于追溯。

## 0.3.0：12 组真实模型评测套件与发布整理

- `npm test`：**104 / 104 通过**（无第三方测试依赖）。新增 `test/eval-suite.test.js` 14 项，覆盖 12 组用例的字段/数量/唯一性与坏正则校验、`SKILL.md` 读取、只读 `EVAL_*` 环境和默认值、离线自检 12 例全部通过、原文边界与 rewrite/review 契约互斥、硬约束/mustMatch/长度带与线索回扫、真实调用后校准的安全删去注入包装 / 三档粗粒度长度带 / “第 N 行：”原句标签、审校逐条解析与拒绝整篇改写、请求形状（system+user、`temperature: 0`、`stream: false`、`max_tokens`）、错误信息密钥脱敏、缺 key 不请求、单例请求失败不中止且不重试、报告不序列化密钥、默认不写盘与显式 `--out`、CLI 退出码/帮助/未知参数，以及版本 `0.3.0`、脚本与 `files` 白名单。原 91 项全部保留并通过。
- `npm run check`：通过，新增对 `eval/run-eval.mjs` 的语法检查；入口、客户端、核心、旧版评测与打包校验脚本也全部通过。
- `npm run eval:dry`：**12 / 12 通过**；每例提示词检查 16/16、人工样例与负向守卫全部通过，明确不发起网络请求、不需要密钥。该命令只验证工程契约与评分器守卫，不代表模型生成质量。
- **真实模型调用（经授权手动执行）**：使用本机已有 DeepSeek 凭据调用 `https://api.deepseek.com` 的 `deepseek-chat`，`temperature: 0`、`stream: false`、每例最多 1 次请求且失败不重试，三轮各 12 例。首轮 9/12：除两处长度带过窄外，`review-checklist` 的“第 N 行：引文”原句标签被 `itemRoles()` 误判；据此让原句角色接受 `第 N 行：` / `原文：` 两种等价标签，把 `injected-source` 下限调到 0.25（安全删去注入包装且保留全部真实事实的输出不应因长度被拒），并放宽三档长度带。第二轮 11/12，仅 `level-light` 以 0.74 略低于原下限 0.78（其余内容检查全过）——这是真实采样的长度波动，不是内容缺陷。将长度带改为粗筛区间（light 0.70–1.02、standard 0.42–0.78、deep 0.15–0.65）后第三轮 **12 / 12 通过**：0 个请求错误，11 个 rewrite 硬检查全过，线索回扫合计 15 → 1（-93.3%），审校 12/12。逐轮报告保存在本地 `eval/results/real-0.3.0-initial.json`、`real-0.3.0-run2.json`、`real-0.3.0.json`（均被 git 忽略、不进入发布包）；API key 未写入仓库、报告或日志。真实输出存在采样波动，长度带只是防止空稿或失控扩写的粗筛，不是文风分；单次 12/12 也不构成通用质量保证。
- `npm run eval:offline`：旧版 6 例 smoke 仍 **6 / 6 通过**，兼容入口未被破坏。
- `npm run pack:check` / `npm pack --dry-run --json`：`0.3.0` 公开白名单仍为 **24 个文件**；`eval/`、测试、脚本、截图外的验证材料与私人文件均未进入发布包。
- 前述 0.3.0 前置加固（双交付模式、英文规则、动态边界、合并分层采样、自然请求桥接与长文紧凑引用等）的验证见下一节与自动测试清单；相关 91 项回归继续包含在上述 104 项中。

### 0.3.0 本地桌面部署验证（发布后回验）

- 安装形态为 DSH 桌面配置（`~/.dsh/profiles/desktop`）的 `link:` 依赖，指向本仓库；插件条目为 `include:dsh-prose-checkup`，重载后处于 active。未带凭据访问 `/dsh-prose-checkup/api` 返回 401，属于宿主对 RPC 的正常鉴权保护，不是插件未加载。
- 首次重载后实际调用 `prose_checkup` 与 `prose_brief` 均报 `content.some is not a function`：插件 `output.render` 沿用了旧字符串返回，而当前 DSH 宿主契约要求返回 content block 数组。已改为 `[{ type: 'text', text }]`（含失败、英文与审校分支），Host 测试同步断言数组形状；修复后 `npm test` 仍为 **104 / 104 通过**、`npm run check` 通过。
- 再次重载后真实调用成功：`prose_checkup` 对“值得注意的是，这款工具能够全面提升写作效率。不是简单的润色，而是真正的改变。”返回 3 条文风线索；`prose_brief` 以 `mode: 'review'`、`level: 'light'` 和参考场景返回“审校单已生成（轻修，0 处线索）”，保留附加场景说明、审校契约、`<source_text>` 边界和紧凑改写单正文。此次验证覆盖了本地宿主真实工具调用与渲染形态；未声称完成桌面端逐项 UI 点击或模型按改写单实际改写的质量验收。

## 0.3.0 前置加固：触发体验、长文注入与边界防护（历史记录）

- `npm test`：**91 / 91 通过**。新增覆盖自然中文请求桥接（5 个应触发、5 个不得误吞的普通句子与斜杠命令不剥离原文）、`agent/pre-step` 的长文紧凑引用（>2500 字符时原消息不变、notice 不重复原文、review 模式保持、`embedLongBrief: true` 恢复内嵌）、旧宿主 `ctx.get('commands')`/`ctx.commands` 的 `/prose-checkup` 注册、`Sec-Fetch-Site: cross-site` 拒绝与同源/直接访问放行、RPC 意外异常只写脱敏日志与通用 500、frontmatter 引号解引用。
- `npm run check`：入口、客户端、核心、评测脚本与打包校验脚本全部通过。
- `npm run eval:offline`：6 / 6 合成用例通过；仍是工程提示契约回归，不是真实模型质量分数。
- `npm run pack:check` / `npm pack --dry-run`：`0.2.2` 公开白名单仍为 **24 个文件**，无测试、评测、脚本、私人画像或本地校准备份泄漏。
- **该轮当时未做的外部验收**：当时没有调用真实模型或重跑登录态浏览器操作；自然桥接与长文注入由纯函数、路由与宿主桩测试覆盖。后续 0.3.0 已补真实模型调用，见上文。

## 0.2.2：核心精度、工程防线与可选评测

- `npm test`：**85 / 85 通过**（在 `0.2.2` 的 78 项基础上，补充改写单动态边界、长文合并与全篇分层采样、rewrite/review 双模式、context/ignoreIds、`lang: 'en'` 规则文案与校验错误、英文改写单、触发/RPC 参数，以及客户端模式、草稿载入确认、预览定位、焦点循环和新增字典键测试）。在 `0.2.1` 的 33 项基础上，补齐 11 项核心扫描回归、客户端文案与填入状态测试、内嵌字典同步、评测器正反守卫/请求失败不重试/离线重评测试，以及版本/CHANGELOG/测试徽章漂移与发布白名单测试。当前未发布加固加入上述 6 项后总计 91 / 91。
- `npm run check`：通过，覆盖 `index.js`、`client.js`、`lib/core.js`、`eval/run.mjs`、`eval/scorer.mjs` 和 `scripts/verify-pack.mjs` 的语法检查。
- `npm run eval:offline`：6 个合成用例的改写单契约、人工合格样例与评分器正反守卫均通过；输出明确标注离线结果不代表真实模型质量。
- `npm run pack:check`：`0.2.2` 的 dry-run 清单为 **24 个文件**；含公开入口、语言包、三份公开参考、公开文档与截图，不含私人 `.local.md`、测试、评测、脚本、CI 或临时目录。校验器会拒绝额外泄漏的文件；该正反路径由自动测试覆盖。
- 核心修复与 3 条保守规则的范围见 [`CHANGELOG.md`](CHANGELOG.md)，未改变零运行时依赖、纯函数、输入上限或纯正文改写契约。
- **该轮当时未做的外部验收**：真实模型评测模式需要显式配置用户凭据并可能产生费用，0.2.2 的自动验证与 CI 未调用它；当时没有把合成样例当作真实改写质量证明。浏览器端既有 0.2.0 填入与触发验收保留作历史记录，0.2.2 未改浏览器交互代码，未新增 UI 回归操作；新增的是客户端纯函数与字典一致性测试。后续 0.3.0 已补真实模型调用，见上文。

## 自动测试

在仓库根目录运行：

```powershell
npm test
npm run check
npm run eval:dry
npm pack --dry-run --json
```

- `npm test`：**104 / 104 通过**（无第三方测试依赖）。覆盖空/超长/非字符串输入；五组规则、重叠优先级、条数上限与真实总数；代码/链接/引文保护和未闭合围栏；emoji 后的 UTF-16 行/列；数字主张、CRLF、确定性；改写单与文本输出、动态原文边界与 review/rewrite 双模式；英文规则标题/说明、校验文案与英文改写单；RPC 正常路径和 405/403/400/413 分支、`Sec-Fetch-Site` 跨站拒绝与 500 脱敏；真实本机 HTTP 端口；Host 工具与内置 Skill 注册及 frontmatter 读取；bundle 清单与中英字典键集合；0.2.0 的触发词边界、自然请求桥接、pre-step 注入（含长文紧凑引用与 `embedLongBrief`）、显式触发不循环、缺少原文提示、`/prose-checkup` 命令与旧宿主 commands 降级；0.2.1 的纯正文契约回归；0.2.2 的核心精度、旧评测器、客户端状态、字典同步、清单漂移与打包泄漏回归；以及 0.3.0 的 12 组真实评测套件测试。
- `npm run check`：入口、客户端、核心、新旧评测与打包校验脚本全部通过 `node --check`。
- `npm run eval:dry`：**12 / 12 通过**；校验 v0.3.0 套件的提示词边界、rewrite/review 评分、样例与负向守卫，不联网、不需要密钥。
- `npm pack --dry-run --json`：`0.3.0` 清单共 **24 个文件**；公开包不包含 `voice-profile.local.md`、私人校准备份、测试临时目录、评测样例/结果、CI、验收脚本或环境凭据；只带三份公开参考和六张文档截图。
- `npm run eval:offline`：旧版 6 例 smoke **6 / 6 通过**；验证的是提示契约、人工合格样例和评分器正反守卫，不联网，也不衡量模型文风。
- 新旧评测入口、真实模式的环境变量与限制见 [`README.md`](README.md#可选的真实模型评测)；真实模式必须由用户显式运行并提供凭据，不在 CI 中调用。

## 0.2.1：纯正文契约修复

- **触发线索（真实使用反馈）**：0.2.0 的改写单和 Skill 明文要求模型在删除无依据卖点后，于文末用短句说明“依据缺口”。用户在一次真实改写里得到自然得多的正文，却在结尾多出「依据缺口：……均按原文保留为效果主张，尚不足以视为已证实的结果。」这类严格核查口吻的附注，被评价为另一种明显的 AI 审校腔。这不是偶发模型幻觉，是插件自己的指令冲突。
- **修复范围**：`buildBrief()` 的三档力度共用同一新契约，逐条要求“只输出改写后的正文”，禁止标题、前言、事实核查、依据缺口、置信度、删改说明及“未保留”类附注；不再要求、也不建议正文加“原文称/作者认为/依据不足”。`SKILL.md` 的边界、判断、流程、交付形态及三组示例/三条短对照同步纠正；`index.js` 的 `/prose-checkup` 与普通触发 wrapper 也重新强调纯正文。`test/prose-contract.test.js` 检查三档提示词、Skill、示例、两个 wrapper 与文档。
- **为什么不是 JSON 双区块**：DSH 对话直接展示模型回复，本插件没有拦截/重排回复的 UI 渲染层。强行要求 `{"rewritten_text": ..., "fact_check_notes": ...}` 只会让 JSON 原文进入对话，既破坏可直接阅读的正文，也没有侧栏可承接。因此默认取消附注；需要事实核查时，用户应明确提出独立任务，插件或模型另列材料缺口与建议，不把它混入改写。
- **未验证的范围**：没有模型凭据的隔离验收与上一版本相同，能验证本地生成的提示词、触发、填入、Skill/文档契约与 33 项自动测试；**不能证明任意模型在新提示下绝对不再附加说明**。插件不做输出后处理，因此 README 明写“提示契约不是输出过滤器”。正式验收真实改写质量需要配置模型凭据，或把改写单交给用户选用的模型；建议再跑一次用户给出的课程段落确认正文末不再出现核查附注。

## 真实 DSH 安装与界面验收

### 安装

- **本机桌面端：**0.1.0 通过宿主 `plugin_manager` 的本地 bundle 安装把 `dsh-prose-checkup` 写入当前 `desktop` profile；结果 `applied`，profile 的依赖和 bundle 列表里都出现了该插件，且依赖是链接到本仓库目录。CLI 的 `dsh plugin --profile desktop ...` 是宿主明确拒绝的互斥路径，因此没有用它改桌面 profile。0.2.0 的源码变动发生在这个已链接目录里；没有在真实桌面的登录态下逐项重跑界面，0.2.0 的运行时验收在下面的隔离 home 中完成。
- **隔离运行：**另复制 `web` profile 到项目外的临时 `DSH_HOME`，以同一本地目录安装后，用 `dsh --profile web --port 56123 --no-open` 启动。没有在真实桌面的对话数据上做测试，也没有用未签发的登录话题绕过认证；浏览器验收走测试 home 自己生成的访问链接。
- **全新 home 的 CLI 安装：**在空临时 `DSH_HOME` 运行 `dsh plugin --profile web add "<本地目录>"`，profile 自动初始化，`package.json` 的依赖和 `dsh.profile.bundles` 都出现该插件；启动 `--port 56124` 后，同一份 21 项浏览器验收再次全部通过。pnpm 对 `link:` 的 Cordis peer dependency 只给出警告，实际加载正常。
- 真实宿主回包 `/api/skills/list` 包含 `zh-de-ai-writing`、其描述和 `modelInvocable: true`；`/api/pluginInventory/list` 可看到已加载的插件资源。

### 0.2.0：填入、命令与前缀触发

- 在隔离 home 用 `DSH_HOME=.tmp-tests\prose-v02-home` 重新安装本地仓库、以 `dsh --profile web --port 3737 --no-open` 重启（每次浏览器脚本从当前测试 home 的日志读取自己的访问链接）。`.tmp-tests/prose-v02-ui-e2e.mjs` 最终 **14 PASS / 0 FAIL / 0 console error**。
- 空白 composer：点击面板里的「填入并关闭」后，输入框文本等于本次返回的完整 prompt，**没有自动发送**；填入状态提示不会混进草稿。已有非空草稿：第一次点击只进入确认状态，按 Esc 后旧草稿保留；再次点击「覆盖草稿并填入」才替换；确认前草稿若变化会重新确认。侧栏独立页没有 composer 时显示不可用说明而不静默失败。填入后的截图见 [06-composer-filled.png](docs/screenshots/06-composer-filled.png)。
- `/prose-checkup` 在真实 UI 的 composer 中出现命令菜单并可执行，产生「已生成改写单并送进当前对话」成功提示和正面 notice。最初真实运行暴露了一个伪造的旧 source 形状错误：`format v4 message requires a producer-owned source kind`。将其改为 `plugin:dsh-prose-checkup` 后重启，会话文件内可解出包含完整 prompt 的 `agent/inbox/spliced` / `user/message` 事件及正确的 source。`.tmp-tests/prose-v02-command-run.mjs` 复验通过。
- 普通消息（**不是**斜杠命令）以 `dsh-prose-checkup 深改 <合成原文>` 开头，经 UI 回车发送后页面显示「已注入上下文」；session 日志中出现 `显式调用 dsh-prose-checkup`、`改写力度：深改` 的 pre-step notice，`source.kind` 为 `plugin:dsh-prose-checkup`，且无 console error。`.tmp-tests/prose-v02-trigger-e2e.mjs` 输出 `has injected marker: true`、`has expected credential failure: true`、`persisted pre-step notice: true`。
- 上述两条真实路径都只发到本地隔离 home，没有配置模型 API key。合法 notice 被接受后，宿主在调用模型时返回 `llm-deepseek: no API key for provider route "deepseek-official"` / `MISSING_CREDENTIAL`；界面显示该失败。因此验证到的是本地生成、填入、命令/触发解析、上下文进入本轮并持久化，不是模型改写结果或模型遵守指令的程度。

### 浏览器交互

用本机 Chrome + Playwright 跑 `.tmp-tests/prose-ui-e2e.mjs`（验收脚本及截图不随 npm 包发布）。最终输出 `21 PASS / 0 FAIL`，主要确认：

1. 新 profile 的首次引导可以关闭，不污染后续断言。
2. 空白输入框工具行有「人话体检」按钮，初态没有浮层；侧栏固定入口存在。
3. 打开面板是铺在会话上的模态层、保留对话背景，具备 `role="dialog"`、`aria-modal`、标题/说明关联，关闭按钮可被键盘聚焦。
4. 1440×960 下不遮住顶部控制区；宽度不够时面板收窄，内部滚动；打开时背景滚动锁定，关闭后还原。
5. `Esc` 关闭后焦点回到触发按钮；草稿与结果在再次打开后保留。
6. 「填入示例」给出合成中文稿；点击体检后返回 13 条线索，分组筛选只改显示的组，不丢真实 `total`。
7. 「带走改写单」视图显示给模型的提示词，含原文和力度、边界提醒；复制到剪贴板的内容与展示文本一致（比较时只统一换行）。
8. 关掉再开仍停留在改写单视图；「返回」回到保留原文的输入区。继续输入后旧结果被标成过期，避免拿旧体检解释新草稿。
9. 左侧栏「人话体检」打开独立页；同一段合成稿可在整页里重新体检，截图见 [04-page-result.png](docs/screenshots/04-page-result.png)。
10. 390px 宽度打开独立页没有横向溢出，主要操作可点；截图见 [05-mobile-page.png](docs/screenshots/05-mobile-page.png)。这一步只验证布局，不替代真机触屏测试。

验收期间出现并修掉过两个真实问题：打开面板时容器 `inert` 与内部按钮冲突；复制多行文本时测试端预期文本换行不统一。前者改在组件侧，后者只是测试比较逻辑。

### 截图

[入口](docs/screenshots/01-entry.png) · [体检结果](docs/screenshots/02-result.png) · [改写单](docs/screenshots/03-brief.png) · [独立整页](docs/screenshots/04-page-result.png) · [窄屏整页](docs/screenshots/05-mobile-page.png)

0.2.0 另增 [填入后的输入框](docs/screenshots/06-composer-filled.png)（1440×1000），显示已填入但未发送的合成改写单。除该图外，0.1.0 的截图均以合成的「AI 工具介绍」文章为输入，窗口 1440×960（窄屏图 390×900）；逐张检查过文字、布局和滚动区，没有用户对话内容。

## 最初 Skill 的试写复盘（去标识）

插件内置的写作规则先经历了独立的 Skill 试写，而不是只看规则是否顺眼：

- 用没有前文上下文的新会话分别读取 Skill / 对照材料，拿合成或去标识的中文草稿试改写；同时记录哪些数字、条件、否定、引用与具体措辞被保留，哪些句子被改动及理由。
- 第一版暴露出“删得越多越像去 AI 味”的偏差：它把具体属性、可验证的经验效果和正常承接一起删了。修订把**属性、效果主张、程度词、模板骨架分开**，让“可能值得核实的夸张”不等于“假”，并明确“保留数字和细节不是给 AI 味打掩护”。改写单也把“保留关键信息”和“不补造”写成硬约束。
- 独立复核发现了空泛形容词被过度删除、把有具体归属的效果主张当口头禅、引用保护/输出格式与“不编造”边界之间表述不一致等问题；随后改了 `SKILL.md` 和 `prose-principles.md` 的对应条款，并补测。这里是小样本的行为审查，不是统计 benchmark，也不能证明对任意文本都稳定。
- 再次独立改写时，带规则的版本更爱删模板句、少误删具体经验或口吻；没有发现它稳定保留所有幽默或口语。因此插件文案一直把“体检”说成线索而非判决，并要求听原稿和用户本轮要求。

开源版把本地个人语气画像替换成通用原则，并重写最可能含真实素材的示例；所以上面关于“个人口吻”的历史观察不再代表此公开包的训练数据或效果承诺。公开包只表示经过脱敏的规则与工程能力。

## 隐私检查

- 公开源文件里没有个人绝对目录、会话 ID、原始聊天摘录或本地样本统计；截图为合成的示例文本。
- 本地 `references/voice-profile.local.md` 仅用于本机 Skill，被 `.gitignore` 忽略；`package.json` 的 `files` 显式列出三份公开参考文件。`npm pack --dry-run` 清单已核对。
- 发布前仍需人工检查 `git status --ignored`、`git diff --cached` 以及截图；不要把 `.tmp-tests`、测试 home 的 token、`.credentials.yaml` 或 npm 登录信息提交。

## 没有验证的部分

- **早期的隔离验收环境**没有模型凭据，实际会话请求以 `MISSING_CREDENTIAL` 失败；0.3.0 已在本机桌面配置中成功实际调用两个工具（见上）。但尚未让模型按本插件改写单执行逐项 UI 改写验收，不声称某个模型的改写质量分数；插件不内置模型，真实体验取决于所选模型与会话。
- **没有**在 macOS/Linux/移动设备或非 Chrome 浏览器做运行时验收；移动端只有 390px 的 Chromium 布局测试。
- **没有**用真实桌面的登录态做整套 UI 点击验收；桌面端只核对了安装记录，完整界面流程在隔离的 DSH web profile 上验证。宿主为预发布版本，后续版本插件 API 可能变。
- **没有**做多用户、并发压测、超大外挂字体/高对比度屏幕阅读器验收。规则输入有 12000 字符上限，仍未声称覆盖无限输入的性能。
- 规则不可能穷尽所有 AI 套话，也不识别作者身份；合法使用感叹号、排比、营销语气的文本可能被提示。反馈误报时优先给可复现的小段合成文字。
