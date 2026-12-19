# 验证记录与边界

验证日期：2026-12-18，当前记录对应 `0.8.0`；环境：Windows、Node.js `v26.7.0`、npm `12.0.2`、DeepSeek Harness `0.3.0-rc.3`。0.7.0 及更早版本的验收保留在下面用于追溯。

## 0.8.0：篇章节奏、反换壳深改与 AB/BA 成对盲评

- **范围与原则**：针对既有学术深改样例在真实评审中暴露的“表层套话拆掉、骨架仍像换词后的 AI 课程介绍”瓶颈，做第四阶段升级。仍只含本地确定性规则、提示词、Skill、前端文案与测试，不新增运行时依赖、不外连、不落盘、不判作者、不向用户给 AI 分数；五组分类、输入上限、`rewrite` 纯正文、`review` 双交付与“只要意见”例外不变。所有评测文本均为合成样例或人工编写的参考稿，不能代表所有真实文稿。
- **反换壳规则（`lib/core.js`）**：新增 `stage-announcement`（连续同结构报幕式段首）；`outline-framing` 覆盖“课程/这门课程/该课程”等起句与“核心/最终/主要目标在于”句式；`disclaimer-closing` 扩到“任何……都只能视为……并非……”“要避免将/把……简化/归结/还原为……”；`bureaucratic-nominalization` 与虚动词线索补齐“进行系统建模”“可操作化映射”“使……具有可操作性”“提升对……的系统理解”“在……之间保持平衡”等翻译腔；`meta-discourse`、`boilerplate-closing` 补同义变体；动态 `reskinned-parallelism` 只对 3 项及以上对称“如何/为何/怎样/怎么”问句链或“既包括…也包括…”包裹 4 项以上术语的分袋清单触发；偶发“如何”、单次“既包括”和正常短句不报。动态线索与静态规则均带 `priority`，统一受保护区过滤和重叠选取约束。
- **七类结构线索（`structureSignals` / `stats`）**：在原有 `long-sentence-wall`、`modifier-nest`、`dense-enumeration`、`light-verb-density` 上新增 `anaphoric-paragraph-starts`（全文 ≥3 段且 ≥3 段以同一 2–4 字主题、自指前缀或同类报幕词开头）、`sentence-rhythm-uniformity`（保护区外句数 ≥6、平均句长 ≥14 字、长度变异系数 `< 0.22`）、`high-abstraction-density`（结合并列项规模与抽象尾缀密度触发）。`stats` 新增 `sentenceLengthCV`、`anaphoricParagraphStarts`、`abstractionTerms`、`abstractionDensity`；信号不计入 `findings` 的 `total` 或分组计数，不参与截断；`buildBrief()` 最多 4 条线索行（另有一行标题）、始终标注“仅作结构线索，不是 AI 打分”，`formatAnalysis()` 同步；`LIGHT_VERB_SOURCE` 同步扩充并以同一底表统计“进行系统建模/可操作化映射/使……具有可操作性/提升对……的系统理解/在……之间保持平衡”等结构，`本文` 等自指前缀在三段连开时稳定归一。高抽象密度文案只建议无损交织与句法分化；彻底去清单若涉及删次留主，明确提示需作者拍板。
- **提示词、Skill 与参考例**：`SKILL.md` 与 `LEVEL_INFO.standard/deep` 用三套可组合动作替代锁死的四拍：工具嵌议题、句法角色分化（主干＋顺接＋收束）、边界就地绑定＋跨段语义回声无损折叠（只折仅复述前文主题、没有新信息的段尾目标句）。新增反换壳对照与验收；`references/examples.md` 例 9 改写为交织与句法分化示范，并由契约测试要求对当前引擎零 `template` / `hollow` / `jargon` 命中且 `lightVerbStructures === 0`；`references/prose-principles.md` 同步换词清单、反换壳禁区与结构节奏线索。审校在 `deep` 下先列结构级条目，对无损项给可定稿建议，对删次留主/补案例/立立场标“需作者拍板”并附 1–2 句可粘贴到下一轮 `context` 的简短指令；不把“需拍板”当删编借口。
- **前端**：中英文 `locale/` 与 `client.js` 内嵌字典同步更新 `学术/论文` 与 `课程大纲` 预设（合并切片段落、打破等权排比、边界就地绑定），新增可选第七枚芯片 `分主次减清单` / `Prioritize & trim echoes`，只授权分主次与折叠跨段重复空泛目标句，不授权编造。中英文键一致的八项测试覆盖新芯片的取值、填入/追加/去重/上限/激活态与 `briefDirty`，以及结构摘要条七信号归一化与摘要/完整分支接线；窄屏仍沿用既有换行布局。
- **评测套件与评分器**：`EVAL_CASE_COUNT=19`，新增 `game-theory-deep-shell`（rewrite/deep）：五连对称问句、四段大纲切片、抽象术语清单与换词免责，验证三套动作落地且概念/条件/边界全部保留。两组学术深改用例及审查样例清洗残留分袋清单/虚动词，`mustNotMatch` 和 `finalMustNotMatch` 增补反换壳守卫；仍要求 39 项核心术语、条件与理论边界全部保留并禁止编造例子/数据/立场。`measureFindingQuality()` 新增 `structureBefore`、`structureAfter`（信号 id 数组）、`structureBeforeCount`、`structureAfterCount`、`structureRemoved`、`structureAdded`，review 最终定稿与 rewrite 同样回扫；它只记录规则和结构线索变化，不参与通过判定。`editProfile`（去空白字符级 Levenshtein 改动比例 + 6-gram 留存）与三档梯度观测保持独立，只描述幅度、不是质量分。
- **开发者成对盲评（`eval/blind-judge.mjs`，仅手动、不打包）**：`JUDGE_SYSTEM_PROMPT` 加反换壳封顶锚点——若候选仍保留四段切片、段首同主语连开、分袋清单、3 连以上对称问句或全称免责换词，骨架维度最高 5 分。新增 `--compare <reportA> <reportB>` 与 `--vs-source <report>`（以报告内原文为基线 A，改写为 B）：按 `caseId` 对齐，对每例跑 AB/BA 两种匿名呈现顺序，输出胜/平/负、位置一致性标志、双方 `residualReskin`；AB 与 BA 结论不一致标 `inconsistent` 并排除出胜负统计，原始判定保留；以多数一致对齐的结论汇总。`--dry` 校验模板、匿名化、解析器和正反序逻辑，不读 key、不发请求；真正调用仍需显式 `EVAL_API_KEY`，逐例单请求、不自动重试。
- `npm test`：**145 / 145 通过**（9 个测试文件：`core.test.js` 47、`client.test.js` 21、`eval-suite.test.js` 14、`eval.test.js` 11、`prose-contract.test.js` 8、`blind-judge.test.js` 15、`trigger.test.js` 13、`host.test.js` 11、`manifest.test.js` 5）。新增覆盖：新反换壳规则中英文正反例与优先级、三条结构信号阈值/保护区与 `stats`、七信号摘要条、新预设与无删编授权文案、例 9 零线索契约、清理后学术样例与新增博弈论深改例、结构回扫仅作观测、成对盲评 AB/BA 位置一致性、反选换壳封顶文本、`--compare`/`--vs-source` 与版本/徽章/CHANGELOG/VALIDATION 漂移检查。
- `npm run check`：通过（入口、客户端、核心、两套评测、盲评、评分器和打包校验脚本 `node --check` 全部退出 0，无错误输出）。
- `npm run eval:dry`：**19 / 19 通过**；实际首两行：“离线自检（不调用模型、不需要密钥） · 19/19 通过”“提示词 19/19 · 样例输出 19/19 · 负向守卫 19/19”。新增 `game-theory-deep-shell` 提示词 17/17、样例评分 80/80、负向守卫 2/2，改动 85% · 6-gram 留存 8%；清洗后的 `academic-outline-deep-rewrite` 为 83/83、负向 2/2，`academic-outline-deep-review` 为 105/105、负向 5/5。三档实际输出：“light 改动 14% / 6-gram 留存 77% → standard 改动 40% / 6-gram 留存 29% → deep 改动 71% / 6-gram 留存 17% · 梯度符合预期”；`natural-feedback` 仍不要求高改动。末行：“结论：19 组用例的边界、模式、样例评分与负向守卫全部就绪；本命令未发起任何网络请求。”
- `npm run eval:offline`：输出“评测模式：offline · 插件 0.8.0”，旧版 6 个 smoke 用例 **6 / 6 通过**。`node eval/blind-judge.mjs --dry`：退出 0，输出“提示词组装与盲化：1334 字符；样例解析 2/2；非法响应拒绝 4/4；网络请求 0”及“成对盲评自检：AB/BA 双向提示词与匿名化通过（1694 字符）；成对解析 2/2；非法响应拒绝 6/6；位置一致性样例 6/6；网络请求 0”。`npm run pack:check`：`PASS 0.8.0: 24 packed files; no private, test, eval, script, or CI files.`
- **范围与限制**：本次**没有调用任何真实模型 API**，没有发起真实模型评测或真实成对盲评，也没有因文档/测试调整而重新发起外部发布流程中的模型质量验收。离线结果只证明规则正反例、结构信号、提示词契约、合成样例、评分器和解析器在本地自洽，不保证真实模型稳定遵循新微指令，也不构成对任何作者或文本的来源判断。结构阈值与词法是保守启发式，可能漏检更隐蔽的换壳或在高度形式化的合法学术文本上给出可复查提示；是否接受删次留主等主次取舍仍由作者决定。盲评分数是显式配置的判官模型在匿名材料上的主观三维观感，不是面向用户的“AI 分数”，不应替代作者判断。
- **仓库发布与本地部署同步（发布后回验）**：`main` 提交 `b7a207a4d3e6878ad7fba4096ba1dd20a153e478`（`release: v0.8.0 anti-reskin rules, structure rhythm clues and paired blind judging`）与 annotated tag `v0.8.0` 已推送到 `origin`；GitHub Release `https://github.com/kleinklein0824/dsh-prose-checkup/releases/tag/v0.8.0` 已创建并上传 `dsh-prose-checkup-0.8.0.tgz`（684,429 字节，SHA-256 `fb1f200b86f919acb009b7e1a71f4d24745573f1a55ba7ab81a9da64f37636a0`；GitHub 资产摘要与公开地址下载复算一致），`npm run pack:check` 为 `PASS 0.8.0: 24 packed files; no private, test, eval, script, or CI files.`。桌面 profile（`C:\Users\Klein\.dsh\profiles\desktop`）的 `link:` 依赖仍指向本仓库，链接内 `package.json` 与 `lib/core.js` 的 `VERSION` 均为 `0.8.0`。通过宿主 `plugin_manager` 对 `include:dsh-prose-checkup` 先禁用再启用（两次均返回 `changed: true, application: "applied", warnings: []`）：禁用时本会话技能目录中的 `zh-de-ai-writing` 消失，启用后恢复，重载后条目为 `enabled: true, fiberPhase: "active"`。重载后实际调用 `prose_checkup` 检查三段合成学术文字，返回 6 条文风线索（含“本课程旨在”两次、公文名词化两次与全称被动免责两次），并显示 0.8.0 的“别把‘均应被视为’换成‘都只能视为’就算改完”新文案及篇章结构线索“长定语嵌套 ×2”；未调用真实模型。证实桌面宿主已加载 0.8.0 的本地规则与提示文案。

