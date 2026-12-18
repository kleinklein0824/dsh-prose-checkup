# 人话 · dsh-prose-checkup

[![tests](https://img.shields.io/badge/tests-68_passing-2f6f4e)](#开发与测试) [![node](https://img.shields.io/badge/node-%3E%3D20-3c873a)](#开发与测试) [![license](https://img.shields.io/badge/license-MIT-555)](#许可)

源码与问题反馈：[github.com/kleinklein0824/dsh-prose-checkup](https://github.com/kleinklein0824/dsh-prose-checkup)

一个本地优先的 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 插件。它把「中文写作体检」放到会话输入框旁和左侧栏：先指出稿子里哪里可能模板化、空泛、过度包装或把效果说得过满，再把改写单直接填入当前输入框、交给 `/prose-checkup` 命令，或用显式触发词带进当前对话。改写判断本身也随插件进入 Harness：`zh-de-ai-writing` Skill，以及两个可调用的工具。

> 它检查的是可观察的文风线索，**不判作者、不给“AI 分数”、不承诺绕过检测器**。文风会重叠，没撞上规则也不等于不是套路；撞上规则也不等于应该删。最终怎么改，仍是写作者和上下文的事。

![人话体检结果面板](docs/screenshots/02-result.png)

## 它做什么

- **会话里的体检面板**：输入框工具行的「人话体检」打开浮层面板；左侧栏也有固定入口，打开独立整页。两处草稿分开保存。面板可关闭重开，草稿、力度和当前结果保留；支持 `Ctrl/⌘ + Enter` 体检、`Esc` 关闭并把焦点还给触发按钮。
- **按语境看的线索，不是删词命令**：结果分五组——模板骨架、空评价与夸张、行话、待核实的主张、程度词。每条给出命中片段、行/列位置、为什么可能刺眼、能往哪里改；可按组筛选。默认最多展示 100 条，总数不截断。
- **三档力度**：轻修、标准（默认）、深改。力度进入改写单，不改变扫描命中。
- **给模型的改写单**：把原文、所选力度、体检线索和硬边界拼成一份 prompt。可以直接填入当前会话输入框或一键复制；提示模型保住数字、条件、否定、引用、路径、代码和链接，不补造证据，不硬塞“人味”口头禅，已经自然的地方可以少改或不改。
- **改写正文保持干净**：改写单明确要求模型**只输出改写后的正文**，不加标题、前言、免责声明、事实核查、依据缺口、置信度、删改说明或“未保留/删了什么”等前后附注，也不复述体检线索。无数据的效果或属性主张照原文保留为说法，不补证据，也不用“原文称/依据不足”这类校订旁白来提醒读者；原文已有的条件、来源与不确定性仍要保留。只有用户明确要审校或看差异时，才另列审校意见，不混进改写正文。
- **一键填入，不静默覆盖**：从输入框旁打开的面板里，改写单页的「填入并关闭」把完整改写单写回当前输入框，可以继续编辑后再发送，不替你提交。输入框已有草稿时，第一次点击只提示「覆盖草稿并填入」；再点一次才替换，草稿在确认前有变化会重新征得确认。侧栏独立页没有可写的会话输入框，仍可复制改写单。
- **两种可调用工具**：`prose_checkup` 返回结构化体检及供模型阅读的文字版；`prose_brief` 返回可复制的改写单。
- **内置 `zh-de-ai-writing` Skill**：插件挂载时把随包附带的 `SKILL.md` 注册到宿主的 skills 目录（`source: "plugin"`）。即使不打开面板，也可以让 Agent 按这份 Skill 来审校或改写。
- **显式触发也能接力**：在普通消息开头写 `dsh-prose-checkup`、`prose-checkup`、`zh-de-ai-writing`、`人话体检` 或 `文风体检` 并附上原文，插件会先在本机生成改写单，再把其作为模型可见上下文附加到本轮；也可以直接使用 `/prose-checkup [light|standard|deep] <原文>`。触发只看消息开头，而且只认用户原始消息；正文里随口提到插件名不会触发。
- **保护内容边界**：围栏代码、行内代码、链接目标、引用块和真正用于引用的引语在有把握时跳过扫描；代码与 URL 交错时不会互相吞并，HTML 标签归入代码保护而不是链接，引语不跨空行，短修辞引号仍会被检查。未闭合的代码围栏把剩余文本当代码保护。统计里会显示跳过了多少处。

更多截图见 [`docs/screenshots`](docs/screenshots)：[独立整页](docs/screenshots/04-page-result.png)、[改写单](docs/screenshots/03-brief.png)、[390px 宽独立页](docs/screenshots/05-mobile-page.png)、[入口](docs/screenshots/01-entry.png)。

## 为什么不需要语料库或知识库

使用它**不需要准备语料、向量库或训练数据**。插件不训练分类器，也不靠检索知识库判断文风，它只做两件明确的事：

1. `lib/core.js` 用人工维护的短语/正则规则、重叠优先级和上下文线索，检查本轮原文中可观察的表达；围栏代码、引用、链接目标等有保护区，输入上限 12000 字符。规则命中了什么、位置在哪里、可能为什么显得空，都按固定规则给出。
2. `buildBrief()` 把原文、所选力度、最多 12 条线索摘要和改写边界拼成一份确定性改写单。发送后，由宿主当前配置的模型按随包 `zh-de-ai-writing` Skill 的改写方法处理。提示词由本地模板和规则结果拼成，不调用模型来“生成提示词”，也不访问外部知识库。

所以，**本地体检、生成或填入改写单都不需要语料库**；真正改写时用到的是所选模型自身的中文能力、原文、会话上下文和用户的额外要求。`references/` 里的例子与语气原则只是写作判断的参考，不是关于用户事实的证据，更不是需要检索的事实库。需要特定领域事实时，请把可靠材料放进当前对话或自行核实；插件不会补造。

体检线索只用于帮模型决定怎么改，不是要泄露给读者的内部旁白。防编造靠的是改写时的约束：没数据的“提升效率”“操作简单”保留为原文主张，不加证据，也不升格成“已解决/已证实”；删掉没有所指的空夸时直接就删。**不把“依据缺口”“未保留”这类审校口吻写进正文**，因为那会从一种公文腔变成另一种“AI 审校腔”。这不需要额外的语料或事实核查知识库；真要核实外部事实，应由用户提供材料或单独核实。

**参考了什么**：README 的组织方式参考官方 [DeepSeek Harness README](https://github.com/deepseek-ai/deepseek-harness/blob/master/README.md) 的开发者预览提示、安装与运行先行、边界透明、贡献与许可分开说明等写法，以及它强调的插件化扩展方式。写作判断中的“写够必要信息，再删重复、装饰与推理痕迹”“保留每个承载事实的从句，不把删减当成目的”等理念，参考官方 [`dsh-prose-standard` 的 SKILL.md](https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/skills/dsh-prose-standard/SKILL.md) 与 [示例](https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/skills/dsh-prose-standard/references/examples.md)；中文套话线索、三档力度、`zh-de-ai-writing` Skill 与改写单是本项目的适配和重新表述。官方没有为本项目背书，也没有提供本项目的插件代码、中文规则或效果保证。

## 先看边界

- 不是 AI 作者鉴定、AIGC 检测或“去 AI 检测率”工具。输出的只是局部词句线索，存在误报和漏报，也有 12000 字符上限。
- 插件自身不改写、不调用模型，也不带模型 API key。**改写单只是提示词**；真正改写发生在你把正文或改写单发进会话之后，由当时配置的模型和 Skill 完成。宿主缺少模型凭据时，本地体检、填入和上下文注入仍能完成，随后模型调用会由宿主报告凭据缺失，插件不会假装已经改写。
- **纯正文是提示契约，不是输出过滤器。** 插件不接管模型回复的渲染或后处理，无法自动删除模型违背指令写下的附注，也不保证任一模型的改写质量。0.2.1 取消了提示词、Skill 和示例中要求文末加“依据缺口/删改说明”的旧写法并加了回归测试；如果某次回复仍带附注，请在对话中明确说“只保留改写后的正文”，或换用更遵从指令的模型。需要事实核查时请把它当独立任务，不要当作默认改写的一部分。
- “删 AI 味”不是把原文里所有可能显得正式、自信或带形容词的话删掉。属性、选择、偏好、效果主张和不确定性都是内容；纯程度词、万能赞美和说了等于没说的模板才优先处理。不能为了显自然而加没依据的数据、例子、体验或新的人设。
- 文案干净只能说明没发现模式化表达。不要用结果证明或否定任何人的身份。

## 安装

要求：DeepSeek Harness `0.3.0-rc.3` 上测试通过；Node.js ≥ 20；包声明 `@deepseek-ai/cordis ~4.0.4` 为 peer 依赖，无需在插件仓库里另行安装。

当前采用 MIT 许可，源码在 GitHub 公开维护，可直接作为本地插件安装；尚未发布到 npm。每个版本同时提供 GitHub Release 的 `v0.2.2` 等标签与打包附件，发布说明见 [`CHANGELOG.md`](CHANGELOG.md)。若之后发布到 npm，会在此更新安装方式。

### DeepSeek Harness 桌面端

在应用的插件管理界面安装本地插件，指向本仓库目录或 `npm pack` 生成的 `.tgz`。桌面端 profile 由应用进程管理，`dsh plugin --profile desktop ...` 会被 CLI 拒绝，这是正常的互斥保护。本机安装使用宿主提供的 `plugin_manager` 接口完成，结果和包在产品上的验证见 [VALIDATION.md](VALIDATION.md)。

> `dsh plugin ... add <本地目录>` 通过 pnpm link 安装时，pnpm 可能提示 `@deepseek-ai/cordis` peer dependency 无法从链接目标解析；在已验证的 DSH `0.3.0-rc.3` 上它不阻止插件加载。更新版本的宿主若要求依赖从 profile 解析，请改用打包后的 `.tgz` 或已发布的 npm 包。

### Web profile 的 CLI

先拿到仓库或打包文件，然后在插件目录外执行：

```powershell
# 也可以先克隆源码
git clone https://github.com/kleinklein0824/dsh-prose-checkup.git

# Windows PowerShell：把目录本身作为本地插件安装
dsh plugin --profile web add "C:\path\to\dsh-prose-checkup"

# 或者先打成包，再安装产物
npm pack
dsh plugin --profile web add "C:\path\to\dsh-prose-checkup-0.2.2.tgz"
```

目录安装会把本机路径链接进 profile，适合本地开发；tgz 是独立快照，适合分发。安装或更新后，按宿主提示重载插件或重启对应 DSH 服务。卸载、禁用和更新统一走应用内插件管理界面。

> 开发中的独立验证环境可以用 `DSH_HOME` 指向一个临时目录，不要拿真实用户数据做 UI 压测。

## 用起来

### 在面板里

1. 打开会话或左侧栏「人话体检」，把中文稿贴进「原文」（或点「填入示例」）。
2. 选轻修、标准或深改，点「体检这段文字」。
3. 看五组线索，按组筛选；这些是提示，不是逐条待办。引用、代码、链接和数字优先不动。
4. 点「带走改写单」，检查力度和原文。从输入框旁打开的面板可点「填入并关闭」，把改写单放进当前对话的输入框，继续编辑后再发送；输入框已有草稿时会要求再点一次「覆盖草稿并填入」。也可以点「复制改写单」自行粘贴。
5. 回来继续改时，草稿和上次结果会保留；原文改过后旧结果会提示重新体检，避免把旧线索套到新稿上。

### 在对话里显式触发

**斜杠命令**在本地运行，再把生成的改写单送进当前对话：

```text
/prose-checkup 这个方案旨在赋能团队，打造极致体验，具有非常重要的意义。
/prose-checkup deep 这个方案旨在赋能团队，打造极致体验，具有非常重要的意义。
```

力度可写 `light` / `standard` / `deep` 或 `轻修` / `标准` / `深改`，可加空格或冒号；省略时默认标准。命令成功卡会说明已生成并送进对话；缺少原文时返回用法，不会调用模型。这里的命令名是 ASCII 的 `prose-checkup`。

**普通消息前缀触发**让你不必打开面板，也不用记斜杠。把下列任一名词写在消息开头，再附原文即可；可选前缀「请 / 麻烦 / 帮我」「用 / 使用 / 调用」、可选的 `@`，力度可放在名词后或在方括号、圆括号里：

```text
dsh-prose-checkup 这个方案旨在赋能团队，打造极致体验。
@prose-checkup deep 这个方案旨在赋能团队，打造极致体验。
人话体检【轻修】这个方案旨在赋能团队，打造极致体验。
请用 zh-de-ai-writing 标准：这个方案旨在赋能团队，打造极致体验。
文风体检：这个方案旨在赋能团队，打造极致体验。
```

可用触发词：`dsh-prose-checkup`、`prose-checkup`、`zh-de-ai-writing`、`人话体检`、`文风体检`。它只检查用户原始消息的开头，只处理 `source.kind === "user"` 的消息；正文中段或讨论插件时随口提到不会命中。命中原文本不会被改写；插件通过宿主的 `agent/pre-step` 把改写单作为附加的模型上下文放进本轮。内部消息的 `source.kind` 是 `plugin:dsh-prose-checkup`，因此不会再次触发自己。宿主没有提供 commands 或事件接口时，面板、工具和 Skill 仍可使用，只是显式触发不可用。

### 让 Agent 直接调用

安装并启用插件后，模型可以看到三个入口：

| 入口 | 入参 | 作用 |
| --- | --- | --- |
| `prose_checkup` 工具 | `text`（必填，≤12000 字符），`level`（`light` / `standard` / `deep`，默认 `standard`） | 返回分组计数、每条线索的位置、片段和说明，以及供模型阅读的文字摘要。 |
| `prose_brief` 工具 | 同上 | 返回可填入输入框或复制的改写单，不直接改写正文。 |
| `zh-de-ai-writing` Skill | 在技能目录发现，或对话里直接点名 | 给出三档力度、五步改写、原稿核验和参考文件；按需读 `references/`。 |

工具输出是稳定的 JSON 形状（`ok`、`kind`、`level`、`total`、`findings`、`groups`、`stats` 等）。`prose_checkup` 的 `findings[]` 含 `ruleId`、`group`、`title`、`message`、`matched`、`line`、`column`、`start`、`end`；公开的文字版由 `formatAnalysis()` 生成。插件不把这些内容写进文件。

也可以不用命令，直接让模型使用 Skill：

```text
用 zh-de-ai-writing 改写下面这段，保留数字、条件和我的语气。

[粘贴原文]
```

### 本地 RPC（给客户端或二次开发）

仅当宿主有 `webServer` 时注册同源的 `POST /dsh-prose-checkup/api`。请求体是 JSON 对象：

```json
{ "method": "health" }
{ "method": "analyze", "args": { "text": "原文", "level": "standard" } }
{ "method": "brief", "args": { "text": "原文", "level": "deep" } }
```

`health` 返回插件名、版本和字符上限；`analyze` 与 `brief` 调用和工具同一套核心函数。请求体上限 256 KiB，超出返回 413；非 POST 返回 405；跨源 `Origin` 返回 403；未知方法返回 400。没有注册路由权限或存根的其他来源不会摸到内容。鉴权由宿主 web server 负责，仓库不内建网络监听器或外传地址。

### 可选配置

宿主配置里给该插件传 `enabled: false` 时，`apply()` 直接返回，不注册工具、路由或 Skill。正常使用不需要配置任何 API key、模型或网络地址。

## 隐私与本地性

- 扫描、拼改写单、填入输入框、复制都在本机完成。插件不主动访问外部服务、没有第三方依赖、不写日志文件、不保存检查历史；客户端只向同源 `/dsh-prose-checkup/api` 发本地 POST。粘贴的原文只作为浏览器内存里的 React 状态和一次本地请求体存在。
- 改写单会在文本框里显示，复制由系统剪贴板管理；剪贴板是否被其他程序读取或保留，不由此插件控制。完整原文会放进改写单，发给模型前请先确认有没有不想发出去的内容。
- 点击「填入并关闭」只改输入框，不发送消息。只有你随后点发送，或主动用 `/prose-checkup`、普通消息开头的显式触发词调用时，改写单才会作为会话内容进入本轮并可能离开本机；那一步由 DeepSeek Harness 和所配置的模型网关处理，适用它们各自的隐私条款，不是本插件的本地承诺。
- **公开仓库不附任何人的私人语气画像或私人对话摘录。** `references/voice-profile.md` 是通用的声音保留原则；`references/voice-profile.local.md` 被 `.gitignore` 与 npm 打包白名单排除，只供本机可选覆盖。详见 [隐私与开源清理](docs/architecture.md#隐私与开源清理)。

## 架构与源码

```text
dsh-prose-checkup/
├── index.js                    # Cordis 入口：工具、同源 RPC、Skill、/prose-checkup 与显式触发
├── client.js                   # 浏览器模块：面板/整页、草稿、填入输入框、剪贴板和手工 CSS
├── lib/core.js                 # 唯一的扫描/组装核心与触发词解析，无依赖、无 I/O
├── SKILL.md                    # zh-de-ai-writing 主指令
├── references/                 # 官方原则提炼、通用语气原则、正反例
├── locale/                     # zh / en 面板文案
├── docs/                       # 架构说明与本机验证截图
├── eval/                       # 合成用例、硬约束评分器、离线/真实/重评入口
├── scripts/                    # npm pack 白名单校验
├── test/                       # node:test 单测、评测器测试与清单漂移测试
├── .github/workflows/ci.yml    # Ubuntu / Windows × Node 20 / 22 的 CI
└── cordis.patch.yml            # DSH bundle 挂载声明
```

面板、模型工具、RPC、`/prose-checkup` 和前缀触发共享 `lib/core.js`，所以不会各跑一套规则。主要模块、数据流、保护规则和隐私边界在 [`docs/architecture.md`](docs/architecture.md)。验证只使用合成示例；研发过程、修订原因和未测范围在 [`VALIDATION.md`](VALIDATION.md)。

## 开发与测试

```powershell
# 纯 Node，无构建步骤、无运行时依赖
npm test
npm run check
npm run eval:offline
npm run pack:check
```

- `npm test`：目前 68 项通过。覆盖空/超长/非字符串输入、五组规则及优先级重叠、代码/链接/HTML/引文保护与未闭合围栏、短修辞引号与同句证据边界、公文空转/加粗清单墙/网感口头禅和技术词排除、emoji 的 UTF-16 位置、CRLF、确定性、改写单文本、RPC 错误分支、宿主注册桩、Skill frontmatter、显式触发词解析、`agent/pre-step` 注入、`/prose-checkup` 命令、“只交改写正文、不得要求依据缺口/删改附注”的提示词与文档契约回归、客户端填入状态、评测器正反守卫和 `npm pack` 公开文件白名单。
- `npm run check`：对入口、客户端、核心、评测脚本和打包校验脚本跑 `node --check`。
- `npm run eval:offline`：对 6 个合成中文用例检查改写单契约、评分器正反守卫和人工合格样例，不联网、不需要 key；它验证的是工程约束，**不是真实模型质量分数**。
- `npm run pack:check`：运行 `npm pack --dry-run --json` 并校验白名单，防止私人语气文件、测试、评测、脚本或 CI 文件进入分发包；`files` 白名单、版本、测试徽章和 CHANGELOG 的漂移也有自动测试。
- 实际验证用了隔离 `DSH_HOME` 里的 DSH `0.3.0-rc.3` web profile 加 Headless Chrome。0.1.0 的 21 项交互断言、0.2.0 的 14 项填入交互断言均通过；显式命令与普通前缀触发在真实会话里生成了合法的 `plugin:dsh-prose-checkup` 上下文，并持久化进 session 事件。隔离环境没有配置模型 API key，因此后续模型请求以 `MISSING_CREDENTIAL` 失败，未验证实际改写质量。0.2.1 修复了插件自身要求追加核查附注的契约矛盾，详见 [`VALIDATION.md`](VALIDATION.md)；模型是否遵守纯正文约束仍需在有凭据时另行验收。
- `.github/workflows/ci.yml` 在 push 到 `main`、pull request 和手动触发时，于 `ubuntu-latest` / `windows-latest` × Node `20` / `22` 上运行 `npm test`、`npm run check`、`npm run eval:offline` 和 `npm run pack:check`。CI 不访问真实模型。

### 可选的真实模型评测

真实模式**只在你主动运行时**发起网络请求，每个合成用例一次 chat completions 请求，可能产生模型费用；`npm test`、CI 和安装/使用插件都不会自动调用它。默认使用 DeepSeek 的 OpenAI-compatible 接口与 `deepseek-chat`，也可用环境变量改名或改地址：

```powershell
$env:DEEPSEEK_API_KEY = "你的 key"
npm run eval:real -- --out eval/results/real.json

# 可选：PROSE_EVAL_API_KEY、PROSE_EVAL_MODEL、PROSE_EVAL_BASE_URL、PROSE_EVAL_TIMEOUT_MS
# 例如指向别的 OpenAI-compatible 服务：
$env:PROSE_EVAL_API_KEY = "你的 key"
$env:PROSE_EVAL_MODEL = "model-name"
$env:PROSE_EVAL_BASE_URL = "https://example.invalid/v1"
```

运行前会先拒绝缺少凭据的调用；请求使用 `temperature: 0`、`stream: false`，不自动重试，单个 case 的错误会记入报告并返回非零退出码，key 不写入报告。输出只进 `.gitignore` 忽略的 `eval/results/`。之后可以离线重评保存的原始输出，不再调用模型：

```powershell
node eval/run.mjs --replay eval/results/real.json --out eval/results/replayed.json
```

`eval/scorer.mjs` 只检查可机械验证的硬约束——非空、保留必含事实、不带禁词、不带审校附注、长度比例在界内——不是文风分数，也不判断作者。`eval/cases.json` 的 `sampleOutput` 是人工合成样例，仅用于证明“好样例能过、坏样例会被拦住”；真实模式仍依赖用户配置的模型与凭据，本仓库不承诺具体质量分数。

欢迎修 bug、补通用规则、增加测试。改动前读 [`CONTRIBUTING.md`](CONTRIBUTING.md)；尤其不要提交个人语气资料、API key、会话原文或带真实用户信息的截图。

## 名称与来源

- 包名和插件 id：`dsh-prose-checkup`；面板品牌：**人话 · 中文写作体检**；随包 Skill 名：`zh-de-ai-writing`。
- `references/prose-principles.md` 中的可迁移写作原则取自 DeepSeek Harness 官方仓库的 [`dsh-prose-standard`](https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/skills/dsh-prose-standard/SKILL.md) 及 [官方参考示例](https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/skills/dsh-prose-standard/references/examples.md)；中文套话识别、三档力度、改写单、公开语气原则与防止“去 AI 味变人设”的规则是本项目的适配，不是官方原文，也不意味着官方背书。
- 本项目与 DeepSeek 官方没有隶属或背书关系，只在 DeepSeek Harness 的插件接口上运行。DeepSeek、DeepSeek Harness 是其各自权利人的商标。

## 许可

代码、Skill 文案和文档采用 [MIT License](LICENSE)。第三人称材料如另有许可，已在来源处注明。
