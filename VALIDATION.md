# 验证记录与边界

验证日期：2026-12-17，记录对应 `0.2.2`；环境：Windows、Node.js `v26.7.0`、npm `12.0.2`、DeepSeek Harness `0.3.0-rc.3`。0.1.0、0.2.0 与 0.2.1 的验收保留在下面用于追溯。

## 0.2.2：核心精度、工程防线与可选评测

- `npm test`：**68 / 68 通过**。在 `0.2.1` 的 33 项基础上，补齐 11 项核心扫描回归、客户端文案与填入状态测试、内嵌字典同步、评测器正反守卫/请求失败不重试/离线重评测试，以及版本/CHANGELOG/测试徽章漂移与发布白名单测试。
- `npm run check`：通过，覆盖 `index.js`、`client.js`、`lib/core.js`、`eval/run.mjs`、`eval/scorer.mjs` 和 `scripts/verify-pack.mjs` 的语法检查。
- `npm run eval:offline`：6 个合成用例的改写单契约、人工合格样例与评分器正反守卫均通过；输出明确标注离线结果不代表真实模型质量。
- `npm run pack:check`：`0.2.2` 的 dry-run 清单为 **24 个文件**；含公开入口、语言包、三份公开参考、公开文档与截图，不含私人 `.local.md`、测试、评测、脚本、CI 或临时目录。校验器会拒绝额外泄漏的文件；该正反路径由自动测试覆盖。
- 核心修复与 3 条保守规则的范围见 [`CHANGELOG.md`](CHANGELOG.md)，未改变零运行时依赖、纯函数、输入上限或纯正文改写契约。
- **未做的外部验收**：真实模型评测模式需要显式配置用户凭据并可能产生费用，本次自动验证与 CI 不调用它；没有把合成样例当作真实改写质量证明。已配置但未在此环境实测的外部服务/凭据不能算通过。浏览器端既有 0.2.0 填入与触发验收保留作历史记录，0.2.2 未改浏览器交互代码，未新增 UI 回归操作；新增的是客户端纯函数与字典一致性测试。

## 自动测试

在仓库根目录运行：

```powershell
npm test
npm run check
npm pack --dry-run --json
```

- `npm test`：**68 / 68 通过**（无第三方测试依赖）。覆盖空/超长/非字符串输入；五组规则、重叠优先级、条数上限与真实总数；代码/链接/引文保护和未闭合围栏；emoji 后的 UTF-16 行/列；数字主张、CRLF、确定性；改写单与文本输出；RPC 正常路径和 405/403/400/413 分支；真实本机 HTTP 端口；Host 工具与内置 Skill 注册；bundle 清单与中英字典键集合；0.2.0 的触发词边界、pre-step 注入、显式触发不循环、缺少原文提示、`/prose-checkup` 命令与旧宿主降级；0.2.1 的纯正文契约回归；以及 0.2.2 新增的核心精度、评测器、客户端状态、字典同步、清单漂移与打包泄漏回归。
- `npm run check`：入口、客户端、核心、评测与打包校验脚本全部通过 `node --check`。
- `npm pack --dry-run --json`：`0.2.2` 清单共 **24 个文件**；公开包不包含 `voice-profile.local.md`、私人校准备份、测试临时目录、评测样例/结果、CI、验收脚本或环境凭据；只带三份公开参考和六张文档截图。
- `npm run eval:offline`：**6 / 6 通过**；验证的是提示契约、人工合格样例和评分器正反守卫，不联网，也不衡量模型文风。
- 自动评测的真实模式与离线重评入口见 [`README.md`](README.md#可选的真实模型评测)；真实模式必须由用户显式运行并提供凭据，不在 CI 中调用。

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

- **没有**在验收环境成功让模型实际调用这两个工具或按改写单执行：隔离 home 没有模型凭据，实际会话请求以 `MISSING_CREDENTIAL` 失败。因此只验证本地体检、改写单、填入/触发路径与宿主接受上下文，不声称某个模型的改写质量分数。插件不内置模型，真实体验取决于所选模型与会话。
- **没有**在 macOS/Linux/移动设备或非 Chrome 浏览器做运行时验收；移动端只有 390px 的 Chromium 布局测试。
- **没有**用真实桌面的登录态做整套 UI 点击验收；桌面端只核对了安装记录，完整界面流程在隔离的 DSH web profile 上验证。宿主为预发布版本，后续版本插件 API 可能变。
- **没有**做多用户、并发压测、超大外挂字体/高对比度屏幕阅读器验收。规则输入有 12000 字符上限，仍未声称覆盖无限输入的性能。
- 规则不可能穷尽所有 AI 套话，也不识别作者身份；合法使用感叹号、排比、营销语气的文本可能被提示。反馈误报时优先给可复现的小段合成文字。