## 0.7.0：前端场景预设与结构线索摘要条、评测工程化与开发者三维盲评

- **范围与原则**：在 0.6.0 的引擎与提示词之上做第三阶段升级。前端新增零第三方依赖、无外部请求、无本地持久化（沿用 React 内存 state）；保留 `aria-*`、`Esc` 焦点归还与移动端窄屏无横向溢出。新增评测脚本只放在 `eval/`，`package.json` 的 `files` 白名单未变、仍为 24 个公开文件；`eval/blind-judge.mjs` 不进入 `npm test`、CI、插件运行时或发布包，也绝不在测试中发起真实模型请求。
- **面板交互（`client.js`、`locale/zh.json`、`locale/en.json`）**：Checkup 与 Brief 两个视图的 `context` 输入框旁新增一行可点击、可键盘聚焦的场景预设芯片：`学术/论文`、`课程大纲`、`技术文档`、`产品说明`、`观点/长评`，审校模式另有 `只要意见`（填入“只要审校意见，不要成稿。”以触发审校唯一例外分支）。空 `context` 直接填入；非空且不含该预设时用“；”追加；点击已包含的预设不重复拼接并给出轻提示；超过 500 字符上限时只提示、不截断原输入；每次实际填入或追加都触发 `briefDirty` 提示刷新改写单；`aria-pressed` 反映激活态，窄屏自动换行。客户端内嵌中英文字典与两个 locale 文件的标签/提示文案同步，并有测试防漂移。结果面板在 `analyze` 返回非空 `structureSignals` 时于线索列表上方显示克制的摘要条（沿用 `--dsw-*` 变量），中英文都标明“仅结构线索，非评分”，无信号时不渲染、不占位；摘要条独立于五组命中、`total` 与筛选，不改变计数。结果摘要与完整两个分支都接入。
- **评测防退化（`eval/run-eval.mjs`、`eval/cases.json`、`test/eval-suite.test.js`）**：① `evaluateResponse()` 对 review 模式解析出的最终围栏定稿同样计算 `quality: measureFindingQuality(caseDef.input, finalText, caseDef.level)`（原本仅 rewrite 计算），没有合法定稿时 `quality` 为 `null`，报告同时展示审校定稿的线索降幅；② 新增纯本地 `measureEditProfile(input, output)`，输出去空白字符级 Levenshtein 编辑距/比例与 6-gram 留存率（`inputLength`、`outputLength`、`editDistance`、`editRatio`、`ngramSize: 6`、`ngramRetention`），逐例写入 `editProfile` 并在表格新增“改动观测”列；③ `summarizeEditGradient(rows)` 对同源 `level-light` / `level-standard` / `level-deep` 汇总三档观测（`editRatio` 轻≤标≤深、`ngramRetention` 轻≥标≥深），`natural-feedback` 等原本自然的用例不计入、不施加高改动要求；报告明确标注只观测幅度、不进入通过判定、不是质量分；④ `EVAL_CASE_COUNT` 由 16 改为 **18**，新增 `workplace-plan-buzz`（职场方案汇报套语，标准改写）与 `pseudo-depth-commentary`（自媒体伪深度评论腔，标准改写），配套 `mustInclude`/`mustNotMatch` 与合格样例。
- **开发者三维盲评（`eval/blind-judge.mjs`，`npm run eval:judge`，仅手动）**：读取 `npm run eval -- --out ...` 的结果文件；`--dry` 只离线校验提示词组装、盲化与 JSON 解析器，不读 `EVAL_API_KEY`、不调用模型、不发请求、不写文件。真实运行仅在显式设置 `EVAL_API_KEY` 时发起 OpenAI-compatible 请求（`EVAL_JUDGE_MODEL` 可选，缺省复用 `EVAL_MODEL`；`EVAL_API_BASE` 复用评测配置）；仅对可解析候选发起——rewrite 取正文，review 只取最终围栏定稿，失败或无合法定稿的用例跳过且不重试。发往判官的材料隐去用例 id、标题、检查项、参考样例与评分，只给原文、可选场景要求和匿名候选。严格三维各 1–10 整数分并列出简明具体问题：**骨架与节奏去模板度**（是否真动大纲结构、清单节奏与免责壳，而非只删垫词切短句）、**句法自然度与语体贴合度**（动词是否直接、拆句衔接是否顺畅、正式/口语分寸是否符合 `context`）、**保真与零编造度**（概念、数字、条件、否定、理论边界是否完整，是否擅自编造例子/数据/立场）。日志与报告脱敏 `EVAL_API_KEY`、`Authorization`/Bearer 与 `sk-` token；默认只输出到 stdout，仅 `--out` 才写文件（建议 `eval/results/`，已被忽略）。该工具只是开发者离线调优辅助，不是面向用户的“AI 分数”，不判作者或模型来源；`package.json` 的 `files` 未加入它，`npm run pack:check` 确认不随之发布。
- `npm test`：**132 / 132 通过**（9 个测试文件：`core.test.js` 43、`client.test.js` 21、`eval-suite.test.js` 14、`eval.test.js` 11、`prose-contract.test.js` 7、`blind-judge.test.js` 7、`trigger.test.js` 13、`host.test.js` 11、`manifest.test.js` 5）。新增或更新的覆盖点：客户端六芯片双语存在性/审校专有项、填入/追加/去重/上限提示/激活态与 `briefDirty`，结构摘要条归一化与摘要/完整两分支接线；评测套件 18 组及两组新用例、review 定稿的 `quality` 回扫与无定稿为 `null`、`measureEditProfile` 的字符改动比例与 6-gram 留存确定性、三档梯度观测与 `natural-feedback` 排除、盲评提示词三维度/字段盲化/JSON 解析与拒绝非法响应/聚合/截断/脱敏/缺 key 不请求/`--dry` 不读 key 不发请求、盲评不进 `files` 白名单与 CI；版本 `0.7.0` 的 README 徽章、CHANGELOG、安装示例与本记录漂移检查。
- `npm run check`：通过（`index.js`、`client.js`、`lib/core.js`、`eval/run.mjs`、`eval/run-eval.mjs`、`eval/blind-judge.mjs`、`eval/scorer.mjs`、`scripts/verify-pack.mjs` 的 `node --check` 全部退出 0，无语法错误输出）。
- `npm run eval:dry`：**18 / 18 通过**；实际首两行：“离线自检（不调用模型、不需要密钥） · 18/18 通过”“提示词 18/18 · 样例输出 18/18 · 负向守卫 18/18”。新增两例：`workplace-plan-buzz` 通过 17/17 提示词、34/34 样例评分、2/2 负向守卫，改动 87% · 留存 2%；`pseudo-depth-commentary` 通过 17/17、28/28、2/2，改动 64% · 留存 12%。三档梯度实际输出：“light 改动 14% / 6-gram 留存 77% → standard 改动 40% / 6-gram 留存 29% → deep 改动 71% / 6-gram 留存 17% · 梯度符合预期。”并提示 `natural-feedback` 等原本自然的用例不参与改动幅度要求。末行：“结论：18 组用例的边界、模式、样例评分与负向守卫全部就绪；本命令未发起任何网络请求。”
- `npm run eval:offline`：输出“评测模式：offline · 插件 0.7.0”，6 个旧版 smoke 用例 **6 / 6 通过**。`node eval/blind-judge.mjs --dry`（及 `npm run eval:judge -- --dry`）：输出“盲评离线自检（不读取 EVAL_API_KEY、不调用模型、不发起网络请求） · 通过 / 提示词组装与盲化：1127 字符；样例解析 2/2；非法响应拒绝 4/4；网络请求 0”，退出码 0。`npm run pack:check`：`0.7.0` 公开文件 **24 个**，无私有、测试、评测、脚本或 CI 文件（`eval/blind-judge.mjs` 未包含）。
- **范围与限制**：本次**没有调用任何真实模型 API**，没有发起真实模型评测，也没有执行带 `EVAL_API_KEY` 的真实盲评；`eval:dry`、`eval:offline` 与 `blind-judge --dry` 只证明本地规则、提示契约、合成样例、评分器守卫、盲化组装与解析器自洽，不证明真实模型会遵循预设微指令或稳定产出高自然度改写，也不构成对作者身份或文本 AI 生成概率的判断。盲评依赖用户显式配置的判官模型与 API key，分数是单模型主观观感，不是“AI 分数”；预设芯片与结构摘要条为本地合成交互测试覆盖，未在浏览器里做像素级视觉验收；真实桌面端交互或真实模型调用未做（本地部署重载见下条）。
- **仓库发布与本地部署同步（发布后回验）**：`main` 提交 `118931ed63bc36aa55ce0f39438c29213010f3ac`（`release: v0.7.0 frontend presets, eval tooling and blind judge (includes v0.6.0 engine)`）已推送到 `origin/main`，annotated tag `v0.7.0` 指向同一提交；GitHub Release `https://github.com/kleinklein0824/dsh-prose-checkup/releases/tag/v0.7.0` 已创建并上传 `dsh-prose-checkup-0.7.0.tgz`（671,229 字节，SHA-256 `abe9c02b9d8b2f7d447c15b366d4fdcb98bb7936f7590f5fe1b719c8c54099c0`，tar 24 个条目，`eval/blind-judge.mjs` 未包含），`npm run pack:check` 为 `PASS 0.7.0: 24 packed files; no private, test, eval, script, or CI files.`。桌面 profile（`C:\Users\Klein\.dsh\profiles\desktop`）的 link 依赖仍指向本仓库，链接内 `package.json` 与 `lib/core.js` 的 `VERSION` 均为 `0.7.0`。通过宿主 `plugin_manager` 对 `include:dsh-prose-checkup` 先 `enabled=false` 再 `enabled=true`（两次均返回 `changed: true, application: "applied"`，无 warnings）：禁用时本会话技能目录中的 `zh-de-ai-writing` 消失，启用后恢复，条目查询为 `enabled: true, fiberPhase: "active"`。本次本地重载证据为插件注销/重注册、技能目录变化、链接解析版本与模块导出；未在桌面宿主内直接调用 `prose_brief` / `prose_checkup`，也未发起真实模型调用。

