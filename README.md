# 人话 · dsh-prose-checkup

[![tests](https://img.shields.io/badge/tests-26_passing-2f6f4e)](#开发与测试) [![node](https://img.shields.io/badge/node-%3E%3D20-3c873a)](#开发与测试) [![license](https://img.shields.io/badge/license-MIT-555)](#许可)

源码与问题反馈：[github.com/kleinklein0824/dsh-prose-checkup](https://github.com/kleinklein0824/dsh-prose-checkup)

一个本地优先的 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 插件。它把「中文写作体检」放到会话输入框旁和左侧栏：先指出稿子里哪里可能模板化、空泛、过度包装或把效果说得过满，再帮你带走一份可直接发给模型的改写单。它也把改写判断本身带进 Harness：`zh-de-ai-writing` Skill，以及两个可调用的工具。

> 它检查的是可观察的文风线索，**不判作者、不给“AI 分数”、不承诺绕过检测器**。文风会重叠，没撞上规则也不等于不是套路；撞上规则也不等于应该删。最终怎么改，仍是写作者和上下文的事。

![人话体检结果面板](docs/screenshots/02-result.png)

## 它做什么

- **会话里的体检面板**：输入框工具行的「人话体检」打开浮层面板；左侧栏也有固定入口，打开独立整页。两处草稿分开保存。面板可关闭重开，草稿、力度和当前结果保留；支持 `Ctrl/⌘ + Enter` 体检、`Esc` 关闭并把焦点还给触发按钮。
- **按语境看的线索，不是删词命令**：结果分五组——模板骨架、空评价与夸张、行话、待核实的主张、程度词。每条给出命中片段、行/列位置、为什么可能刺眼、能往哪里改；可按组筛选。默认最多展示 100 条，总数不截断。
- **三档力度**：轻修、标准（默认）、深改。力度进入改写单，不改变扫描命中。
- **给模型的改写单**：把原文、所选力度、体检线索和硬边界拼成一份 prompt。可以一键复制；提示模型保住数字、条件、否定、引用、路径、代码和链接，不补造证据，不硬塞“人味”口头禅，已经自然的地方可以少改或不改。
- **两种可调用工具**：`prose_checkup` 返回结构化体检及供模型阅读的文字版；`prose_brief` 返回可复制的改写单。
- **内置 `zh-de-ai-writing` Skill**：插件挂载时把随包附带的 `SKILL.md` 注册到宿主的 skills 目录（`source: "plugin"`）。即使不打开面板，也可以让 Agent 按这份 Skill 来审校或改写。
- **保护内容边界**：围栏代码、行内代码、链接目标、引用块和引号里的引用在有把握时跳过扫描；未闭合的代码围栏把剩余文本当代码保护。统计里会显示跳过了多少处。

更多截图见 [`docs/screenshots`](docs/screenshots)：[独立整页](docs/screenshots/04-page-result.png)、[改写单](docs/screenshots/03-brief.png)、[390px 宽独立页](docs/screenshots/05-mobile-page.png)、[入口](docs/screenshots/01-entry.png)。

## 先看边界

- 不是 AI 作者鉴定、AIGC 检测或“去 AI 检测率”工具。输出的只是局部词句线索，存在误报和漏报，也有 12000 字符上限。
- 插件自身不改写、不调用模型。**改写单只是提示词**；真正改写发生在你把正文或改写单发进会话之后，由当时的模型和 Skill 完成。
- “删 AI 味”不是把原文里所有可能显得正式、自信或带形容词的话删掉。属性、选择、偏好、效果主张和不确定性都是内容；纯程度词、万能赞美和说了等于没说的模板才优先处理。不能为了显自然而加没依据的数据、例子、体验或新的人设。
- 文案干净只能说明没发现模式化表达。不要用结果证明或否定任何人的身份。

## 安装

要求：DeepSeek Harness `0.3.0-rc.3` 上测试通过；Node.js ≥ 20；包声明 `@deepseek-ai/cordis ~4.0.4` 为 peer 依赖，无需在插件仓库里另行安装。

当前采用 MIT 许可，源码在 GitHub 公开维护，可直接作为本地插件安装；尚未发布到 npm。若之后发布包，会在此更新安装方式。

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
dsh plugin --profile web add "C:\path\to\dsh-prose-checkup-0.1.0.tgz"
```

目录安装会把本机路径链接进 profile，适合本地开发；tgz 是独立快照，适合分发。安装或更新后，按宿主提示重载插件或重启对应 DSH 服务。卸载、禁用和更新统一走应用内插件管理界面。

> 开发中的独立验证环境可以用 `DSH_HOME` 指向一个临时目录，不要拿真实用户数据做 UI 压测。

## 用起来

### 在面板里

1. 打开会话或左侧栏「人话体检」，把中文稿贴进「原文」（或点「填入示例」）。
2. 选轻修、标准或深改，点「体检这段文字」。
3. 看五组线索，按组筛选；这些是提示，不是逐条待办。引用、代码、链接和数字优先不动。
4. 点「带走改写单」，检查力度和原文，点「复制改写单」，回到会话粘贴、发送。
5. 回来继续改时，草稿和上次结果会保留；原文改过后旧结果会提示重新体检，避免把旧线索套到新稿上。

### 让 Agent 直接调用

安装并启用插件后，模型可以看到三个入口：

| 入口 | 入参 | 作用 |
| --- | --- | --- |
| `prose_checkup` 工具 | `text`（必填，≤12000 字符），`level`（`light` / `standard` / `deep`，默认 `standard`） | 返回分组计数、每条线索的位置、片段和说明，以及供模型阅读的文字摘要。 |
| `prose_brief` 工具 | 同上 | 返回可直接粘贴的改写单，不直接改写正文。 |
| `zh-de-ai-writing` Skill | 在技能目录发现，或对话里直接点名 | 给出三档力度、五步改写、原稿核验和参考文件；按需读 `references/`。 |

工具输出是稳定的 JSON 形状（`ok`、`kind`、`level`、`total`、`findings`、`groups`、`stats` 等）。`prose_checkup` 的 `findings[]` 含 `ruleId`、`group`、`title`、`message`、`matched`、`line`、`column`、`start`、`end`；公开的文字版由 `formatAnalysis()` 生成。插件不把这些内容写进文件。

也可以不用面板，直接说：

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

- 扫描、拼改写单、复制都在本机完成。插件不访问外部服务、没有第三方依赖、不写日志文件、不保存检查历史；客户端只向同源 `/dsh-prose-checkup/api` 发本地 POST。粘贴的原文只作为浏览器内存里的 React 状态和一次本地请求体存在。
- 改写单会在文本框里显示，复制由系统剪贴板管理；剪贴板是否被其他程序读取或保留，不由此插件控制。完整原文会放进改写单，发给模型前请先确认有没有不想发出去的内容。
- 真正发送对话后才可能离开本机：那一步由 DeepSeek Harness 和所配置的模型网关处理，适用它们各自的隐私条款，不是本插件的本地承诺。
- **公开仓库不附任何人的私人语气画像或私人对话摘录。** `references/voice-profile.md` 是通用的声音保留原则；`references/voice-profile.local.md` 被 `.gitignore` 与 npm 打包白名单排除，只供本机可选覆盖。详见 [隐私与开源清理](docs/architecture.md#隐私与开源清理)。

## 架构与源码

```text
dsh-prose-checkup/
├── index.js                    # Cordis 入口：工具、同源 RPC、Skill 注册
├── client.js                   # 浏览器模块：面板/整页、草稿、剪贴板和手工 CSS
├── lib/core.js                 # 唯一的扫描/组装核心，无依赖、无 I/O
├── SKILL.md                    # zh-de-ai-writing 主指令
├── references/                 # 官方原则提炼、通用语气原则、正反例
├── locale/                     # zh / en 面板文案
├── docs/                       # 架构说明与本机验证截图
├── test/                       # node:test 单测、RPC、宿主桩和清单测试
└── cordis.patch.yml            # DSH bundle 挂载声明
```

三条路径共享 `lib/core.js`，所以面板、模型工具和 RPC 不会各跑一套规则。主要模块、数据流、保护规则和隐私边界在 [`docs/architecture.md`](docs/architecture.md)。验证只使用合成示例；研发过程、修订原因和未测范围在 [`VALIDATION.md`](VALIDATION.md)。

## 开发与测试

```powershell
# 纯 Node，无构建步骤、无运行时依赖
npm test
npm run check
npm pack --dry-run
```

- `npm test`：目前 26 项通过。覆盖空/超长/非字符串输入、五组规则及重叠优先级、代码/链接/引文保护与未闭合围栏、emoji 的 UTF-16 位置、数字主张不误报、CRLF、确定性、改写单文本、RPC 错误分支、宿主注册桩和 Skill frontmatter。
- `npm run check`：对入口、客户端和核心跑 `node --check`。
- 实际验证用了隔离 `DSH_HOME` 里的 DSH `0.3.0-rc.3` web profile 加 Headless Chrome；21 项交互断言全过，并逐张看过截图。`dsh-prose-checkup` 在宿主的技能列表接口里返回 `zh-de-ai-writing`，`modelInvocable: true`。未做的是模型实际调用改写和真实桌面应用登录态下的逐项验收，详见 [`VALIDATION.md`](VALIDATION.md)。

欢迎修 bug、补通用规则、增加测试。改动前读 [`CONTRIBUTING.md`](CONTRIBUTING.md)；尤其不要提交个人语气资料、API key、会话原文或带真实用户信息的截图。

## 名称与来源

- 包名和插件 id：`dsh-prose-checkup`；面板品牌：**人话 · 中文写作体检**；随包 Skill 名：`zh-de-ai-writing`。
- `references/prose-principles.md` 中的可迁移写作原则取自 DeepSeek Harness 官方仓库的 [`dsh-prose-standard`](https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/skills/dsh-prose-standard/SKILL.md) 及 [官方参考示例](https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/skills/dsh-prose-standard/references/examples.md)；中文套话识别、三档力度、改写单、公开语气原则与防止“去 AI 味变人设”的规则是本项目的适配，不是官方原文，也不意味着官方背书。
- 本项目与 DeepSeek 官方没有隶属或背书关系，只在 DeepSeek Harness 的插件接口上运行。DeepSeek、DeepSeek Harness 是其各自权利人的商标。

## 许可

代码、Skill 文案和文档采用 [MIT License](LICENSE)。第三人称材料如另有许可，已在来源处注明。
