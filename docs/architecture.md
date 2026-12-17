# 架构

`dsh-prose-checkup` 是一个没有运行时 npm 依赖的 Cordis 插件。它只有三层：宿主机入口、纯函数核心、浏览器客户端。三者共享同一份判断规则，数据只沿本地进程/回环 web server 流动。

## 目录与职责

| 文件 | 职责 |
| --- | --- |
| `lib/core.js` | 导出 `PLUGIN_NAME`、`VERSION`、`LEVEL_INFO`、`GROUPS`、`analyzeText()`、`buildBrief()`、`formatAnalysis()`。纯函数；解析正则、扫描、保护区间、定位、汇总、拼 prompt、渲染文字版都在这里。 |
| `index.js` | Cordis 插件入口，`name = "dsh-prose-checkup"`、`inject = ["tools"]`。注册两个工具；有 `webServer` 时注册同源 RPC；有 `skills` 时注册内置 Skill。 |
| `client.js` | 由 DSH 的 web 客户端加载的浏览器模块。一个入口文件包含小图标、浮层、独立整页、表单与结果视图、剪贴板/焦点/键盘处理，以及 `dsh-pc-*` 命名空间的手工 CSS。 |
| `SKILL.md` + `references/` | 模型侧改写判断与示例。`SKILL.md` 是主指令，参考文件按需加载。 |
| `locale/zh.json`、`locale/en.json` | 菜单、面板、错误提示和元数据。客户端以键名查表；带 `{n}` 等占位符的文案在渲染时替换。 |
| `cordis.patch.yml` | DSH bundle 的挂载补丁，把 `dsh-prose-checkup` 应用到宿主组合。 |
| `test/` | `node:test` 测试。核心用合成中文样例；host 用假 `webServer`/skills 注册器；另起真正本机 HTTP 服务器校验路由；清单测试校验 exports 与语言包。 |

## 数据流

```text
浏览器（client.js）
  ├─ 本地草稿/力度/filter/brief 视图在 React state 内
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
```

- `prose_checkup` 的 `execute()` 调 `analyzeText()`；`prose_brief` 调 `buildBrief()`。工具结果的文字渲染分别用 `formatAnalysis()` 或组装好的改写单说明。
- 客户端把 `level` 一并发送。`analyzeText()` 用它填 `level/levelLabel` 和默认提示；扫描命中与否独立于力度，不因“深改”多扣分。
- 改写由模型完成，不在这条数据流内。`buildBrief()` 只把原文、力度和线索装成纯文本 prompt，不在宿主侧调用任何模型 API。

## 扫描与定位

- **五组**：`template`（模板骨架）、`hollow`（空评价与夸张）、`jargon`（行话）、`evidence`（待核实的主张）、`degree`（程度词）。规则带 `priority`，同一位置有重叠时优先保留更具体/更高优先级的线索。
- **保护先于命中**：先找围栏代码、行内代码、链接/URL、引用块与引号引用所占的 UTF-16 区间；落在保护区里的候选不输出。未闭合的围栏把余下文本当代码，避免半段代码被误报。保护数量在 `stats.protected` 报告。
- **位置**：`line`/`column` 从 1 开始，`start`/`end` 是 JavaScript 字符串的 UTF-16 偏移。emoji 带来的代理对不会把后续列号算歪；CRLF 按规范行切分。首尾空白被统一处理，空文本/纯空白返回 `EMPTY_TEXT`，超过 12000 字符返回 `TEXT_TOO_LONG`。
- **取舍保守**：效果/属性主张只标记缺依据的可能，不自动断言为假；数字、比较、保护文本内部的线索不当作“无依据”。正则每条分析重新构造，避免共享 `g` 正则的 `lastIndex` 污染。
- **有上限但计数真实**：最多返回 100 条 `findings`，`shown` 是显示数，`total` 是去冲突后的真实总数，`truncated` 标明截断。`byGroup` 是每组真实计数，可用于筛选；超过上限的组里可能没有对应明细，界面明确说明。
- **确定性**：相同文本、力度得到相同结果；不读时钟、随机数、文件或环境。

改写单里的“体检线索”最多摘 12 条并提示另有几条，这不是截断原文；原文完整放进 prompt，且写明只输出改写正文、删了无依据卖点才用短句说明、保留数字/条件/反证/引用/代码/链接、不补造数据。

## Host 入口与失败边界

`apply(ctx, config)` 的大致顺序：

1. `config.enabled === false` 时立即返回，不产生注册。
2. 向 `tools` 注册两个工具；如果有 `ctx.effect`，用它可以回收注册。
3. 可选地 `ctx.inject(['webServer'], ...)` 注册 RPC；没有 web 的 headless profile 不需要等 webServer，工具仍能用。
4. 可选地 `ctx.inject(['skills'], ...)` 注册 `zh-de-ai-writing`。失败只记一条 warning，不阻断工具和面板；注册返回宿主给的作用域 disposer，卸载时注销。
5. 较老宿主没有 `ctx.inject` 时用 `ctx.effect`/直接注册兼容；核心功能不依赖较新的可选服务。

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