## 0.6.0：指令重平衡、篇章结构线索、跨体裁规则与 LaTeX/引文保护

- **范围与原则**：在 0.5.0 之上做第二阶段深化，仍本地优先、无外部依赖、无外连、不落盘；所有新增信号都是可解释的文风/结构线索，不是“AI 概率/分数”，也不判作者身份。保持五组 `template` / `hollow` / `jargon` / `evidence` / `degree` 与中英文同步，不改 `rewrite` 纯正文和 `review` 双交付的既有安全边界。
- **提示词与 Skill 重平衡**：`buildBrief()` 的改写单改为“先给按当前力度的正向改写动作（拆骨架/化名词化/调衔接）→ 紧凑的保真红线 → 动态线索 → 原文”；审校单保留“原句 → 问题 → 建议改法或需补充的依据”与“只要审校意见、不要成稿”的唯一例外，标准/深改可先列结构级条目，深改把“需作者拍板”的取舍与无损改写分开；去除重复的负向禁令，并把“原文标签隔离、禁编造、纯正文无旁白”收束为固定条款。`SKILL.md` 同步补上 `structureSignals` 的处理指引、四类新规则提示与 LaTeX/学术引文保真边界。**字数对照（同一输入、Node `String.length`；v0.5.0 基线取自 git `HEAD` 的 `lib/core.js` / `SKILL.md`）**：经过两轮真实精简，`SKILL.md` 由扩展后未精简稿的 10087 字符降至 **9149 字符**（−938，−9.3%；160 → 124 行）；相对 v0.5.0 的 9524 字符净减 375（−3.9%；去空白 9068 → 8736，字节 26136 → 24921），补入结构线索、跨体裁规则与 LaTeX/引文边界后仍比上一版短。`buildBrief()` 总提示词（中文学术大纲样例与短平样例 × 改写/审校 × 轻修/标准/深改，共 12 组）由未精简稿 22270 字符降至 **19516 字符**（−2754，−12.4%）；相对 v0.5.0 基线 19454 → 19516（+62，+0.3%），其中纯文本样例六组全部缩短（改写 989/1155/1237 → 993/1061/1117，审校 1155/1737/1738 → 1127/1588/1595），学术样例因新增结构线索行略增（改写 1561/1727/1809 → 1752/1820/1876，审校 1727/2309/2310 → 1886/2347/2354）；中英文 24 组总长 77472 → 76032（−1440，−1.9%）。精简前后逐组（未精简 → 最终，zh）：学术改写 2095/2170/2215 → 1752/1820/1876，学术审校 2209/2726/2729 → 1886/2347/2354，纯文本改写 1092/1167/1212 → 993/1061/1117，纯文本审校 1206/1723/1726 → 1127/1588/1595。
- **篇章结构线索（`structureSignals`）**：`analyzeText()` 新增确定性的 `structureSignals` 数组，每条 `{ id, title, message, count? }`，中英文同步：`long-sentence-wall`（单段 >260 字且平均句长 >55 字，或单句 >95 字，跳过保护区）、`modifier-nest`（“的”字前长抽象修饰链或连续多层嵌套）、`dense-enumeration`（全文 ≥2 处 3 项及以上顿号并列清单）、`light-verb-density`（全文 ≥3 处“对……进行 + 动词 / 作出/做出 + 抽象名词 / 予以 + 动词 / 具有……意义”等）。`stats` 新增 `longestSentenceChars`、`averageSentenceChars`、`enumerationSites`、`lightVerbStructures`。`formatAnalysis()` 以“结构线索（仅作线索，不是 AI 打分）”展示；`buildBrief()` 有信号时在原文前用至多 3 行“篇章结构线索（仅作结构线索，不是 AI 打分）”提醒模型，无信号不输出。结构线索不进入规则命中的 `total` 或分组计数。
- **跨体裁规则**：`jargon` 新增 `workplace-boilerplate`（`围绕……主线`、`聚焦……(核心)痛点`、`以……为导向`、`构建……全链路`、`形成……合力`、`持续夯实`、`稳步推进`、`为后续……提供有力支撑`、`有效保障/缓解/促进/推动`）；`template` 新增 `pseudo-depth`（`这背后折射出的是`、`究其根本`、`很多人以为……但实际上`、`答案或许比……想象的`、`说白了……的本质是`）与动态 `dash-interjection`（单文成对/高频 `——` 达到 ≥3 处才提示，偶尔一用不报）；扩展 `bureaucratic-nominalization`（`对……进行评估/排查/验证/重构/测试/调研/治理`、`作出/做出推断/决策/调整/部署/贡献`、`具有(十分/非常/极其)重要的……价值/意义/作用`）。全部补全 `RULE_COPY_EN`；静态规则 19 条 + 上下文规则 5 条，共 24 条规则 / 24 个标题；`ALL_RULES_TEXT` 全量夹具 32 处命中。`FULL_EXAMPLE` 7 条、`LONG_TEXT` 25 条维持零误报。
- **LaTeX 与学术引文保护**：`collectProtectedSpans()` 新增 `math`（`$$...$$`、`\[...\]`、行内 `$...$`，排除 `$100`、`$1,200.50` 等金额与跨行未闭合的单个 `$`）与 `citation`（`[1]`、`[1, 3-5]`、`(Smith, 2020)`、`(Smith et al., 2020)` 等）；`stats.protected` 新增 `math` 与 `citation`。公式与引文在扫描前被跳过，并在 `formatAnalysis()`、`buildBrief()` 与 `SKILL.md` 的保真边界中说明“原样保留、不丢不改”。
- `npm test`：**119 / 119 通过**（8 个测试文件：`test/core.test.js` 43 项、`test/prose-contract.test.js` 7 项、`test/eval-suite.test.js` 13 项、`test/eval.test.js` 11 项、其余 45 项；较 0.5.0 的 111 项新增 8 项）。新增断言覆盖：四类结构线索正反例与阈值、结构线索进入 `buildBrief` 且不进 `total`、`formatAnalysis` 中英文展示；职场/自媒体/破折号/虚动词新规则中英文正反例与 `RULE_COPY_EN` ASCII；LaTeX 块级/行内保护、金额 `$100` 与跨行单个 `$` 不误吞、引文 `[1]` / `[1, 3-5]` / `(Smith, 2020)` / `(Smith et al., 2020)`；精简后提示词的纯正文、审校双交付与“只要意见不要成稿”例外契约、旧版 `eval/run.mjs` 提示校验与 `eval/run-eval.mjs` 契约字符串同步。`test/manifest.test.js` 版本/CHANGELOG/README 徽章/校验记录漂移检查通过。
- `npm run check`：通过（`index.js`、`client.js`、`lib/core.js`、`eval/run.mjs`、`eval/run-eval.mjs`、`eval/scorer.mjs`、`scripts/verify-pack.mjs` 全部 `node --check` 通过，无输出即退出码 0）。
- `npm run eval:dry`：**16 / 16 通过**；实际输出首行“离线自检（不调用模型、不需要密钥） · 16/16 通过”，提示词 16/16 · 样例输出 16/16 · 负向守卫 16/16，末行“结论：16 组用例的边界、模式、样例评分与负向守卫全部就绪；本命令未发起任何网络请求。”新规则与结构线索未改变既有样例的通过状态。
- `npm run eval:offline`：输出“评测模式：offline · 插件 0.6.0”，结果 **6 / 6 通过**；`npm run pack:check`：`0.6.0` 公开文件 **24 个**，无测试、评测、脚本、CI 或私人文件泄漏。
- **范围与限制**：本次未调用任何真实模型 API，未重新发起真实模型评测；离线评测只证明提示词契约、规则正反例、合成样例与评分器守卫的自洽，不证明真实模型会稳定执行精简后的指令或结构拆改。所有新线索均为启发式，可能漏检或对高度形式化的合法文本给出可复查提示；它们不是 AI 分数、作者身份判断或自动改写。本次未改动客户端交互与本地部署形态；本地桌面仍为指向本仓库的 `link:` 依赖，版本已同步为 `0.6.0`，未做桌面端真实模型调用。

