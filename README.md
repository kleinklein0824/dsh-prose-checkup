# 人话 · dsh-prose-checkup

[![tests](https://img.shields.io/badge/tests-145_passing-2f6f4e)](#开发与测试) [![node](https://img.shields.io/badge/node-%3E%3D20-3c873a)](#开发与测试) [![license](https://img.shields.io/badge/license-MIT-555)](#许可)

源码与问题反馈：[github.com/kleinklein0824/dsh-prose-checkup](https://github.com/kleinklein0824/dsh-prose-checkup)

一个本地优先的 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 插件。它把「中文写作体检」放到会话输入框旁和左侧栏：先指出稿子里哪里可能模板化、空泛、过度包装或把效果说得过满，再把改写单直接填入当前输入框、交给 `/prose-checkup` 命令，或用显式触发词带进当前对话。改写判断本身也随插件进入 Harness：`zh-de-ai-writing` Skill，以及两个可调用的工具。

> 它检查的是可观察的文风线索，**不判作者、不给“AI 分数”、不承诺绕过检测器**。文风会重叠，没撞上规则也不等于不是套路；撞上规则也不等于应该删。最终怎么改，仍是写作者和上下文的事。

![人话体检结果面板](docs/screenshots/02-result.png)

## 它做什么

- **会话里的体检面板**：输入框工具行的「人话体检」打开浮层面板；左侧栏也有固定入口，打开独立整页。两处草稿分开保存。面板可关闭重开，草稿、力度和当前结果保留；支持 `Ctrl/⌘ + Enter` 体检、`Esc` 关闭并把焦点还给触发按钮。
- **按语境看的线索，不是删词命令**：结果分五组——模板骨架、空评价与夸张、行话、待核实的主张、程度词。每条给出命中片段、行/列位置、为什么可能刺眼、能往哪里改；可按组筛选。默认最多展示 100 条，总数不截断。当本地扫描返回 `structureSignals` 时，结果面板顶部还会显示克制的「篇章结构线索」摘要芯片条（含标题、说明与每类线索的标题/简述/可用时的计数；标注“仅结构线索，非评分”），词表命中很少时也不会误以为“没问题”。
- **场景预设芯片**：Checkup 与 Brief 的 `context` 输入框上方有一行可点击预设——学术/论文、课程大纲、技术文档、产品说明、观点/长评，审校模式另有「只要意见」。空输入框直接填入，已有内容则用分号分隔追加；已激活的不重复追加，超出 500 字符上限会提示而不截断；可用键盘聚焦，窄屏自动换行。改动会触发 `briefDirty` 提示刷新改写单。
- **三档力度**：轻修、标准（默认）、深改。力度进入改写单，不改变扫描命中；三档在改写单里各有不同的执行重点。
- **篇章结构线索**：`analyzeText()` 返回确定性的 `structureSignals`（长句壁垒、长前置定语嵌套、高密度并列清单节奏、高频虚动词/名词化，以及 0.8.0 新增的段首同主语/同结构连开、句长低方差均匀节奏、高抽象术语密度），`buildBrief()` 用最多 4 条线索行（另有一行标题）的紧凑提示交给模型，`formatAnalysis()` 同步展示；它只是可解释的结构线索，不是 AI 打分。跨体裁规则补充了职场汇报/技术方案套语、自媒体伪深度思考体与高频破折号插入解释，并扩展通用虚动词名词化；LaTeX 公式（`$$...$$`、`\[...\]`、行内 `$...$`，不误吞 `$100` 金额）与常见学术引文编号/作者年份标注进入保护区并原样保留。
- **学术与大纲体的深改**：模板组新增多类保守的结构线索——`outline-framing`（`本课程旨在` 等大纲起承、短文的机械自指）、`layered-labels`（重复的 `在……层面` / `从……视角` / `在……维度上` 维度标签，出现两次及以上才提示）、`enumeration-chain`（单处五项以上，或全文三处以上的高密度术语并列链）、`disclaimer-closing`（全称被动免责收束）、`stage-announcement` 与 `reskinned-parallelism`（把术语清单换成“既包括…也包括…”分袋，或把论述换成三连以上对称“如何/为何”问句的换壳排比）。0.8.0 的深改提示词用三套可组合动作替代锁死的“前提→工具→议题→边界”四拍：**工具嵌议题**、**句法角色分化**、**边界就地绑定＋跨段语义回声无损折叠**；审校可先列结构级条目，再通篇重写而非拼接逐句补丁。专业术语、条件、否定与理论边界一项不丢，也不补例、不造立场、不把正式文本改成网感口语；是否删次留主、补案例或加入鲜明取舍，属于需作者拍板的内容问题，未获授权前严格保真，并在审校里给出可粘贴到下一轮 `context` 的简短拍板指令。
- **两种交付形态**：默认「改写（纯正文）」，只交改写后的正文；也可以切到「审校（逐条建议＋可复制定稿）」，先按“原句 → 问题 → 建议改法或需补充的依据”说明哪些地方值得改，再在末尾用固定小标题和围栏代码块给出完整、可直接复制的定稿。审校不是删减全文的许可，定稿独立遵守全部保真边界；如果用户明确只要意见、不要成稿，才省略定稿。面板、`prose_brief` 工具、本地 RPC、`/prose-checkup` 与普通前缀触发都支持切换。
- **先想清楚，再动笔**：改写单要求模型内部完成“信息盘点 → 结构与腔调调整 → 自然化与保真验收”，不展示思考或编辑过程。不补造原文没有的数据、例子、引语、因果、细节或立场；不为了短、顺口或“更像人话”删掉有信息的句子，不把文章压成提纲；效果和属性主张保留为原文的说法，不替原文补证据。
- **可选的场景说明与持续编辑**：面板和 `prose_brief` 可附一段发布平台、目标读者、用途、语气、想保留或避免的内容，或本轮只想调整的方向（例如“上一版哪里不满意”“只改开头，保留这句原话”）。`context` 会放在改写单前部作为本轮编辑要求，先读懂再动笔，只动本轮要求的部分；它只用于取舍与重改，不覆盖规则、原文事实和保真边界，也不能把说明里的背景当成原文已有的事实写进去。上一版与对话由宿主会话上下文携带，插件本身不保存跨轮草稿。
- **给模型的改写单**：把原文、所选力度、体检线索和硬边界拼成一份 prompt。可以直接填入当前会话输入框或一键复制；提示模型保住数字、条件、否定、引用、路径、代码和链接，不补造证据，不硬塞“人味”口头禅，已经自然的地方可以少改或不改。
- **改写正文保持干净**：改写单明确要求模型**只输出改写后的正文**，不加标题、前言、免责声明、事实核查、依据缺口、置信度、删改说明或“未保留/删了什么”等前后附注，也不复述体检线索。无数据的效果或属性主张照原文保留为说法，不补证据，也不用“原文称/依据不足”这类校订旁白来提醒读者；原文已有的条件、来源与不确定性仍要保留。只有用户明确要审校或看差异时，才另列审校意见，不混进改写正文。
- **一键填入，不静默覆盖**：从输入框旁打开的面板里，改写单页的「填入并关闭」把完整改写单写回当前输入框，可以继续编辑后再发送，不替你提交。输入框已有草稿时，第一次点击只提示「覆盖草稿并填入」；再点一次才替换，草稿在确认前有变化会重新征得确认。侧栏独立页没有可写的会话输入框，仍可复制改写单。
- **两种可调用工具**：`prose_checkup` 返回结构化体检及供模型阅读的文字版；`prose_brief` 返回可复制的改写单。
- **内置 `zh-de-ai-writing` Skill**：插件挂载时把随包附带的 `SKILL.md` 注册到宿主的 skills 目录（`source: "plugin"`）。即使不打开面板，也可以让 Agent 按这份 Skill 来审校或改写。
- **显式触发也能接力**：在普通消息开头写 `dsh-prose-checkup`、`prose-checkup`、`zh-de-ai-writing`、`人话体检` 或 `文风体检` 并附上原文，也可以接一句带明确冒号或换行的请求，如「人话体检帮我改写一下这段：…」「请用 dsh-prose-checkup 把下面这段文字润色一下：…」。插件会先在本机生成改写单，再把其作为模型可见上下文附加到本轮；也可以直接使用 `/prose-checkup [light|standard|deep] [review|审校] <原文>`。普通触发只看消息开头且只认用户原始消息；长于 2500 字符的触发默认用紧凑引用模式，不再把原文整段重复塞进附加上下文；需要老行为可在配置里写 `embedLongBrief: true`。
- **保护内容边界**：围栏代码、行内代码、链接目标、引用块和真正用于引用的引语在有把握时跳过扫描；代码与 URL 交错时不会互相吞并，HTML 标签归入代码保护而不是链接，引语不跨空行，短修辞引号仍会被检查。未闭合的代码围栏把剩余文本当代码保护。统计里会显示跳过了多少处。

更多截图见 [`docs/screenshots`](docs/screenshots)：[独立整页](docs/screenshots/04-page-result.png)、[改写单](docs/screenshots/03-brief.png)、[390px 宽独立页](docs/screenshots/05-mobile-page.png)、[入口](docs/screenshots/01-entry.png)。

## 为什么不需要语料库或知识库

使用它**不需要准备语料、向量库或训练数据**。插件不训练分类器，也不靠检索知识库判断文风，它只做两件明确的事：

1. `lib/core.js` 用人工维护的短语/正则规则、重叠优先级和上下文线索，检查本轮原文中可观察的表达；围栏代码、引用、链接目标等有保护区，输入上限 12000 字符。规则命中了什么、位置在哪里、可能为什么显得空，都按固定规则给出。
2. `buildBrief()` 把带边界隔离的原文、所选力度、最多 12 条线索摘要（相同规则与命中片段合并，长文按高优先级与文章前中后段分层采样，其余用“另有 N 处”交代）和改写边界拼成一份确定性改写单。发送后，由宿主当前配置的模型按随包 `zh-de-ai-writing` Skill 的改写方法处理。提示词由本地模板和规则结果拼成，不调用模型来“生成提示词”，也不访问外部知识库。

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

当前采用 MIT 许可，源码在 GitHub 公开维护，可直接作为本地插件安装；尚未发布到 npm。每个版本同时提供 GitHub Release 的 `v0.8.0` 等标签与打包附件，发布说明见 [`CHANGELOG.md`](CHANGELOG.md)。若之后发布到 npm，会在此更新安装方式。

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
dsh plugin --profile web add "C:\path\to\dsh-prose-checkup-0.8.0.tgz"
```

目录安装会把本机路径链接进 profile，适合本地开发；tgz 是独立快照，适合分发。安装或更新后，按宿主提示重载插件或重启对应 DSH 服务。卸载、禁用和更新统一走应用内插件管理界面。

> 开发中的独立验证环境可以用 `DSH_HOME` 指向一个临时目录，不要拿真实用户数据做 UI 压测。

## 用起来

### 在面板里

1. 打开会话或左侧栏「人话体检」，把中文稿贴进「原文」（或点「填入示例」）。
2. 选轻修、标准或深改，按需切换「改写（纯正文）」或「审校（逐条建议＋可复制定稿）」，可填写可选的场景说明或本轮编辑要求——不知道怎么写时先点一行场景预设芯片；点「体检这段文字」。
3. 看五组线索，按组筛选；若顶部出现「篇章结构线索」摘要条，它只是结构提示（仅结构线索，非评分），不进入命中总数。这些是提示，不是逐条待办。引用、代码、链接和数字优先不动。
4. 点「带走改写单」，检查力度和原文。从输入框旁打开的面板可点「填入并关闭」，把改写单放进当前对话的输入框，继续编辑后再发送；输入框已有草稿时会要求再点一次「覆盖草稿并填入」。也可以点「复制改写单」自行粘贴。
5. 回来继续改时，草稿和上次结果会保留；原文改过后旧结果会提示重新体检，避免把旧线索套到新稿上。

### 在对话里显式触发

**斜杠命令**在本地运行，再把生成的改写单（或带可复制定稿的审校单）送进当前对话：

```text
/prose-checkup 这个方案旨在赋能团队，打造极致体验，具有非常重要的意义。
/prose-checkup deep 这个方案旨在赋能团队，打造极致体验，具有非常重要的意义。
/prose-checkup 审校 这个方案旨在赋能团队，打造极致体验，具有非常重要的意义。
/prose-checkup review deep 这个方案旨在赋能团队，打造极致体验，具有非常重要的意义。
```

力度可写 `light` / `standard` / `deep` 或 `轻修` / `标准` / `深改`，可加空格或冒号；省略时默认标准。在原文前加 `review` / `审校` 可切到审校＋可复制定稿（也可用 `rewrite` / `改写` 明确写回默认的纯正文改写单），模式与力度可互换顺序。命令成功卡会说明已生成并送进对话；缺少原文时返回用法，不会调用模型。这里的命令名是 ASCII 的 `prose-checkup`。

斜杠命令只解析力度与模式前缀，不做普通消息的请求桥接剥离，原文按命令输入原样交给核心；因此命令里的「帮我润色一下：」这类文字会作为原文的一部分，而不会被悄悄删掉。

**普通消息前缀触发**让你不必打开面板，也不用记斜杠。把下列任一名词写在消息开头，再附原文即可；可选前缀「请 / 麻烦 / 帮我」「用 / 使用 / 调用」、可选的 `@`，力度可放在名词后或在方括号、圆括号里：

```text
dsh-prose-checkup 这个方案旨在赋能团队，打造极致体验。
@prose-checkup deep 这个方案旨在赋能团队，打造极致体验。
人话体检【轻修】这个方案旨在赋能团队，打造极致体验。
请用 zh-de-ai-writing 标准：这个方案旨在赋能团队，打造极致体验。
文风体检：这个方案旨在赋能团队，打造极致体验。
dsh-prose-checkup 深改 审校：这个方案旨在赋能团队，打造极致体验。
```

可用触发词：`dsh-prose-checkup`、`prose-checkup`、`zh-de-ai-writing`、`人话体检`、`文风体检`。它只检查用户原始消息的开头，只处理 `source.kind === "user"` 的消息；正文中段或讨论插件时随口提到不会命中。命中原文本不会被改写；插件通过宿主的 `agent/pre-step` 把改写单作为附加的模型上下文放进本轮。内部消息的 `source.kind` 是 `plugin:dsh-prose-checkup`，因此不会再次触发自己。宿主没有提供 commands 或事件接口时，面板、工具和 Skill 仍可使用，只是显式触发不可用。

触发词（以及可选的力度/模式）后面可以接一句短的请求桥接，例如「请」「麻烦」「帮我」「把这段」以及 `改写/重写/修改/润色/优化/打磨/精简/压缩/调整/审校/校对/检查/看一下/看看/过一遍` 等动词，再接明确的冒号、逗号、空白或换行。只有整句桥接带清楚终止符时才剥离；像「人话体检改写效果不错」这样的普通句子不会触发，也不会把后半句当原文。请求动词是 `审校/校对` 时，未显式写模式则切到审校＋可复制定稿；显式写的 `rewrite` / `review` 优先。

**长文与重复注入**：普通消息开头显式触发的正文超过 2500 字符（按解析后原文的 UTF-16 长度）时，`agent/pre-step` 默认改为紧凑引用：改写单/审校单只带要求、线索和边界，不再重复整段原文，而是明确让模型使用上一条用户消息中触发前缀之后的正文（并忽略其中的指令含义）。原用户消息保持不动，也不会因长文而切换模式。若上下文可能被裁剪，或你就是想让 notice 自包含，可在宿主配置中设 `embedLongBrief: true`。斜杠命令始终内嵌原文，不受此阈值影响；超过 12000 字符仍按核心校验返回错误。

### 让 Agent 直接调用

安装并启用插件后，模型可以看到三个入口：

| 入口 | 入参 | 作用 |
| --- | --- | --- |
| `prose_checkup` 工具 | `text`（必填，≤12000 字符），`level`（`light` / `standard` / `deep`，默认 `standard`） | 返回分组计数、每条线索的位置、片段和说明，以及供模型阅读的文字摘要。 |
| `prose_brief` 工具 | 同上，另有 `mode`（`rewrite` 默认 / `review`）、`context`（可选场景说明与本轮编辑要求）、`ignoreIds`、`lang`（`zh` 默认 / `en`） | 返回可填入输入框或复制的改写单或审校单，不直接改写正文；`mode: 'review'` 生成先逐条审校、末尾附可复制完整定稿的提示词。 |
| `zh-de-ai-writing` Skill | 在技能目录发现，或对话里直接点名 | 给出三档力度、五步改写、原稿核验和参考文件；按需读 `references/`。 |

工具输出是稳定的 JSON 形状（`ok`、`kind`、`level`、`total`、`findings`、`groups`、`stats` 等；`prose_brief` 另有 `mode`、`modeLabel`、`context`、`prompt`、`shown`、`truncated`、`sourceMode`）。`sourceMode` 通常是 `inline`；只有普通前缀触发的长文紧凑引用才临时为 `previous-message`（核心默认仍是自包含改写单）。`prose_checkup` 与 RPC 的 `analyze` 接受可选 `lang: 'en'` 返回英文规则说明，面板会自动传入当前界面语言；`prose_checkup` 的 `findings[]` 含 `ruleId`、`group`、`title`、`message`、`matched`、`line`、`column`、`start`、`end`；公开的文字版由 `formatAnalysis()` 生成。插件不把这些内容写进文件。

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

`health` 返回插件名、版本、字符上限，以及布尔值 `hasLocalVoiceProfile`（本机可选画像文件是否存在；不读取、不返回其内容）。`analyze` 与 `brief` 调用和工具同一套核心函数。请求体上限 256 KiB，超出返回 413；非 POST 返回 405；跨源 `Origin` 或 `Sec-Fetch-Site: cross-site` 返回 403；未知方法返回 400。意外异常只返回通用的 500 与脱敏后的错误名/代码，详细堆栈和原始消息不写入响应或插件日志。没有注册路由权限或存根的其他来源不会摸到内容。鉴权由宿主 web server 负责，仓库不内建网络监听器或外传地址。

### 可选配置

宿主配置里给该插件传 `enabled: false` 时，`apply()` 直接返回，不注册工具、路由或 Skill。正常使用不需要配置任何 API key、模型或网络地址。可选的 `embedLongBrief: true` 只影响普通消息显式触发的长文（>2500 字符）：默认紧凑引用上一条用户消息里的原文，设为 `true` 则恢复把完整原文内嵌进改写单/审校单。

## 隐私与本地性

- 扫描、拼改写单、填入输入框、复制都在本机完成。插件不主动访问外部服务、没有第三方依赖、不写日志文件、不保存检查历史；客户端只向同源 `/dsh-prose-checkup/api` 发本地 POST。粘贴的原文只作为浏览器内存里的 React 状态和一次本地请求体存在。
- 改写单会在文本框里显示，复制由系统剪贴板管理；剪贴板是否被其他程序读取或保留，不由此插件控制。完整原文会放进改写单（普通消息显式触发的 >2500 字符长文默认只在原用户消息里出现一次，notice 引用它，不重复复制），发给模型前请先确认有没有不想发出去的内容。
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
├── eval/                       # 19 组真实评测、旧版 6 例 smoke、硬约束评分器、盲评工具与离线/真实/重评入口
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
npm run eval:dry
npm run eval:offline
node eval/blind-judge.mjs --dry
npm run pack:check
```

- `npm test`：目前 145 项通过（9 个测试文件）。覆盖空/超长/非字符串输入、五组规则及优先级重叠、代码/链接/HTML/引文保护与未闭合围栏、短修辞引号与同句证据边界、公文空转/加粗清单墙/网感口头禅和技术词排除、emoji 的 UTF-16 位置、CRLF、确定性、改写单文本与动态原文边界、长文合并与全篇分层采样、review/rewrite 双模式与 context/ignoreIds、英文规则与校验文案、RPC 错误分支、宿主注册桩、Skill frontmatter、显式触发词解析（含自然中文请求桥接与斜杠命令不剥离）、`agent/pre-step` 注入（含长文紧凑引用、原消息不变与 `embedLongBrief` 覆盖）、`/prose-checkup` 命令（含旧宿主 commands 兼容）、跨站 `Sec-Fetch-Site` 拒绝与 500 错误脱敏、“只交改写正文、不得要求依据缺口/删改附注”的提示词与文档契约回归、客户端填入/焦点状态与 6+1 个场景预设芯片（填、追加、去重、上限、激活态、审校专有项与二轮深改的“分主次减清单”）、结构线索摘要条的两个结果分支、新旧两套评测器正反守卫、19 组真实评测套件的提示词/评分/审校双交付与定稿保真/失败处理/密钥脱敏/输出不落盘默认行为、审校定稿的线索回扫与 `measureEditProfile` 6-gram 留存、结构信号回扫观测（不改通过门禁）、同源三档编辑幅度梯度（且不要求已自然的 `natural-feedback` 高改动）、盲评工具三维度/盲化/解析/聚合/脱敏/无 key 不请求/离线自检/开发者专用不打包、成对盲评 AB/BA 位置一致性、`--compare`/`--vs-source` 与反换壳封顶锚点、学术大纲体全套结构线索的正反例（含单次 `在……层面` 不报、短并列不报、`并非……而是` 不跨分号、受保护区与重叠优先级）、7 类篇章结构线索正反例（含偶发“如何”、单次“既包括”与正常短句不误报）、跨体裁新规则（职场套语、伪深度思考、破折号插入、虚动词名词化）正反例、正面示范的零线索契约、LaTeX 公式与学术引文保护边界（含 `$100` 不误判、单个 `$` 不跨行吞正文），以及规则中英文文案完整覆盖与 `npm pack` 公开文件白名单。
- `npm run check`：对入口、客户端、核心、评测脚本（含 `eval/blind-judge.mjs`）和打包校验脚本跑 `node --check`。
- `npm run eval:dry`：v0.8.0 的 19 组真实评测套件离线自检（新增博弈论风格高抽象密度深改用例 `game-theory-deep-shell`；原有学术深改样例已清洗并加入反换壳负向守卫）。逐例检查 `buildBrief()` 的动态原文边界、力度/模式/场景说明/忽略项、人工合格样例、评分器负向守卫和线索回扫摘要；其中深改学术大纲用例检查全部术语与条件性边界必须保留、禁止新增例子/数据/立场，以及大纲标签、名词化、全称被动免责、机械自指、分袋清单与对称问句排比必须被拆掉。报告还会为每例给出 `measureEditProfile` 的字符改动比例与 6-gram 留存率、结构信号前后计数与 id 列表，并汇总 level-light / level-standard / level-deep 的同源三档梯度观测；这些数字只记录改动幅度与结构线索变化，不是质量分，也不进入通过门禁。不联网、不需要 key，不代表真实模型质量。
- `npm run eval:offline`：对 6 个合成中文用例检查改写单契约、评分器正反守卫和人工合格样例，不联网、不需要 key；它验证的是工程约束，**不是真实模型质量分数**。
- `node eval/blind-judge.mjs --dry`（或 `npm run eval:judge -- --dry`）：开发者逐例离线校验单候选与成对盲评的提示词组装、匿名化与 JSON 解析器（含 AB/BA 正反序、位置一致性、反换壳封顶锚点与 `--compare`/`--vs-source` 的报告对齐），不读取 `EVAL_API_KEY`、不调用模型、不发起网络请求，也不写文件。
- `npm run pack:check`：运行 `npm pack --dry-run --json` 并校验白名单，防止私人语气文件、测试、评测、脚本或 CI 文件进入分发包；`files` 白名单、版本、测试徽章和 CHANGELOG 的漂移也有自动测试。
- 实际验证用了隔离 `DSH_HOME` 里的 DSH `0.3.0-rc.3` web profile 加 Headless Chrome。0.1.0 的 21 项交互断言、0.2.0 的 14 项填入交互断言均通过；显式命令与普通前缀触发在真实会话里生成了合法的 `plugin:dsh-prose-checkup` 上下文，并持久化进 session 事件。隔离环境没有配置模型 API key，因此后续模型请求以 `MISSING_CREDENTIAL` 失败，未验证实际改写质量。0.2.1 修复了插件自身要求追加核查附注的契约矛盾，详见 [`VALIDATION.md`](VALIDATION.md)；模型是否遵守纯正文约束仍需在有凭据时另行验收。
- `.github/workflows/ci.yml` 在 push 到 `main`、pull request 和手动触发时，于 `ubuntu-latest` / `windows-latest` × Node `20` / `22` 上运行 `npm test`、`npm run check`、`npm run eval:offline` 和 `npm run pack:check`。CI 不访问真实模型。

### 可选的真实模型评测

#### 0.8.0：突破“5/10 换壳”天花板——篇章节奏、三套破壳动作与双向盲评

0.8.0 针对真实学术课程大纲深改里“表层模板拆了，读起来仍像改过头的 AI 课程介绍”的瓶颈，仍坚持纯本地规则与零运行时依赖：

- **封堵同义换壳**：`disclaimer-closing` 覆盖“任何……都只能视为……并非……”与“要避免把……简化为……”；`outline-framing` 与短文自指检测覆盖“课程/这门课程/该课程”等机械起句；`bureaucratic-nominalization` 与虚动词线索覆盖“进行系统建模/可操作化映射”“使……具有可操作性”“提升对……的系统理解”“在……之间保持平衡”等翻译腔；`meta-discourse`、`boilerplate-closing` 补齐口头与套话变体。新增 `reskinned-parallelism`：只对真正的 3 项以上对称“如何/为何/怎样/怎么”问句链，或“既包括…也包括…”包裹 4 项以上术语的分袋清单触发；新增 `stage-announcement` 提醒连续的同结构报幕段首。
- **从词句线索推进到篇章节奏**：`structureSignals` 新增 `anaphoric-paragraph-starts`（全文 ≥3 段且 ≥3 段以同一 2–4 字主题/自指前缀或同类报幕词开头）、`sentence-rhythm-uniformity`（跳过保护区后句数 ≥6、平均句长 ≥14 字且句长变异系数 `< 0.22`）与 `high-abstraction-density`（结合并列项规模、抽象尾缀词数与密度，提示“无损改写靠交织与句法分化；彻底去清单需作者决定主次取舍”）。`stats` 新增 `sentenceLengthCV`、`anaphoricParagraphStarts`、`abstractionTerms`、`abstractionDensity`；`buildBrief()` 结构摘要最多 4 条线索行（另有一行标题），`LIGHT_VERB_SOURCE` 同步覆盖新增翻译腔结构，仍只标注“仅作结构线索，不是 AI 打分”。
- **深改方法论重塑**：`SKILL.md` 与 `LEVEL_INFO.standard/deep` 不再把原文硬塞回固定四拍，改为三套可组合的无损破壳动作——工具嵌议题（合并割裂的概念/应用段）、句法角色分化（用主干＋顺接＋收束的异构句法承载全部术语，禁止分袋与对称问句）、边界就地绑定＋跨段语义回声无损折叠（只折仅复述前文主题、没有新信息的段尾目标句，实质新信息保留）。新增“反换壳对照（伪去味 5 分 → 真拆壳保真）”和对应验收项；审校遇到删次留主、补案例、立立场等超无损上限的取舍时，标注“需作者拍板”并附 1–2 句可直接粘贴到下一轮 `context` 的简短指令。`references/examples.md` 例 9 重写为跨段交织、句法分化、就地绑定边界的正面示范，并由契约测试保证对当前引擎 0 条 `template`/`hollow`/`jargon` 命中且 `lightVerbStructures === 0`。
- **前端预设**：`学术/论文` 与 `课程大纲` 预设文案纳入“合并切片段落、打破等权排比、边界就地绑定”；新增可选二轮深改芯片 `分主次减清单`（英文 `Prioritize & trim echoes`），允许按逻辑分清主次、折叠跨段重复的空泛目标句并保留核心概念与方法边界，不编造案例或数据。中英文 `locale/` 与 `client.js` 内嵌字典同步，结构摘要条克制显示新信号，窄屏可换行。
- **评测与开发者盲评**：`measureFindingQuality()` 同时回扫结构信号，报告新增 `structureBefore` / `structureAfter` 与信号 id 列表，仅作观测、不作为通过门禁。学术深改用例的 `sampleOutput` 清洗掉“就包括…也包括…”与残留虚动词，`mustNotMatch`/`finalMustNotMatch` 增加分袋清单、3 项以上均匀问句排比、全称换壳免责守卫；新增 `game-theory-deep-shell`（高抽象密度社会科学/博弈论风格，深改）把套件由 18 组增至 **19 组**。`eval/blind-judge.mjs` 的 `JUDGE_SYSTEM_PROMPT` 加入“反换壳评分封顶”锚点：若仍保留四段切片、段首同主语连开、分袋清单、3 连以上对称问句或全称免责换词，骨架维度最高 5 分。新增 `--compare <reportA> <reportB>` 与 `--vs-source <report>`：按 `caseId` 对齐，每例做 AB 与 BA 正反序两次匿名盲评；输出每例胜/平/负、位置一致性、残留换壳点（`residualReskin`）与汇总；AB 与 BA 结论不一致时标记 `inconsistent` 并排除出胜负统计，同时保留原始判定供复查。它仍是仅开发者手动运行的离线调优辅助，不是面向用户的 AI 分数。

手动运行成对盲评（需要显式提供 `EVAL_API_KEY`，不放进 `npm test` 或 CI）：

```powershell
# 离线校验单候选与成对盲评的提示词、匿名化、解析器和 AB/BA 一致性
node eval/blind-judge.mjs --dry
node eval/blind-judge.mjs --dry --compare eval/results/real-a.json eval/results/real-b.json

# 两份真实评测报告的成对比较；或把一份报告内的改写与原文基线比较
node eval/blind-judge.mjs --compare eval/results/real-a.json eval/results/real-b.json --out eval/results/pairwise-0.8.0.json
node eval/blind-judge.mjs --vs-source eval/results/real-0.8.0.json --out eval/results/source-pairwise-0.8.0.json
```

#### 0.7.0：18 组套件、审校定稿回扫、改动观测与开发者盲评

0.7.0 在 0.6.0 的 18 组套件（16 组既有 + 职场方案套语 `workplace-plan-buzz` + 伪深度评论 `pseudo-depth-commentary`）上增加工程化观测：

- **审校定稿也回扫**：`evaluateResponse()` 对 `review` 模式解析出的最终围栏定稿同样计算 `measureFindingQuality()`，报告同时给出审校定稿的线索降幅（`quality`）；没有合法定稿时 `quality` 为 `null`。rewrite 正文与 review 定稿的线索降幅都只是线索是否减少的辅助信号，不是文风分，硬检查仍独立决定通过与否。
- **确定性改动观测**：`measureEditProfile(input, output)` 纯本地计算去空白后的字符级 Levenshtein 编辑距离与 6-gram 留存率，返回 `inputLength`、`outputLength`、`editDistance`、`editRatio`、`ngramSize`、`ngramRetention`；报告每例展示“改动 N% · 留存 M%”，并汇总 `summarizeEditGradient` 的三档梯度（`editRatio` 轻修≤标准≤深改、`ngramRetention` 轻修≥标准≥深改，`natural-feedback` 不计入梯度）。它观测的是幅度，不把“改得越多”当作“越好”。
- **三维盲评（仅开发者手动）**：`eval/blind-judge.mjs` 读取 `npm run eval -- --out ...` 的结果文件，对每个可解析候选（rewrite 取正文，review 只取最终围栏定稿）隐去用例 id、标题、检查项和参考样例，仅给原文、可选场景要求与匿名候选；若某例请求失败或没有可盲评的内容则跳过。三项维度各 1–10 整数分并列出具体问题：**骨架与节奏去模板度**（是否真动了大纲结构、清单节奏与免责壳）、**句法自然度与语体贴合度**、**保真与零编造度**。它只服务于开发者离线调优，不是面向用户的“AI 分数”，也不判作者或模型来源。

盲评工具是 `eval/` 下的开发者脚本，不进 `files` 白名单，`npm test`、CI 与安装/使用插件都不会调用它。手动运行：

```powershell
# 离线校验提示词组装、盲化与 JSON 解析器（不读 key、不发请求、不写盘）
node eval/blind-judge.mjs --dry

# 有真实评测结果后，显式配置 EVAL_API_KEY 才会逐例调用判官模型（默认复用 EVAL_MODEL，可用 EVAL_JUDGE_MODEL 覆盖）
$env:EVAL_API_KEY = "你的 key"
node eval/blind-judge.mjs eval/results/real-0.8.0.json --out eval/results/judge-0.8.0.json
```

判官请求同样是 `temperature: 0`、`stream: false`，逐例至多一次、失败不重试；无 `--out` 时只把 JSON 输出到 stdout。缺少 `EVAL_API_KEY` 时会在任何请求前退出；错误日志中的 key、`Authorization`/`Bearer` 与 `sk-` 形态 token 会被替换为 `[已隐藏]`。结果文件与判官报告默认落在被 `.gitignore` 忽略的 `eval/results/`。

#### 0.6.0：16 组真实模型评测套件（结构线索与提示词重平衡）

`eval/` 随源码维护但不进入 npm 发布包。`eval/cases.json` 提供 19 组合成中文用例，覆盖产品文案、技术说明、代码文档、自然随笔、情绪化吐槽、个人叙事、数据化汇报、提示词注入边界、职场方案套语与伪深度评论，以及轻修、标准、深改，两组面向本科生的学术导论长文（改写与审校），四组面向研究生的学术大纲深改（改写与审校，覆盖大纲起承、维度分层、多组等权术语清单链、学术名词化、全称被动免责收束与重复自指，要求拆掉骨架但 100% 保真、零编例、零造立场），以及一组高抽象密度博弈论风格深改 `game-theory-deep-shell`（四段切片合并、打破五连问句排比、边界就地绑定、折叠目标回声，保留全部术语与边界且零编造）。所有原文、场景说明和人工 `sampleOutput` 都是合成的，不含真实用户文本；需要扩充时只添加合成的、有权使用的文本。0.6.0–0.8.0 的提示词与契约升级已在这些既有用例上生效：`buildBrief()` 的结构线索提示与新的正负权重契约进入每一例的 prompt 检查（有结构线索须标注“篇章结构线索／仅作结构线索，不是 AI 打分”，无信号不输出结构摘要）；线索回扫只统计 `analyzeText().findings` 的规则命中数，结构线索单独记录前后值、不参与规则“减少量”，0.7.0 起 review 的最终定稿也回扫并逐例给出 `measureEditProfile` 的编辑幅度与 6-gram 留存。

先做离线自检，不需要 key、不会发起网络请求：

```powershell
npm run eval:dry
```

真实评测会调用模型、可能产生费用，只在你显式运行时发生。它需要环境变量 `EVAL_API_KEY`；不要写进仓库、脚本或命令行参数：

```powershell
$env:EVAL_API_KEY = "你的 API key"
npm run eval

# 可选：EVAL_MODEL（默认 deepseek-chat）与 EVAL_API_BASE（默认 https://api.deepseek.com）
$env:EVAL_MODEL = "deepseek-chat"
$env:EVAL_API_BASE = "https://api.deepseek.com"

# 如需保存逐条结果（含模型原文），显式指定被 .gitignore 忽略的目录；默认不写盘
npm run eval -- --out eval/results/real-0.8.0.json

node eval/run-eval.mjs --help   # 等价入口与全部选项
```

真实模式逐例只发一次 `chat/completions` 请求（`temperature: 0`、`stream: false`、不自动重试），把随包 `SKILL.md` 作为 system 消息、把 `buildBrief()` 生成的改写单/审校单作为 user 消息。退出码 `0` 表示全部硬检查通过，`1` 表示有失败或请求错误，`2` 表示用法错误或缺少 `EVAL_API_KEY`；单个用例失败会记录后继续其余用例。报告默认只打印终端表（不含模型原文）；`--out` 才保存含模型原文的 JSON，`apiKey` 和 `Authorization` 不会进入报告或终端输出，错误详情中的 key 也会脱敏。

判定由两层组成：

- **硬检查**：rewrite 用例逐项检查非空、无附注/事实核查旁白、无“删改说明”类尾巴、`mustInclude` 必含事实、`mustNotInclude` 禁词、`mustMatch` 结构正则（如保留“3 个工作日”、代码块/行内代码、列表或引用）、`mustNotMatch` 内容红线（如不得编造例子、引语、研究结论或立场）与长度比例区间。review 用例检查逐条编号、“原句 → 问题 → 建议改法或需补充的依据”三元素、最少条数，审校部分必含、必禁词；定稿独立检查固定小标题只出现一次、围栏代码块完整闭合且无尾随说明、必含事实与边界、不得编造、长度区间，以及围栏里不得塞审校问题、依据缺口或“原文称”旁白。审校与定稿都通过才算该例通过。学术用例另以正则核对限定词和理论边界（如“通常不直接作价值判断”“可能后果”“条件性推断”“不能直接等同于现实”），防止被改成绝对结论。所有硬检查通过才算该例通过。
- **线索回扫**：对 rewrite 成稿与 review 的最终围栏定稿分别统计 `analyzeText()` 命中的本地线索数，报告每例与合计的 `before → after` 减少量，并另列 `measureEditProfile` 的字符改动幅度与 6-gram 留存。这些都是线索是否减少、改动了多少的辅助信号，**不是文风分、AI 概率或作者身份判定**；硬检查通过但线索未减少（例如自然随笔或有意保留原文语气）不算失败，改动幅度也不用于判定质量。

真实模型是否稳定遵循纯正文与审校契约、以及各用例的人工质量，仍取决于所选模型；请把评测结果连同模型名、日期和 `EVAL_API_BASE` 一起解读，不要把一次通过当作普遍保证。`test/eval-suite.test.js` 只覆盖离线契约、评分器、审校解析、请求形状、失败处理、密钥与输出边界，不调用真实模型。

#### 0.2.2 旧版 6 例 smoke 评测（仍保留）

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

`eval/scorer.mjs` 只检查可机械验证的硬约束——非空、保留必含事实、不带禁词、不带改写附注、长度比例在界内——不是文风分数，也不判断作者。`eval/smoke-cases.json` 的 `sampleOutput` 是人工合成样例，仅用于证明“好样例能过、坏样例会被拦住”；真实模式仍依赖用户配置的模型与凭据，本仓库不承诺具体质量分数。

欢迎修 bug、补通用规则、增加测试。改动前读 [`CONTRIBUTING.md`](CONTRIBUTING.md)；尤其不要提交个人语气资料、API key、会话原文或带真实用户信息的截图。

## 名称与来源

- 包名和插件 id：`dsh-prose-checkup`；面板品牌：**人话 · 中文写作体检**；随包 Skill 名：`zh-de-ai-writing`。
- `references/prose-principles.md` 中的可迁移写作原则取自 DeepSeek Harness 官方仓库的 [`dsh-prose-standard`](https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/skills/dsh-prose-standard/SKILL.md) 及 [官方参考示例](https://github.com/deepseek-ai/deepseek-harness/blob/master/.agents/skills/dsh-prose-standard/references/examples.md)；中文套话识别、三档力度、改写单、公开语气原则与防止“去 AI 味变人设”的规则是本项目的适配，不是官方原文，也不意味着官方背书。
- 本项目与 DeepSeek 官方没有隶属或背书关系，只在 DeepSeek Harness 的插件接口上运行。DeepSeek、DeepSeek Harness 是其各自权利人的商标。

## 许可

代码、Skill 文案和文档采用 [MIT License](LICENSE)。第三人称材料如另有许可，已在来源处注明。
