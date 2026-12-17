# 验证记录与边界

验证日期：2026-12-17。环境：Windows、Node.js `v26.7.0`、npm `12.0.2`、DeepSeek Harness `0.3.0-rc.3`。

## 自动测试

在仓库根目录运行：

```powershell
npm test
npm run check
npm pack --dry-run --json
```

- `npm test`：**26 / 26 通过**（约 0.25 秒，无第三方测试依赖）。覆盖空/超长/非字符串输入；五组规则、重叠优先级、条数上限与真实总数；代码/链接/引文保护和未闭合围栏；emoji 后的 UTF-16 行/列；数字主张、CRLF、确定性；改写单与文本输出；RPC 正常路径和 405/403/400/413 分支；真实本机 HTTP 端口；Host 工具与内置 Skill 注册；bundle 清单与中英字典键集合。
- `npm run check`：`index.js`、`client.js`、`lib/core.js` 三个入口 `node --check` 全部通过。
- `npm pack --dry-run --json`：23 个文件；公开包里只有 `references/voice-profile.md`、`references/prose-principles.md`、`references/examples.md` 三份参考，**没有** `voice-profile.local.md`、私人校准备份、测试临时目录、截图脚本或环境凭据。

## 真实 DSH 安装与界面验收

### 安装

- **本机桌面端：**通过宿主 `plugin_manager` 的本地 bundle 安装把 `dsh-prose-checkup` 写入当前 `desktop` profile；结果 `applied`，profile 的依赖和 bundle 列表里都出现了该插件。CLI 的 `dsh plugin --profile desktop ...` 是宿主明确拒绝的互斥路径，因此没有用它改桌面 profile。
- **隔离运行：**另复制 `web` profile 到项目外的临时 `DSH_HOME`，以同一本地目录安装后，用 `dsh --profile web --port 56123 --no-open` 启动。没有在真实桌面的对话数据上做测试，也没有用未签发的登录话题绕过认证；浏览器验收走测试 home 自己生成的访问链接。
- **全新 home 的 CLI 安装：**在空临时 `DSH_HOME` 运行 `dsh plugin --profile web add "<本地目录>"`，profile 自动初始化，`package.json` 的依赖和 `dsh.profile.bundles` 都出现该插件；启动 `--port 56124` 后，同一份 21 项浏览器验收再次全部通过。pnpm 对 `link:` 的 Cordis peer dependency 只给出警告，实际加载正常。
- 真实宿主回包 `/api/skills/list` 包含 `zh-de-ai-writing`、其描述和 `modelInvocable: true`；`/api/pluginInventory/list` 可看到已加载的插件资源。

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

均以合成的「AI 工具介绍」文章为输入，窗口 1440×960（窄屏图 390×900）；逐张检查过文字、布局和滚动区，没有用户对话内容。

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

- **没有**在验收环境让模型实际调用这两个工具或按改写单执行；因此不声称某个模型的改写质量分数。插件不内置模型，真实体验取决于所选模型与会话。
- **没有**在 macOS/Linux/移动设备或非 Chrome 浏览器做运行时验收；移动端只有 390px 的 Chromium 布局测试。
- **没有**用真实桌面的登录态做整套 UI 点击验收；桌面端只核对了安装记录，完整界面流程在隔离的 DSH web profile 上验证。宿主为预发布版本，后续版本插件 API 可能变。
- **没有**做多用户、并发压测、超大外挂字体/高对比度屏幕阅读器验收。规则输入有 12000 字符上限，仍未声称覆盖无限输入的性能。
- 规则不可能穷尽所有 AI 套话，也不识别作者身份；合法使用感叹号、排比、营销语气的文本可能被提示。反馈误报时优先给可复现的小段合成文字。