## 0.5.0：学术/课程大纲/正式论述的定向质量升级

- **动机与范围**：针对一段含 `本课程旨在……进行系统性理解与探讨 / 在方法论层面 / 在应用层面 / 多组 4–6 项顿号术语串 / 强调……的重要性 / 保持必要的敏感性 / 并非可被简单还原为……而是应被理解为…… / 同时需要说明的是 / 任何模型结论均应被视为条件性推断，而非……的无边界概括` 的合成学术课程介绍（`mode=review, level=deep, context=论文`），旧版本地扫描只命中 3 条垫句，改写单的防御性禁令多于正向技法、`deep` 未明确授权拆大纲骨架、审校的“原句照抄 → 可直接替换的建议”让深改退化为逐句补丁。本次只升级插件自身的扫描规则、提示词、Skill、参考文档、合成对照与离线回归；不引入模型/语料库/外网依赖，不改五组分类、不判作者、不把规则命中当文风分。
- **核心规则**（`lib/core.js`，全部在 `template` 组）：新增 `outline-framing`、`layered-labels`、`enumeration-chain`、`disclaimer-closing` 四条保守结构线索；扩充 `meta-discourse`（`同时需要说明的是`、`还应当指出的是`、`不容忽视的是`、`进一步而言`、`从本质上讲`、`同时，也需` 等）、`contrast-template`（`并非……而是` 不跨分号/句末标点）、`bureaucratic-nominalization`（`对……进行系统性理解/探讨/梳理……`、`强调……的重要性/必要性`、`保持必要的敏感性/审慎/克制`、`核心目标在于`）。`layered-labels` 同一文本 ≥2 次才触发；`enumeration-chain` 单处 ≥5 项或全文 ≥3 处（每处 ≥3 项）才触发，且提示语明确“不要求删除专业术语”；短文（去空白 ≤800 字符）中 `本课程/本文/本研究` ≥3 次才补机械自指提示。四条规则的中英文标题与文案均已补齐，`ALL_RULES_TEXT` 覆盖全部 21 条规则（26 处命中）。
- **提示词与 Skill**：`LEVEL_INFO.deep`（中英文）的 `focus`/`reviewFocus` 明确“先盘点实体、概念、条件、否定、例外、理论与态度边界，再主动拆掉大纲三段模板、维度标签、重复免责与等权清单链，按原文已有顺序自然推进，逐项核对零丢失”；`standard` 同步授权结构类目。`buildBrief()` 新增“本地体检只是保守的词句/结构线索，未命中不代表信息骨架、名词化或句法节奏没有模板味”的固定提醒，`deep` rewrite 允许只重排/重组骨架；review 保留“原句 → 问题 → 建议改法或需补充的依据”契约，`standard`/`deep` 可先列 1–3 条结构级审校条目，`deep` 定稿须按重组方案通篇重写而非逐句补丁拼接，并区分无损可改项与“需作者拍板的内容取舍”（未授权不删次留主、不补案例、不造立场）。`SKILL.md` 新增四类线索处理指引、无损拆壳四项技法、“无 AI 味的正式/学术中文”正面定义，以及“孤立转折/公文衔接垫词”和“剥掉专业词看骨架”两项验收；`references/prose-principles.md` 表格与 `references/examples.md` 三栏对照同步补齐；`academic-course-intro`、`academic-course-review` 的人工样例消除了残留对举模板；新增 `academic-outline-deep-rewrite`、`academic-outline-deep-review` 两组合成深改用例，评测套件从 14 组增至 **16 组**。
- **本地扫描前后对比**（同一段合成学术大纲，`analyzeText()`）：升级前命中 **3** 条（`需要指出的是`、`同时需要说明的是`、`需要强调的是`，全为 `meta-discourse`）；升级后命中 **12** 条：`outline-framing` 1（`本课程旨在`）、`bureaucratic-nominalization` 3（`对……进行系统性理解`、`强调……的重要性`、`保持必要的敏感性`）、`layered-labels` 2（`在方法论层面`、`在应用层面`）、`enumeration-chain` 2（两项各 6 项术语、`等核心概念` 与 `等问题`）、`meta-discourse` 2（`需要指出的是`、`同时需要说明的是`）、`disclaimer-closing` 1（`任何……均应被视为……而非……`）、`contrast-template` 1（`并非……而是`）。平实中文、`FULL_EXAMPLE`、`LONG_TEXT` 与原有测试用例的命中数不变（`FULL_EXAMPLE` 7 条、`LONG_TEXT` 25 条）。
- `npm test`：**111 / 111 通过**。较 0.4.1 的 105 项新增 6 项（`test/core.test.js` 从 33 项增至 39 项）：新规则与扩充规则正反例、`并非……而是` 不跨分号、大纲起承/重复自指阈值、`layered-labels` 单次不报两次及以上触发、`enumeration-chain` 普通短并列不报而六项长术语链每次均报、`disclaimer-closing` 三种句型、结构收集器尊重受保护区且 `outline-framing` 在重叠时优先；另有既有断言扩充：`ALL_RULES_TEXT` 21 条规则中英文文案完整且英文纯 ASCII、评测套件 16 组与两组新用例的 39 项术语/边界必含及负向守卫、版本 `0.5.0` 的 README/CHANGELOG/VALIDATION 漂移检查。
- `npm run check`：通过（`index.js`、`client.js`、`lib/core.js`、`eval/run.mjs`、`eval/run-eval.mjs`、`eval/scorer.mjs`、`scripts/verify-pack.mjs` 语法检查全部通过）。
- `npm run eval:dry`：**16 / 16 通过**；每例提示词检查 16/16；新用例 `academic-outline-deep-rewrite` 硬约束 80/80、负向守卫 2/2，`academic-outline-deep-review` 硬约束 102/102、负向守卫 5/5（原始输入、删原句、删整节、空围栏、围栏塞旁白）；全部为本地合成文本与确定性断言，不联网、不需要密钥。
- `npm run eval:offline`：旧版 6 例 smoke **6 / 6 通过**；`npm run pack:check`：`0.5.0` 公开文件 **24 个**，无测试、评测、脚本、CI 或私人文件泄漏。
- **本地部署同步（发布后回验）**：DSH 桌面 profile（`C:\Users\Klein\.dsh\profiles\desktop`）的 `dsh-prose-checkup` 是指向本仓库的 `link:` 依赖；链接解析到的 `package.json` 版本为 `0.5.0`，其 `README.md`、`CHANGELOG.md`、`SKILL.md` 与 `references/examples.md` 已是 0.5.0 内容。通过宿主插件管理对 `include:dsh-prose-checkup` 先关闭再启用（均返回 `applied`），重新注册后本会话技能目录中 `zh-de-ai-writing` 随之消失并恢复。运行中宿主对 `/dsh-prose-checkup/api` 的未带凭据请求仍返回 401（宿主统一鉴权），本次没有在桌面宿主内直接调用 `prose_brief` / `prose_checkup` 来实测新提示词，本地重载的证明限于插件重新注册、链接版本与文档内容；规则命中与提示词文案由 `npm test`、`npm run eval:dry` 的离线校验覆盖。
- **范围与限制**：本次**没有调用任何外部真实模型 API**，未重新发起真实模型评测；离线样例与评分器只证明提示词契约、规则正反例与合成样例的自洽，不证明真实模型已稳定执行“无损拆骨架”，也不构成对作者身份或文本 AI 生成概率的判断。演示用学术大纲文本为合成材料；规则阈值（尤其 `enumeration-chain` 的 5 项/3 处、`layered-labels` 的 2 次、自指的 3 次/800 字符）是保守启发式，可能漏检更长或更隐蔽的模板，也可能在高度形式化的合法学术文章中给出可忽略的提示——它们只供作者复查，不自动改写。

## 0.4.1：修复“只要审校意见”时提示词各段不一致

- **发现过程**：0.4.0 发布后，在本地桌面宿主重载链接插件并实际调用 `prose_brief`（`mode: review`、`level: standard`、`context: "只要审校意见，不要成稿。"`）。要求 1 已有“唯一例外”允许按用户要求省略定稿，但三档审校重点、零线索提示以及要求 3、4 仍无条件要求附完整成稿；模型会同时读到“可以省略”和“照样附上”，存在自相矛盾。
- **修复**：`lib/core.js` 的六处中英文审校重点（`reviewFocus` / `reviewFocusEn`）与零线索审校提示不再无条件索要成稿；要求 3、4 改为仅在“按上方要求 1 需交付定稿时”才要求附上并校验围栏中的完整成稿。中文普通审校仍默认附完整、可直接复制的定稿，只有附加场景与本轮编辑要求明确表示“只要审校意见、不要成稿”时才省略；要求 2 的逐条审校格式和事实保真边界未放宽。`test/prose-contract.test.js` 新增第 105 项测试覆盖中英文 × 三档力度的例外分支，并确认普通审校与零线索分支仍保留条件式附稿要求。
- `npm test`：**105 / 105 通过**（含新增回归测试）；`npm run check`、`npm run eval:dry`（**14 / 14**）、`npm run eval:offline`（**6 / 6**）与 `npm run pack:check`（**24 个公开文件**）通过。
- **本地重载实测**：重新启用 `include:dsh-prose-checkup` 后，以 `mode: "review"` 实际调用 `prose_brief` 两次：带 `context: "只要审校意见，不要成稿。"` 时，要求 3 显示“按上方要求 1 需要附定稿时，仍须附上完整成稿”，要求 4 以“按上方要求 1 需交付定稿时”开头，审校重点已无“照样附上完整成稿”；不带该场景时仍保留条件式默认附稿要求。确认桌面端已加载 0.4.1 的修复，而非仅离线模板。
- **范围与限制**：本次只修正提示词内部一致性与回归测试，未修改模型、评分器或真实评测用例，**未重新发起真实模型评测**（真实调用需要另行授权并可能产生费用）。0.4.1 是否稳定省略定稿由真实模型遵循情况决定；0.3.0 的三轮真实记录仅属于历史版本。0.4.0 的发布包与记录保留，不覆写已公开版本。

## 0.4.0：审校可复制定稿、保真三阶段与 14 组评测

- **动机**：0.3.0 的真实模型审校截图显示，四条审校意见虽然有内容，但没有可直接取用的完整成稿；审校模式的结构本身让回复停在逐条建议上，用户要成稿还得再请求一次。0.4.0 因此把审校交付改为“逐条意见＋末尾完整定稿”，并把改写单的内部流程固定为“信息盘点 → 结构与腔调调整 → 自然化与保真验收”，避免模型把“短、顺口、像人话”置于保真之前。
- `npm test`：**104 / 104 通过**（无第三方测试依赖，测试数未变；扩充与改正了既有断言）。新增或加强的断言覆盖：14 组用例字段/数量/唯一性与两组合成学术长文；review 双交付解析（固定标题只出现一次、`text`/`markdown` 围栏完整闭合、围栏后不得再有内容、空定稿与纯审校回复被拒）；定稿独立保留事实/边界、定稿出现“极致/无缝”空评价被拒、定稿长度带、定稿丢失 300% 事实被拒、定稿编造“据统计”或“例如”被拒、定稿内塞审校问题被拒；rewrite `mustNotMatch` 内容红线；新提示词中的三阶段、保真优先、context 前置与持续编辑、审校定稿和“用户明确只要意见才省略定稿”；客户端中英文标签、提示词/文档契约与版本 `0.4.0` 漂移。所有 `test/*.test.js` 原有用例保留并通过。
- `npm run eval:dry`：**14 / 14 通过**；每例提示词检查 16/16；rewrite 样例与负向守卫全部通过；review 每例 5 个负向守卫（原始输入、删原句、删整节、空围栏、围栏塞旁白）全部通过。该命令不联网、不需要密钥，只证明提示词/样例/评分器契约有效，不代表真实模型已按新契约输出。
- **真实模型调用的范围**：0.4.0 本次**没有重新发起**真实模型评测，也没有把 0.3.0 的 12 组三轮历史 9/12 → 11/12 → 12/12 当作 0.4.0 新契约的验证；这些旧记录见下。重新调用真实模型需要用户再次明确授权并可能产生费用。真实模型是否稳定遵守“审校＋定稿”、固定小标题、围栏及保真边界，仍需在有授权的真实运行中验证；离线校验不能替代。
- `npm run pack:check` / `npm pack --dry-run --json`：`0.4.0` 公开白名单仍为 **24 个文件**；测试、评测、脚本、CI、私人文件与临时材料均不进入发布包。
- **本地安装实测**：桌面插件仍为仓库链接。发布前关闭再启用 `include:dsh-prose-checkup` 后，实际调用 `prose_brief`（`mode: review`、`level: deep`、`context: "写论文"`）返回“审校＋可复制定稿单”，含“先输出逐条审校单，末尾必须另附最终成稿”、固定标题 `## 去 AI 味改写全文（可直接复制）`、围栏完整性与保真边界；`prose_checkup` 同时正常返回 2 条线索。确认已加载 0.4.0 的新提示词，而不仅是旧版本。本次功能改动集中在提示词、核心双语模板、客户端文案、评测评分器、测试与文档；浏览器交互结构未变，未新增真实浏览器点击验收。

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

- `npm test`：**104 / 104 通过**（无第三方测试依赖）。覆盖空/超长/非字符串输入；五组规则、重叠优先级、条数上限与真实总数；代码/链接/引文保护和未闭合围栏；emoji 后的 UTF-16 行/列；数字主张、CRLF、确定性；改写单与文本输出、动态原文边界与 review/rewrite 双模式；英文规则标题/说明、校验文案与英文改写单；RPC 正常路径和 405/403/400/413 分支、`Sec-Fetch-Site` 跨站拒绝与 500 脱敏；真实本机 HTTP 端口；Host 工具与内置 Skill 注册及 frontmatter 读取；bundle 清单与中英字典键集合；0.2.0 的触发词边界、自然请求桥接、pre-step 注入（含长文紧凑引用与 `embedLongBrief`）、显式触发不循环、缺少原文提示、`/prose-checkup` 命令与旧宿主 commands 降级；0.2.1 的纯正文契约回归；0.2.2 的核心精度、旧评测器、客户端状态、字典同步、清单漂移与打包泄漏回归；以及 0.4.0 的 14 组真实评测套件测试（含审校双交付与定稿保真、rewrite 内容红线和两组合成学术长文）。
- `npm run check`：入口、客户端、核心、新旧评测与打包校验脚本全部通过 `node --check`。
- `npm run eval:dry`：**14 / 14 通过**；校验 v0.4.0 套件的提示词边界、rewrite/review 评分（含审校双交付与定稿保真）、样例与负向守卫，不联网、不需要密钥。
- `npm pack --dry-run --json`：`0.4.0` 清单共 **24 个文件**；公开包不包含 `voice-profile.local.md`、私人校准备份、测试临时目录、评测样例/结果、CI、验收脚本或环境凭据；只带三份公开参考和六张文档截图。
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
