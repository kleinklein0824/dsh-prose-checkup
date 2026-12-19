/**
 * dsh-prose-checkup — Client half.
 *
 * One button beside the composer opens a local "prose checkup" panel. The
 * panel talks only to this plugin's same-origin Host route; it never sends the
 * text anywhere else, never uses innerHTML, and never claims to identify AI
 * authors. The prose is shown in the editor, the deterministic checkup is shown
 * as contextual clues. The final rewrite brief can be put straight into the
 * current composer, copied to the clipboard, or triggered in chat by an
 * explicit plugin command/trigger phrase.
 *
 * The module is a plain browser script loaded by the DSH client module loader.
 * React is obtained through the loader's require, not through a bundler.
 */
window.__ModuleLoader__.load({
  id: 'dsh-prose-checkup',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement

    const NS = 'prose-checkup'
    const PANEL_ID = 'dsh-prose-checkup'
    const RPC = '/dsh-prose-checkup/api'
    const MAX_TEXT = 12000
    const LEVELS = ['light', 'standard', 'deep']
    const MODES = ['rewrite', 'review']

    const SAMPLE_TEXT = [
      '在这个 AI 飞速发展的时代，写作工具早已不只是“帮你写”，而是重新定义表达。接下来，本文将从三个方面展开说明。',
      '',
      '值得注意的是，这款工具操作简单，能够全面提升写作效率，让创作事半功倍。它效果非常出色，真正赋能每一位创作者。',
      '',
      '首先，它能快速完成初稿；其次，它支持多种语气；最后，它帮助团队协作。实测把初稿时间从 25 分钟缩短到 9 分钟——这一点值得保留。',
      '',
      '希望以上内容对您有所帮助！',
    ].join('\n')

    // Kept in the client bundle because the Client half is served as one plain
    // JavaScript file (there is no JSON loader in front of it). The locale/*.json
    // copies are read by the Plugin Manager for the card title and description.
    const NESTED =     {
      "zh": {
        "meta": {
          "title": "人话 · 中文写作体检",
          "description": "在会话输入框旁或左侧栏打开中文写作体检：本地标出模板骨架、空评价、空程度词、行话和缺依据的效果主张，生成给 DeepSeek 的改写单。附 zh-de-ai-writing Skill 与工具，保留事实、边界和语气；不判定 AI 作者，也不承诺绕过检测。"
        },
        "button": {
          "label": "人话体检",
          "title": "打开「人话」中文写作体检",
          "aria": "人话：打开中文写作体检面板"
        },
        "panel": {
          "eyebrow": "中文去 AI 味",
          "brand": "人话",
          "subtitle": "中文写作体检",
          "intro": "粘贴一段文字，看看哪里像套话，再决定怎么改。",
          "boundary": "不判 AI 作者 · 不替原文补证据",
          "privacy": "体检只在本机进行，不联网、不落盘。发进对话后，才会被模型读取。"
        },
        "editor": {
          "label": "原文",
          "placeholder": "把中文稿子贴在这里…（代码、链接和引号内的引用会跳过）",
          "charCount": "{n} / {max}",
          "editTab": "编辑",
          "previewTab": "高亮预览",
          "previewLabel": "原文高亮预览",
          "previewHint": "点击高亮片段可定位到下方线索；点击线索卡可回到编辑并选中原文。",
          "viewLabel": "原文视图",
          "sample": "填入示例",
          "clear": "清空",
          "shortcut": "Ctrl / ⌘ + Enter 体检",
          "required": "先写点或贴点中文，再来体检。",
          "loadDraft": "带入输入框草稿",
          "confirmDraft": "确认替换原文",
          "draftConfirm": "原文区已有内容，再点一次会替换当前原文并重置体检结果。",
          "overLimit": "已超出 {over} 字（当前 {n} / {max} 字）。请删减，或分成两段分别体检。"
        },
        "level": {
          "label": "改写力度",
          "light": "轻修",
          "standard": "标准",
          "deep": "深改",
          "lightHint": "只动最明显的套话；事实、细节和原意不变，长短看内容。",
          "standardHint": "删模板、空评价和机械句；先保事实、限定与语气，不靠删内容求短。",
          "deepHint": "可重组结构与说法，按场景定语气；细节、条件和立场一个都不能丢。"
        },
        "mode": {
          "label": "交付形态",
          "rewrite": "改写（纯正文）",
          "review": "审校＋可复制定稿",
          "rewriteHint": "只交付改写后的正文，不加附注。",
          "reviewHint": "逐条给建议，末尾附完整、可直接复制的成稿；同样保真，不靠删内容求短。"
        },
        "context": {
          "label": "场景说明与编辑要求（可选）",
          "placeholder": "例如：改成家长能看懂的科普；这轮只改开头，别加新数据。",
          "hint": "用于确定语气、取舍与本轮改动；事实与保真规则仍优先。",
          "presetsLabel": "场景预设",
          "presetsAria": "场景预设：填入或追加到场景说明",
          "presets": {
            "academic": {
              "label": "学术/论文",
              "text": "保持克制、精确的学术语气；合并割裂的概念段与应用段，打破等权排比与分袋清单，把条件边界就地绑定到结论；保留全部概念、引文标注与不确定性，不口语化、不编造例子。"
            },
            "syllabus": {
              "label": "课程大纲",
              "text": "允许合并切片段落，去掉“在……层面”式切片，按逻辑分清主次、打破等权排比，把条件边界就地绑定到结论；保留全部概念、方法、顺序关系与适用边界，不口语化，不编造案例或数据。"
            },
            "technical": {
              "label": "技术文档",
              "text": "直接写清动作、条件与结果；保留代码、参数、否定和失败行为，不写营销腔或空泛评价。"
            },
            "product": {
              "label": "产品说明",
              "text": "删掉空评价与夸张卖点；保留具体能力、使用条件和限制边界，不补造数据或承诺。"
            },
            "opinion": {
              "label": "观点/长评",
              "text": "保留作者立场、判断的轻重和行文节奏；不磨平态度，不硬加网感或口头禅，不为像人话删掉有信息的句子。"
            },
            "opinionOnly": {
              "label": "只要意见",
              "text": "只要审校意见，不要成稿。"
            },
            "prioritize": {
              "label": "分主次减清单",
              "text": "允许按逻辑分清主次、折叠跨段重复的空泛目标句，保留核心概念与方法边界，不编造案例或数据。"
            }
          },
          "presetNotes": {
            "fill": "已填入场景说明。",
            "append": "已追加到场景说明。",
            "present": "该预设已在场景说明中，未重复追加。",
            "overflow": "场景说明最多 500 字，请先精简再添加预设。"
          }
        },
        "action": {
          "check": "体检这段文字",
          "recheck": "重新体检",
          "checking": "正在体检…",
          "brief": "带走改写单",
          "briefReview": "带走审校＋定稿单",
          "briefing": "正在生成…",
          "back": "返回体检",
          "copy": "复制改写单",
          "copyReview": "复制审校＋定稿单",
          "copyAgain": "再复制一次",
          "fill": "填入输入框",
          "fillAndClose": "填入并关闭",
          "fillAgain": "再次填入",
          "replaceDraft": "覆盖草稿并填入"
        },
        "result": {
          "heading": "{n} 处可多看一眼",
          "none": "没有撞上规则",
          "note": "文风线索不是判决书。按语境判断，不必逐条改。",
          "cleanNote": "这可能是好文字，也可能只是没撞上词表——规则只做提示。",
          "stale": "原文改过了。重新体检后，结果才对得上。",
          "filterAll": "全部",
          "protected": "已跳过 {code} 段代码、{links} 个链接、{quotes} 处引用",
          "truncated": "只显示前 {shown} 处，共 {total} 处。",
          "emptyGroup": "这一类没有命中。",
          "truncatedGroup": "该类命中位于前 {shown} 条之后，当前未展开。",
          "dismiss": "忽略",
          "restore": "恢复",
          "dismissAria": "忽略这条线索：{matched}",
          "restoreAria": "恢复这条线索：{matched}"
        },
        "group": {
          "template": "模板骨架",
          "hollow": "空评价与夸张",
          "degree": "程度词",
          "jargon": "行话",
          "evidence": "待核实的主张"
        },
        "finding": {
          "line": "第 {line} 行 · 第 {col} 列",
          "markAria": "第 {line} 行，{group}：{matched}。点击定位下方线索卡。"
        },
        "structure": {
          "heading": "篇章结构线索",
          "note": "仅结构线索，非评分",
          "count": "出现 {n} 处",
          "summaryAria": "篇章结构线索摘要：仅结构线索，非评分"
        },
        "brief": {
          "heading": "给 DeepSeek 的改写单",
          "headingReview": "给 DeepSeek 的审校＋定稿单",
          "intro": "它会带上这份体检、力度和原文。发出去之前，你可以先看一眼。",
          "warning": "原样保留：数字、条件、否定、引用、代码和链接；删改后对照原文复核，缺失细节不补造。",
          "warningReview": "逐条建议后附完整可复制全文，定稿同样守全部保真边界；不靠删内容求短，也不补造原文没有的证据。",
          "copied": "已复制。回到会话输入框，粘贴并发给 DeepSeek。",
          "copyFallback": "浏览器没让写剪贴板。已选中全文，请按 Ctrl+C / ⌘C。",
          "copyFail": "复制失败，请手动选中文本复制。",
          "empty": "先回到体检页填一段文字。",
          "preparing": "正在整理改写单…",
          "filled": "已填入当前对话的输入框。可以继续编辑，再发送。",
          "fillConfirm": "输入框里已有草稿。再点一次「覆盖草稿并填入」会替换它。",
          "fillUnavailable": "当前没有可用的对话输入框。请从输入框旁打开「人话体检」，或先复制改写单。",
          "fillUnavailableReview": "当前没有可用的对话输入框。请从输入框旁打开「人话体检」，或先复制审校＋定稿单。",
          "fillFail": "没能写入输入框，请先复制改写单。",
          "fillFailReview": "没能写入输入框，请先复制审校＋定稿单。",
          "contextLabel": "补充场景与编辑要求",
          "contextPlaceholder": "可选：用途、读者、语气、结构，或这轮想改的地方",
          "controlsHint": "调整力度或补充语境后，可在本页刷新。",
          "dirty": "设置已更改，刷新后更新当前单子。",
          "refresh": "刷新改写单",
          "refreshReview": "刷新审校＋定稿单",
          "refreshing": "正在刷新…"
        },
        "common": {
          "error": "出了点问题",
          "offline": "没有连上宿主，请确认插件已启用。",
          "close": "关闭",
          "retry": "重试"
        }
      },
      "en": {
        "meta": {
          "title": "Plain speech · Chinese writing checkup",
          "description": "Open a Chinese writing checkup from the composer or sidebar: local, contextual signals for boilerplate, empty praise, hollow intensifiers, jargon, and unsupported effect claims, plus a rewrite brief for DeepSeek. Bundles the zh-de-ai-writing skill and tool; preserves facts, limits and voice. It does not identify AI authors or bypass detectors."
        },
        "button": {
          "label": "Plain speech",
          "title": "Open Plain speech — Chinese writing checkup",
          "aria": "Plain speech: open the Chinese writing checkup"
        },
        "panel": {
          "eyebrow": "Chinese de-AI writing",
          "brand": "Plain speech",
          "subtitle": "Chinese writing checkup",
          "intro": "Paste a passage, see where it sounds templated, then decide what to change.",
          "boundary": "No authorship verdict · No invented evidence",
          "privacy": "The checkup runs on this machine only: no network, no storage. Text reaches the model only after you send it in chat."
        },
        "editor": {
          "label": "Original text",
          "placeholder": "Paste Chinese prose here… (code, links and quoted text are skipped)",
          "charCount": "{n} / {max}",
          "editTab": "Edit",
          "previewTab": "Highlight preview",
          "previewLabel": "Original text highlight preview",
          "previewHint": "Click a highlight to jump to its clue below; click a clue card to edit and select the original text.",
          "viewLabel": "Original text view",
          "sample": "Use an example",
          "clear": "Clear",
          "shortcut": "Ctrl / ⌘ + Enter to check",
          "required": "Write or paste some Chinese text first.",
          "loadDraft": "Use composer draft",
          "confirmDraft": "Replace original text",
          "draftConfirm": "The editor already has text. Click again to replace it and reset the checkup.",
          "overLimit": "Over the limit by {over} characters ({n} / {max}). Trim it or split it into two passages and check each."
        },
        "level": {
          "label": "Rewrite strength",
          "light": "Light",
          "standard": "Standard",
          "deep": "Deep",
          "lightHint": "Touch only the clearest filler and keep the structure.",
          "standardHint": "Remove templates and empty praise; rewrite mechanical sentences.",
          "deepHint": "Restructure if needed and match the tone to the setting; keep every detail, condition and position."
        },
        "mode": {
          "label": "Delivery",
          "rewrite": "Rewrite (prose only)",
          "review": "Review + copy-ready final",
          "rewriteHint": "Deliver only the rewritten prose, with no notes around it.",
          "reviewHint": "Give itemized notes, then a complete copy-ready final; keep every fact and boundary."
        },
        "context": {
          "label": "Setting & editing request (optional)",
          "placeholder": "e.g. Rewrite for parents new to the topic; this round, change only the opening and add no data.",
          "hint": "Sets tone, trade-offs and this round’s changes; fidelity rules still win.",
          "presetsLabel": "Context presets",
          "presetsAria": "Context presets: fill or append to the setting and editing request",
          "presets": {
            "academic": {
              "label": "Academic paper",
              "text": "Keep a restrained, precise academic tone; merge split concept and application paragraphs, break equal-weight parallelism and bagged lists, and bind each condition and boundary beside its conclusion. Preserve all concepts, citation markers and uncertainty; do not make it colloquial or invent examples."
            },
            "syllabus": {
              "label": "Course syllabus",
              "text": "Allow merging split paragraphs, drop “at the X level” slicing, prioritize by logic, break equal-weight parallelism, and bind each condition and boundary beside its conclusion. Keep every concept, methods, sequence relations and scope boundaries; do not make it colloquial or invent cases or data."
            },
            "technical": {
              "label": "Technical docs",
              "text": "State actions, conditions and results directly; preserve code, parameters, negations and failure behavior. Avoid marketing tone and empty praise."
            },
            "product": {
              "label": "Product description",
              "text": "Remove empty praise and exaggerated selling points; keep concrete capabilities, conditions of use and limits. Do not invent data or promises."
            },
            "opinion": {
              "label": "Opinion / long-form",
              "text": "Preserve the author’s stance, the weight of each judgment and the pacing; do not flatten attitude, force slang or internet catchphrases, or cut informative sentences just to sound human."
            },
            "opinionOnly": {
              "label": "Review notes only",
              "text": "Give review notes only; no final rewrite."
            },
            "prioritize": {
              "label": "Prioritize & trim echoes",
              "text": "Allow prioritizing by logic and folding repeated hollow goal sentences across paragraphs; keep core concepts and method boundaries, and invent no cases or data."
            }
          },
          "presetNotes": {
            "fill": "Added to the setting and editing request.",
            "append": "Appended to the setting and editing request.",
            "present": "This preset is already in the request; nothing was added again.",
            "overflow": "The setting and editing request is limited to 500 characters. Shorten it before adding a preset."
          }
        },
        "action": {
          "check": "Check this text",
          "recheck": "Check again",
          "checking": "Checking…",
          "brief": "Build rewrite brief",
          "briefReview": "Build review + final brief",
          "briefing": "Preparing…",
          "back": "Back to checkup",
          "copy": "Copy rewrite brief",
          "copyReview": "Copy review + final brief",
          "copyAgain": "Copy again",
          "fill": "Put in composer",
          "fillAndClose": "Put in composer & close",
          "fillAgain": "Put in composer again",
          "replaceDraft": "Replace draft & put it in"
        },
        "result": {
          "heading": "{n} expressions to look at",
          "none": "No rule triggered",
          "note": "Style signals are not a verdict. Read them in context; there is no need to change every one.",
          "cleanNote": "This may already be good writing, or it may simply sit outside the lexicon. Rules only point at candidates.",
          "stale": "The original text has changed. Check again so the result matches it.",
          "filterAll": "All",
          "protected": "Skipped {code} code span(s), {links} link(s), {quotes} quote(s)",
          "truncated": "Showing the first {shown} of {total} matches.",
          "emptyGroup": "No matches in this group.",
          "truncatedGroup": "Matches in this group appear after the first {shown} and are not shown here.",
          "dismiss": "Ignore",
          "restore": "Restore",
          "dismissAria": "Ignore this clue: {matched}",
          "restoreAria": "Restore this clue: {matched}"
        },
        "group": {
          "template": "Template frame",
          "hollow": "Empty praise & hype",
          "degree": "Intensifiers",
          "jargon": "Jargon",
          "evidence": "Claims to verify"
        },
        "finding": {
          "line": "Line {line} · Col {col}",
          "markAria": "Line {line}, {group}: {matched}. Click to jump to its clue card below."
        },
        "structure": {
          "heading": "Structural clues",
          "note": "Structural clues only — not a score",
          "count": "{n} occurrence(s)",
          "summaryAria": "Structural clue summary: structural clues only, not a score"
        },
        "brief": {
          "heading": "Rewrite brief for DeepSeek",
          "headingReview": "Review brief for DeepSeek",
          "intro": "It carries the checkup, the strength and the original text. Read it once before sending.",
          "warning": "Keep numbers, conditions, negations, quotations, code and links intact. Check the rewrite against the source; never invent missing details.",
          "warningReview": "The notes are followed by a complete copy-ready final under the same fidelity rules: no cutting for brevity, no invented evidence.",
          "copied": "Copied. Go back to the composer, paste, and send it to DeepSeek.",
          "copyFallback": "The browser blocked the clipboard. The full text is selected: press Ctrl+C / ⌘C.",
          "copyFail": "Copy failed. Select the text and copy it manually.",
          "empty": "Go back to the checkup and enter some text first.",
          "preparing": "Preparing the rewrite brief…",
          "filled": "Added to the current composer. You can keep editing before sending.",
          "fillConfirm": "The composer already has a draft. Click “Replace draft & put it in” once more to replace it.",
          "fillUnavailable": "There is no current composer on this screen. Open “Plain speech” beside the composer, or copy the brief first.",
          "fillUnavailableReview": "There is no current composer on this screen. Open “Plain speech” beside the composer, or copy the review + final brief first.",
          "fillFail": "Could not write to the composer. Copy the rewrite brief instead.",
          "fillFailReview": "Could not write to the composer. Copy the review + final brief instead.",
          "contextLabel": "Setting & editing request",
          "contextPlaceholder": "Optional: purpose, reader, tone, structure or what to change this round",
          "controlsHint": "Adjust strength or add context, then refresh on this page.",
          "dirty": "Settings changed. Refresh to update this brief.",
          "refresh": "Refresh rewrite brief",
          "refreshReview": "Refresh review + final brief",
          "refreshing": "Refreshing…"
        },
        "common": {
          "error": "Something went wrong",
          "offline": "Cannot reach the host. Check that the plugin is enabled.",
          "close": "Close",
          "retry": "Retry"
        }
      }
    }

    function flatten(object, prefix = '', target = {}) {
      for (const [key, value] of Object.entries(object)) {
        const path = prefix ? `${prefix}.${key}` : key
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          flatten(value, path, target)
        } else {
          target[path] = String(value)
        }
      }
      return target
    }

    const DICTS = {
      zh: flatten(NESTED.zh),
      en: flatten(NESTED.en),
    }

    function fill(template, vars) {
      return String(template).replace(/\{(\w+)\}/g, (whole, key) =>
        vars && Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : whole,
      )
    }

    function activeLanguage(props) {
      let active = ''
      try {
        const locale = props && props.locale
        active = String(
          (locale && typeof locale.getLocale === 'function' ? locale.getLocale()?.active : '') || '',
        )
      } catch {
        active = ''
      }
      return active.slice(0, 2).toLowerCase() === 'en' ? 'en' : 'zh'
    }

    /**
     * Prefer the Host-bound translator when it returns a real key, and fall
     * back to the bundled dictionary so an older Host or missing locale bundle
     * never turns the panel into a wall of raw keys.
     */
    function makeT(props) {
      const dict = () => DICTS[activeLanguage(props)] || DICTS.zh
      if (typeof props?.t === 'function') {
        return (key, vars) => {
          let value = ''
          try {
            const fromHost = props.t(key)
            if (typeof fromHost === 'string' && fromHost && fromHost !== key) value = fromHost
          } catch {
            /* fall through to the bundled copy */
          }
          if (!value) value = dict()[key] || key
          return vars ? fill(value, vars) : value
        }
      }
      return (key, vars) => {
        const value = dict()[key] || key
        return vars ? fill(value, vars) : value
      }
    }

    /**
     * Decide what a fill click should do without touching React or the
     * composer. A non-empty, different draft always needs a second click, and
     * the confirmation is bound to the exact draft text that was shown.
     */
    function planFillAction(state) {
      const prompt = state && typeof state.prompt === 'string' ? state.prompt : ''
      const liveDraft = state && typeof state.liveDraft === 'string' ? state.liveDraft : ''
      if (!prompt) return { type: 'fail' }
      if (!state.canFill) return { type: 'unavailable' }
      if (liveDraft === prompt) return { type: 'filled', close: true }
      if (liveDraft.trim() !== '') {
        const alreadyConfirmed = state.fillState === 'confirm' && state.confirmedDraft === liveDraft
        if (!alreadyConfirmed) return { type: 'confirm', confirmDraft: liveDraft }
      }
      return { type: 'apply' }
    }

    /**
     * Decide how the "use composer draft" button should behave. Empty editors
     * take the draft directly; a different non-empty editor needs a second
     * click bound to the exact draft snapshot that was shown.
     */
    function planDraftLoad(state) {
      const text = state && typeof state.text === 'string' ? state.text : ''
      const liveDraft = state && typeof state.liveDraft === 'string' ? state.liveDraft : ''
      if (!liveDraft.trim()) return { type: 'unavailable' }
      if (text === liveDraft) return { type: 'focus' }
      const confirmed = state && typeof state.confirmingDraft === 'string' ? state.confirmingDraft : null
      if (text.trim() !== '' && confirmed !== liveDraft) return { type: 'confirm', draft: liveDraft }
      return { type: 'apply' }
    }

    /** Split source text at finding offsets for the read-only highlight view. */
    function previewSegments(text, findings) {
      const source = typeof text === 'string' ? text : ''
      const ordered = (Array.isArray(findings) ? findings : [])
        .map((finding, index) => ({ finding, index }))
        .filter(({ finding }) =>
          finding &&
          Number.isInteger(finding.start) &&
          Number.isInteger(finding.end) &&
          finding.start >= 0 &&
          finding.end > finding.start &&
          finding.end <= source.length,
        )
        .sort((a, b) =>
          a.finding.start - b.finding.start ||
          a.finding.end - b.finding.end ||
          a.index - b.index,
        )
      const segments = []
      let cursor = 0
      for (const { finding } of ordered) {
        if (finding.start < cursor) continue
        if (finding.start > cursor) {
          segments.push({ kind: 'text', text: source.slice(cursor, finding.start) })
        }
        segments.push({
          kind: 'finding',
          text: source.slice(finding.start, finding.end),
          finding,
        })
        cursor = finding.end
      }
      if (cursor < source.length) segments.push({ kind: 'text', text: source.slice(cursor) })
      return segments
    }

    /** Tab/Shift+Tab target within a focus-trap list; -1 means no focusables. */
    function focusWrapIndex(count, index, backwards) {
      if (!Number.isInteger(count) || count <= 0) return -1
      if (!Number.isInteger(index) || index < 0 || index >= count) return backwards ? count - 1 : 0
      if (backwards) return index === 0 ? count - 1 : index - 1
      return index === count - 1 ? 0 : index + 1
    }

    function getTabbableElements(root) {
      if (!root || typeof root.querySelectorAll !== 'function') return []
      const nodes = root.querySelectorAll(
        'button, input, select, textarea, a[href], [tabindex], [contenteditable="true"]',
      )
      return Array.from(nodes).filter((element) => {
        if (element.disabled) return false
        const tabindex = element.getAttribute('tabindex')
        if (tabindex !== null && Number(tabindex) < 0) return false
        if (element.getAttribute('aria-hidden') === 'true') return false
        if (element.hidden) return false
        if (typeof element.closest === 'function' && element.closest('[hidden]')) return false
        return true
      })
    }

    /** RPC payload for a brief, including ignored clues and the active language. */
    function briefRequestArgs(state) {
      const source = state && typeof state === 'object' ? state : {}
      const sourceIgnored = source.ignoredIds
      const ignored = Array.isArray(sourceIgnored)
        ? sourceIgnored
        : sourceIgnored && typeof sourceIgnored[Symbol.iterator] === 'function'
          ? Array.from(sourceIgnored)
          : []
      return {
        text: typeof source.text === 'string' ? source.text : '',
        level: source.level,
        mode: source.mode,
        context: typeof source.context === 'string' ? source.context.trim() : '',
        ignoreIds: Array.from(ignored).filter((id) => typeof id === 'string'),
        lang: source.lang === 'en' ? 'en' : 'zh',
      }
    }

    const CONTEXT_PRESET_IDS = ['academic', 'syllabus', 'technical', 'product', 'opinion', 'prioritize', 'opinionOnly']
    const CONTEXT_MAX_LENGTH = 500

    /** Ordered context presets for the active mode (the notes-only chip is review-only). */
    function listContextPresets(t, mode) {
      if (typeof t !== 'function') return []
      const presets = []
      for (const id of CONTEXT_PRESET_IDS) {
        if (id === 'opinionOnly' && mode !== 'review') continue
        const label = t(`context.presets.${id}.label`)
        const text = t(`context.presets.${id}.text`)
        if (typeof label !== 'string' || typeof text !== 'string' || !label || !text) continue
        presets.push({ id, label, text })
      }
      return presets
    }

    /**
     * Decide what clicking a preset chip does to the context field: fill when
     * empty, skip when already present, append with a sensible separator
     * otherwise. Never returns a value longer than the input's maxLength.
     */
    function contextPresetState(current, preset, lang = 'zh', maxLength = CONTEXT_MAX_LENGTH) {
      const base = typeof current === 'string' ? current : ''
      const addition = typeof preset === 'string' ? preset : ''
      if (!addition) return { action: 'noop', value: base }
      if (base.includes(addition)) return { action: 'present', value: base }
      const limit = Number.isFinite(maxLength) && maxLength > 0 ? Math.trunc(maxLength) : CONTEXT_MAX_LENGTH
      if (!base.trim()) {
        if (addition.length > limit) return { action: 'overflow', value: base }
        return { action: 'fill', value: addition }
      }
      const endsWithPunctuation = /[。！？；，、.!?;,:：\s]$/.test(base)
      const separator = lang === 'en' ? (endsWithPunctuation ? ' ' : '; ') : endsWithPunctuation ? '' : '；'
      const joined = `${base}${separator}${addition}`
      if (joined.length > limit) return { action: 'overflow', value: base }
      return { action: 'append', value: joined }
    }

    /** Normalize analyze().structureSignals for the summary strip (pure, testable). */
    function structureSignalItems(analysis) {
      const raw = analysis && Array.isArray(analysis.structureSignals) ? analysis.structureSignals : []
      const items = []
      for (const signal of raw) {
        if (!signal || typeof signal !== 'object') continue
        const id = typeof signal.id === 'string' && signal.id.trim() ? signal.id.trim() : ''
        const title = typeof signal.title === 'string' && signal.title.trim() ? signal.title.trim() : id
        if (!id && !title) continue
        const message = typeof signal.message === 'string' ? signal.message.trim() : ''
        const count = Number.isFinite(signal.count) && signal.count > 0 ? Math.trunc(signal.count) : null
        items.push({ id: id || title, title: title || id, message, count })
      }
      return items
    }

    /** Chip view-model: localized label/text plus whether the preset is already active. */
    function contextPresetChips(t, mode, context) {
      const current = typeof context === 'string' ? context : ''
      return listContextPresets(t, mode).map((item) => ({ ...item, active: current.includes(item.text) }))
    }

    /** Summary-strip view-model; null when there are no structural clues to show. */
    function structureSummaryView(t, analysis) {
      const items = structureSignalItems(analysis)
      if (!items.length || typeof t !== 'function') return null
      return {
        heading: t('structure.heading'),
        note: t('structure.note'),
        ariaLabel: t('structure.summaryAria'),
        items: items.map((item) => ({
          ...item,
          countText: item.count !== null ? t('structure.count', { n: item.count }) : '',
        })),
      }
    }

    /**
     * Approximate the visual top of a character offset in a wrapping textarea
     * with an off-screen mirror. Returns null when layout measurement is not
     * available (for example in a headless test sandbox).
     */
    function textTopInTextarea(textarea, index) {
      const doc = textarea && textarea.ownerDocument
      const view = doc && doc.defaultView
      if (!doc || !doc.body || !view || typeof view.getComputedStyle !== 'function') return null
      const value = String(textarea.value || '')
      const safeIndex = Math.max(0, Math.min(value.length, Number.isFinite(index) ? Math.trunc(index) : 0))
      const style = view.getComputedStyle(textarea)
      const mirror = doc.createElement('div')
      const properties = [
        'boxSizing', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
        'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
        'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight',
        'letterSpacing', 'wordSpacing', 'tabSize', 'textIndent', 'textTransform',
      ]
      for (const property of properties) mirror.style[property] = style[property]
      mirror.style.position = 'absolute'
      mirror.style.visibility = 'hidden'
      mirror.style.pointerEvents = 'none'
      mirror.style.left = '-9999px'
      mirror.style.top = '0'
      mirror.style.height = 'auto'
      mirror.style.overflow = 'hidden'
      mirror.style.boxSizing = 'border-box'
      mirror.style.whiteSpace = 'pre-wrap'
      mirror.style.overflowWrap = 'break-word'
      mirror.style.wordBreak = 'break-word'
      const borderX =
        (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.borderRightWidth) || 0)
      mirror.style.width = `${textarea.clientWidth + borderX}px`
      mirror.textContent = value.slice(0, safeIndex)
      const marker = doc.createElement('span')
      marker.textContent = '\u200b'
      mirror.appendChild(marker)
      doc.body.appendChild(mirror)
      let top = null
      try {
        top = marker.offsetTop
      } catch {
        top = null
      }
      mirror.remove()
      return top
    }

    /**
     * Focus the editor, select the finding's source range, and scroll the
     * selected line roughly one third from the top of the textarea.
     */
    function scrollTextareaToRange(textarea, start, end) {
      if (!textarea) return
      const value = String(textarea.value || '')
      const rawStart = Number.isFinite(start) ? Math.trunc(start) : 0
      const rawEnd = Number.isFinite(end) ? Math.trunc(end) : rawStart
      const safeStart = Math.max(0, Math.min(value.length, rawStart))
      const safeEnd = Math.max(safeStart, Math.min(value.length, rawEnd))
      try {
        textarea.focus({ preventScroll: true })
      } catch {
        try {
          textarea.focus()
        } catch {
          /* focus is best-effort */
        }
      }
      try {
        textarea.setSelectionRange(safeStart, safeEnd)
      } catch {
        /* selection is best-effort */
      }
      const top = textTopInTextarea(textarea, safeStart)
      if (top === null) return
      const height = textarea.clientHeight || 0
      if (height <= 0) return
      const maxScroll = Math.max(0, (textarea.scrollHeight || 0) - height)
      textarea.scrollTop = Math.max(0, Math.min(maxScroll, top - Math.round(height / 3)))
    }

    /* --------------------------------------------------------------- glyph */

    // A speech bubble with a small "pulse" check: listen to the prose, then
    // choose what to keep. Drawn with currentColor so the button inherits theme.
    const GLYPH = h(
      'svg',
      {
        viewBox: '0 0 24 24',
        width: 16,
        height: 16,
        'aria-hidden': true,
        focusable: 'false',
        style: { display: 'block', flex: 'none' },
      },
      h('path', {
        d: 'M4.5 5.25h15a1.25 1.25 0 0 1 1.25 1.25v8.25a1.25 1.25 0 0 1-1.25 1.25h-7.2l-4.2 3.35v-3.35h-3.6A1.25 1.25 0 0 1 3.25 15V6.5A1.25 1.25 0 0 1 4.5 5.25Z',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.65,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M7.4 10.6h2.05l1.15-2.1 1.95 4.3 1.2-2.2h2.85',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.65,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }),
    )

    const COPY_ICON = h(
      'svg',
      {
        viewBox: '0 0 24 24',
        width: 14,
        height: 14,
        'aria-hidden': true,
        focusable: 'false',
        style: { display: 'block', flex: 'none' },
      },
      h('rect', {
        x: 8,
        y: 8,
        width: 11.5,
        height: 12,
        rx: 2,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
      }),
      h('path', {
        d: 'M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-6A2.5 2.5 0 0 0 5 6.5v7A2.5 2.5 0 0 0 7.5 16H8',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
      }),
    )

    /* ------------------------------------------------------------------ rpc */

    async function callRpc(method, args, lang, signal) {
      try {
        const options = {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'content-type': 'application/json',
            'x-prose-lang': lang === 'en' ? 'en' : 'zh',
          },
          body: JSON.stringify({ method, args: args || {} }),
        }
        if (signal) options.signal = signal
        const response = await fetch(RPC, options)
        let data = null
        try {
          data = await response.json()
        } catch {
          data = null
        }
        if (!data || typeof data !== 'object') {
          return { ok: false, reason: `HTTP ${response.status}`, status: response.status }
        }
        return data
      } catch {
        return { ok: false, offline: true }
      }
    }

    /* ------------------------------------------------------------------ css */

    const CSS = [
      '.dsh-pc-root{position:relative;display:inline-flex;align-items:center;vertical-align:middle;font-family:inherit;line-height:1.45}',
      '.dsh-pc-trigger{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 8px;',
      'border:1px solid transparent;border-radius:9px;background:transparent;color:var(--dsw-alias-label-secondary);',
      'font:inherit;font-size:12px;line-height:1;white-space:nowrap;cursor:pointer;transition:background-color .15s ease,color .15s ease}',
      '.dsh-pc-trigger:hover,.dsh-pc-trigger[aria-expanded="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-trigger:focus-visible,.dsh-pc-close:focus-visible,.dsh-pc-btn:focus-visible,.dsh-pc-chip:focus-visible,',
      '.dsh-pc-fselect:focus-visible,.dsh-pc-dismiss:focus-visible,.dsh-pc-mark:focus-visible,.dsh-pc-tab:focus-visible,.dsh-pc-preview:focus-visible,',
      '.dsh-pc-seg button:focus-visible,.dsh-pc-ghost:focus-visible,.dsh-pc-back:focus-visible,.dsh-pc-errretry:focus-visible,.dsh-pc-preset:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',

      '.dsh-pc-overlay{position:fixed;inset:0;z-index:10000;display:flex;align-items:flex-start;justify-content:center;padding:clamp(18px,7vh,72px) 12px 24px;',
      'overflow:auto;background:rgba(7,12,10,.58);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px)}',
      '.dsh-pc-overlay[hidden]{display:none}',
      '.dsh-pc-panel{position:relative;z-index:1;width:min(680px,100%);max-height:min(84vh,860px);display:flex;flex-direction:column;',
      'overflow:hidden;border:1px solid var(--dsw-alias-border-l1);border-radius:18px;background:var(--dsw-alias-bg-overlay);',
      'color:var(--dsw-alias-label-primary);box-shadow:0 24px 64px rgba(0,0,0,.30),0 2px 8px rgba(0,0,0,.12);',
      'font-size:13px;line-height:1.55;text-align:left;letter-spacing:normal}',
      '.dsh-pc-page{box-sizing:border-box;width:100%;max-width:980px;margin:0 auto;padding:clamp(18px,3vw,34px);font-family:inherit;line-height:1.45}',
      '.dsh-pc-panel-page{width:100%;max-height:none;min-height:min(680px,calc(100vh - 170px));box-shadow:0 14px 44px rgba(0,0,0,.13)}',
      '.dsh-pc-panel-page .dsh-pc-head{padding-right:18px}',
      '.dsh-pc-panel-page .dsh-pc-body{overflow:visible}',
      '.dsh-pc-navicon{display:inline-flex;align-items:center;justify-content:center;width:1em;height:1em;color:currentColor}',
      '.dsh-pc-head{position:relative;flex:none;padding:15px 44px 13px 18px;border-bottom:1px solid var(--dsw-alias-border-l1);',
      'background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-pc-head::before{content:"";position:absolute;left:0;top:15px;bottom:15px;width:3px;border-radius:0 3px 3px 0;background:#355A4D;opacity:.9}',
      '.dsh-pc-brandline{display:flex;align-items:center;gap:11px;min-width:0}',
      '.dsh-pc-seal{width:37px;height:37px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:11px;',
      'background:#355A4D;color:#F4EEDC;box-shadow:inset 0 0 0 1px rgba(255,255,255,.13)}',
      '.dsh-pc-heading{min-width:0}',
      '.dsh-pc-eyebrow{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.25;letter-spacing:.16em}',
      '.dsh-pc-eyebrow::before{content:"";width:5px;height:5px;flex:none;border-radius:50%;background:#C9815F}',
      '.dsh-pc-title-row{display:flex;align-items:baseline;gap:9px;flex-wrap:wrap;margin-top:2px}',
      '.dsh-pc-brand{margin:0;font-family:"Songti SC","STSong","Noto Serif SC","Source Han Serif SC",serif;font-size:27px;',
      'line-height:1.15;font-weight:700;letter-spacing:.04em;color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-subtitle{font-size:12.5px;letter-spacing:.05em;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-tagline{display:flex;align-items:center;flex-wrap:wrap;gap:5px 10px;margin:9px 0 0 48px;font-size:12px;line-height:1.45;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-boundary{display:inline-flex;align-items:center;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;',
      'padding:1px 8px;font-size:10.5px;line-height:1.55;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);letter-spacing:.01em}',
      '.dsh-pc-close{position:absolute;right:12px;top:12px;width:29px;height:29px;border:0;border-radius:8px;background:transparent;',
      'color:var(--dsw-alias-label-secondary);font:inherit;font-size:20px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center}',
      '.dsh-pc-close:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',

      '.dsh-pc-body{flex:1 1 auto;min-height:0;overflow:auto;padding:15px 18px 17px;scrollbar-gutter:stable}',
      '.dsh-pc-fieldhead{display:flex;align-items:center;flex-wrap:wrap;justify-content:flex-start;gap:6px 10px;margin-bottom:6px}',
      '.dsh-pc-label{font-size:12px;font-weight:650;letter-spacing:.03em;color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-count{margin-left:auto;font-size:11px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-count[data-over="true"]{color:var(--dsw-alias-state-error-primary);font-weight:650}',
      '.dsh-pc-fieldlead{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;min-width:0}',
      '.dsh-pc-tabs{display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-pc-tab{border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);padding:1px 7px;font:inherit;font-size:10.5px;line-height:1.6;cursor:pointer}',
      '.dsh-pc-tab:hover:not(:disabled){color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-tab[aria-pressed="true"]{background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);font-weight:650;box-shadow:0 1px 2px rgba(0,0,0,.12)}',
      '.dsh-pc-tab:disabled{opacity:.55;cursor:default}',
      '.dsh-pc-editor{display:block;width:100%;min-height:126px;max-height:270px;resize:vertical;box-sizing:border-box;',
      'padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-2);',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:13.5px;line-height:1.7;outline:none;',
      'transition:border-color .15s ease,box-shadow .15s ease}',
      '.dsh-pc-editor::placeholder{color:var(--dsw-alias-label-secondary);opacity:.78}',
      '.dsh-pc-editor:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px var(--dsw-alias-brand-primary)}',
      '.dsh-pc-editor:disabled{opacity:.62;cursor:default}',
      '.dsh-pc-preview{display:block;width:100%;min-height:126px;max-height:270px;overflow:auto;box-sizing:border-box;padding:10px 12px;',
      'border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);',
      'font:inherit;font-size:13.5px;line-height:1.7;white-space:pre-wrap;overflow-wrap:break-word}',
      '.dsh-pc-previewhint{margin:5px 0 0;font-size:10.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-mark{border-radius:3px;padding:0 1px;color:inherit;cursor:pointer;text-decoration:none;background:rgba(160,132,102,.22);box-shadow:inset 0 -2px 0 var(--pc-mark,#A08466)}',
      '.dsh-pc-mark:hover{filter:brightness(1.06)}',
      '.dsh-pc-mark[data-group="template"]{--pc-mark:#A08466;background:rgba(160,132,102,.22)}',
      '.dsh-pc-mark[data-group="hollow"]{--pc-mark:#D07B58;background:rgba(208,123,88,.22)}',
      '.dsh-pc-mark[data-group="jargon"]{--pc-mark:#957CBB;background:rgba(149,124,187,.22)}',
      '.dsh-pc-mark[data-group="evidence"]{--pc-mark:#4A91A0;background:rgba(74,145,160,.22)}',
      '.dsh-pc-mark[data-group="degree"]{--pc-mark:#C19A44;background:rgba(193,154,68,.24)}',
      '.dsh-pc-mark[data-dismissed="true"]{opacity:.42}',
      '.dsh-pc-editorbar{display:flex;align-items:center;justify-content:space-between;gap:8px 12px;flex-wrap:wrap;margin-top:5px}',
      '.dsh-pc-shortcut{font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-editorlinks{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:4px 12px;margin-left:auto}',
      '.dsh-pc-ghost{border:0;background:transparent;padding:2px 0;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11.5px;cursor:pointer;text-decoration:underline;text-decoration-color:var(--dsw-alias-border-l2);text-underline-offset:3px}',
      '.dsh-pc-ghost:hover{color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-ghost:disabled{opacity:.45;cursor:default;text-decoration:none}',
      '.dsh-pc-ghost[data-confirming="true"]{color:var(--dsw-alias-state-warn-primary);text-decoration-color:currentColor}',

      '.dsh-pc-levelrow{margin-top:13px}',
      '.dsh-pc-levelhead{display:flex;align-items:baseline;flex-wrap:wrap;gap:3px 9px}',
      '.dsh-pc-levelhint{font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-seg{display:inline-grid;grid-template-columns:repeat(3,1fr);gap:2px;margin-top:7px;padding:3px;',
      'border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-pc-seg button{min-width:56px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);',
      'padding:5px 13px;font:inherit;font-size:12px;line-height:1.35;cursor:pointer;transition:background-color .15s ease,color .15s ease,box-shadow .15s ease}',
      '.dsh-pc-seg button:hover:not(:disabled){color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-seg button[aria-pressed="true"]{background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);font-weight:650;box-shadow:0 1px 3px rgba(0,0,0,.14)}',
      '.dsh-pc-seg button:disabled{opacity:.55;cursor:default}',
      '.dsh-pc-seg.dsh-pc-seg-two{grid-template-columns:repeat(2,minmax(0,1fr))}',
      '.dsh-pc-contextrow{margin-top:12px}',
      '.dsh-pc-context{display:block;box-sizing:border-box;width:100%;margin-top:6px;padding:8px 11px;border:1px solid var(--dsw-alias-border-l1);',
      'border-radius:10px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.6;outline:none}',
      '.dsh-pc-context::placeholder{color:var(--dsw-alias-label-secondary);opacity:.78}',
      '.dsh-pc-context:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px var(--dsw-alias-brand-primary)}',
      '.dsh-pc-context:disabled{opacity:.62;cursor:default}',
      '.dsh-pc-presets{display:flex;flex-wrap:wrap;align-items:center;gap:5px 6px;margin-top:6px;min-width:0;max-width:100%}',
      '.dsh-pc-presetlabel{flex:none;font-size:10.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-presetchips{display:flex;flex-wrap:wrap;align-items:center;gap:5px;min-width:0;max-width:100%}',
      '.dsh-pc-preset{display:inline-flex;align-items:center;box-sizing:border-box;max-width:100%;min-width:0;border:1px solid var(--dsw-alias-border-l1);',
      'border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);padding:1px 9px;font:inherit;font-size:10.8px;line-height:1.65;',
      'white-space:normal;overflow-wrap:anywhere;text-align:left;cursor:pointer;transition:background-color .15s ease,color .15s ease,border-color .15s ease}',
      '.dsh-pc-preset:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-pc-preset[aria-pressed="true"]{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}',
      '.dsh-pc-preset:disabled{opacity:.55;cursor:default}',
      '.dsh-pc-presetnote{flex:1 1 100%;min-height:0;font-size:10.5px;line-height:1.45;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.dsh-pc-presetnote:empty{display:none}',

      '.dsh-pc-error{display:flex;align-items:flex-start;gap:10px;margin-top:13px;padding:8px 10px 8px 11px;border:1px solid var(--dsw-alias-border-l2);',
      'border-left:3px solid var(--dsw-alias-state-error-primary);border-radius:8px;background:var(--dsw-alias-bg-layer-2);',
      'color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.55}',
      '.dsh-pc-errtext{flex:1;min-width:0;word-break:break-word}',
      '.dsh-pc-errretry{flex:none;border:0;background:transparent;padding:0;color:var(--dsw-alias-label-primary);font:inherit;font-size:11.5px;',
      'text-decoration:underline;text-underline-offset:3px;cursor:pointer}',
      '.dsh-pc-errretry:disabled{opacity:.45;cursor:default}',
      '.dsh-pc-overlimit{margin:7px 0 0;padding:7px 10px;border:1px solid var(--dsw-alias-border-l2);border-left:3px solid var(--dsw-alias-state-error-primary);',
      'border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.55}',
      '.dsh-pc-drafthint{margin:6px 0 0;font-size:11px;line-height:1.55;color:var(--dsw-alias-state-warn-primary)}',

      '.dsh-pc-result{margin-top:15px;padding-top:13px;border-top:1px dashed var(--dsw-alias-border-l1)}',
      '.dsh-pc-resulthead{display:flex;align-items:baseline;flex-wrap:wrap;gap:3px 10px}',
      '.dsh-pc-resulttitle{margin:0;font-family:"Songti SC","STSong","Noto Serif SC","Source Han Serif SC",serif;font-size:19px;line-height:1.3;',
      'font-weight:700;letter-spacing:.015em;color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-note{margin:4px 0 0;font-size:11.5px;line-height:1.6;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-chips{display:flex;flex-wrap:wrap;gap:6px;margin:11px 0 2px}',
      '.dsh-pc-chip{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;',
      'color:var(--dsw-alias-label-secondary);padding:2px 8px 2px 8px;font:inherit;font-size:11px;line-height:1.65;cursor:pointer}',
      '.dsh-pc-chip:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2)}',
      '.dsh-pc-chip[aria-pressed="true"]{border-color:transparent;background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);font-weight:600}',
      '.dsh-pc-chipcount{font-variant-numeric:tabular-nums;opacity:.7}',
      '.dsh-pc-dot{display:inline-block;width:6px;height:6px;border-radius:50%;flex:none;background:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-dot[data-group="template"]{background:#A08466}',
      '.dsh-pc-dot[data-group="hollow"]{background:#D07B58}',
      '.dsh-pc-dot[data-group="jargon"]{background:#957CBB}',
      '.dsh-pc-dot[data-group="evidence"]{background:#4A91A0}',
      '.dsh-pc-dot[data-group="degree"]{background:#C19A44}',
      '.dsh-pc-findings{list-style:none;margin:6px 0 0;padding:0}',
      '.dsh-pc-finding{position:relative;display:flex;align-items:flex-start;gap:8px;padding:10px 0 10px 12px;border-top:1px solid var(--dsw-alias-border-l2)}',
      '.dsh-pc-finding:first-child{border-top:0}',
      '.dsh-pc-finding::before{content:"";position:absolute;left:0;top:14px;bottom:14px;width:2px;border-radius:2px;background:var(--pc-group,#999);opacity:.76}',
      '.dsh-pc-finding[data-group="template"]{--pc-group:#A08466}',
      '.dsh-pc-finding[data-group="hollow"]{--pc-group:#D07B58}',
      '.dsh-pc-finding[data-group="jargon"]{--pc-group:#957CBB}',
      '.dsh-pc-finding[data-group="evidence"]{--pc-group:#4A91A0}',
      '.dsh-pc-finding[data-group="degree"]{--pc-group:#C19A44}',
      '.dsh-pc-finding[data-active="true"]{background:var(--dsw-alias-bg-layer-2);border-radius:8px}',
      '.dsh-pc-finding[data-active="true"]::before{width:3px;opacity:1}',
      '.dsh-pc-finding[data-dismissed="true"] .dsh-pc-fselect{opacity:.48}',
      '.dsh-pc-finding[data-dismissed="true"]::before{opacity:.3}',
      '.dsh-pc-fselect{flex:1 1 auto;min-width:0;display:block;margin:0;padding:0;border:0;border-radius:5px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}',
      '.dsh-pc-fselect:hover .dsh-pc-ftitle{color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-dismiss{flex:none;margin:0;border:1px solid transparent;border-radius:7px;background:transparent;padding:2px 6px;color:var(--dsw-alias-label-secondary);',
      'font:inherit;font-size:10.8px;line-height:1.5;cursor:pointer;text-decoration:underline;text-decoration-color:var(--dsw-alias-border-l2);text-underline-offset:2px}',
      '.dsh-pc-dismiss:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-dismiss:disabled{opacity:.45;cursor:default}',
      '.dsh-pc-fmeta{display:flex;align-items:center;gap:6px;font-size:10.8px;line-height:1.45;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-fgroup{font-weight:600;letter-spacing:.02em}',
      '.dsh-pc-floc{margin-left:auto;flex:none;font-size:10.5px;font-variant-numeric:tabular-nums}',
      '.dsh-pc-fmain{display:flex;align-items:baseline;flex-wrap:wrap;gap:3px 8px;margin-top:4px}',
      '.dsh-pc-match{display:inline;border:1px solid var(--dsw-alias-border-l2);border-radius:5px;background:var(--dsw-alias-bg-layer-2);',
      'color:var(--dsw-alias-label-primary);padding:1px 5px;font-size:12.4px;font-weight:650;line-height:1.55;word-break:break-word}',
      '.dsh-pc-ftitle{font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-fmsg{display:block;margin:5px 0 0;font-size:12.2px;line-height:1.66;color:var(--dsw-alias-label-secondary);word-break:break-word}',
      '.dsh-pc-protected,.dsh-pc-truncated{margin:8px 0 0;font-size:10.8px;line-height:1.55;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-protected{padding-top:8px;border-top:1px dashed var(--dsw-alias-border-l2)}',
      '.dsh-pc-cleancard{margin-top:11px;padding:11px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-pc-cleantitle{display:block;font-family:"Songti SC","STSong","Noto Serif SC","Source Han Serif SC",serif;font-size:17px;line-height:1.4;font-weight:700}',
      '.dsh-pc-structure{margin:11px 0 2px;padding:9px 11px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1);min-width:0}',
      '.dsh-pc-structurehead{display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;margin-bottom:5px}',
      '.dsh-pc-structuretitle{font-size:11.5px;font-weight:650;color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-structuretag{display:inline-flex;align-items:center;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;padding:0 7px;font-size:10px;line-height:1.6;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-structurelist{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px}',
      '.dsh-pc-structureitem{min-width:0;padding:0}',
      '.dsh-pc-structuremeta{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 8px}',
      '.dsh-pc-structurename{font-size:11.5px;font-weight:600;line-height:1.55;overflow-wrap:anywhere}',
      '.dsh-pc-structurecount{font-size:10.5px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-structuremsg{margin:1px 0 0;font-size:11px;line-height:1.6;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.dsh-pc-stale{display:flex;align-items:flex-start;gap:8px;margin-top:13px;padding:9px 11px;border:1px dashed var(--dsw-alias-border-l1);',
      'border-radius:9px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}',
      '.dsh-pc-stalemark{width:6px;height:6px;border-radius:50%;flex:none;margin-top:6px;background:#C19A44}',

      '.dsh-pc-back{display:inline-flex;align-items:center;gap:4px;border:0;background:transparent;padding:0;margin:0 0 10px;color:var(--dsw-alias-label-secondary);',
      'font:inherit;font-size:11.5px;line-height:1.5;cursor:pointer}',
      '.dsh-pc-back:hover{color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-briefhead h3{margin:0;font-family:"Songti SC","STSong","Noto Serif SC","Source Han Serif SC",serif;font-size:21px;line-height:1.35;font-weight:700;letter-spacing:.01em}',
      '.dsh-pc-briefintro{margin:3px 0 10px;font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-briefcontrols{margin:10px 0 11px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-pc-briefrow{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px}',
      '.dsh-pc-briefrow+.dsh-pc-briefrow{margin-top:8px}',
      '.dsh-pc-briefcontrols .dsh-pc-seg{margin-top:0}',
      '.dsh-pc-briefcontextrow{display:block}',
      '.dsh-pc-briefcontext{display:block;width:100%;margin-top:5px;box-sizing:border-box}',
      '.dsh-pc-briefrefresh{display:flex;align-items:center;justify-content:space-between;gap:8px 12px;flex-wrap:wrap;margin-top:9px}',
      '.dsh-pc-briefhint{margin:0;font-size:10.8px;line-height:1.5;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-briefhint[data-dirty="true"]{color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-pc-refreshbtn{min-height:29px;padding:0 10px;font-size:11.5px}',
      '.dsh-pc-warning{display:flex;align-items:flex-start;gap:8px;margin:0 0 10px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;',
      'background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-size:11.5px;line-height:1.6}',
      '.dsh-pc-warnmark{width:16px;height:16px;flex:none;margin-top:1px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;',
      'background:#C9815F;color:#FFF9ED;font-size:11px;font-weight:700;line-height:1}',
      '.dsh-pc-prompt{display:block;width:100%;min-height:238px;max-height:44vh;resize:vertical;box-sizing:border-box;padding:10px 12px;',
      'border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);',
      'font-family:ui-monospace,"Cascadia Mono",Consolas,monospace;font-size:11.5px;line-height:1.68;outline:none;white-space:pre-wrap}',
      '.dsh-pc-prompt:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px var(--dsw-alias-brand-primary)}',
      '.dsh-pc-copystatus{min-height:18px;margin:7px 0 0;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-copystatus[data-state="done"]{color:var(--dsw-alias-state-success-primary)}',
      '.dsh-pc-copystatus[data-state="fallback"]{color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-pc-copystatus[data-state="fail"]{color:var(--dsw-alias-state-error-primary)}',

      '.dsh-pc-foot{flex:none;display:flex;align-items:center;gap:9px 12px;flex-wrap:wrap;padding:11px 18px 12px;',
      'border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-pc-privacy{flex:1 1 170px;min-width:0;font-size:10.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;margin-left:auto}',
      '.dsh-pc-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:33px;padding:0 13px;border:1px solid var(--dsw-alias-border-l1);',
      'border-radius:9px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:600;line-height:1.2;',
      'white-space:nowrap;cursor:pointer;transition:background-color .15s ease,opacity .15s ease}',
      '.dsh-pc-btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-pc-btn.primary{border-color:var(--dsw-alias-label-primary);background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base)}',
      '.dsh-pc-btn.primary:hover:not(:disabled){background:var(--dsw-alias-label-primary);opacity:.88}',
      '.dsh-pc-btn:disabled{opacity:.42;cursor:default}',

      '@media (max-width:520px){',
      '.dsh-pc-overlay{padding:12px 8px 16px}',
      '.dsh-pc-panel:not(.dsh-pc-panel-page){max-height:calc(100vh - 28px);border-radius:16px}',
      '.dsh-pc-trigger-label{display:none}',
      '.dsh-pc-head{padding:13px 40px 11px 14px}',
      '.dsh-pc-body{padding:13px 14px 14px}',
      '.dsh-pc-tagline{margin-left:0}',
      '.dsh-pc-foot{padding:10px 14px 11px}',
      '.dsh-pc-privacy{flex-basis:100%}',
      '.dsh-pc-actions{width:100%;margin-left:0}',
      '.dsh-pc-actions .dsh-pc-btn{flex:1 1 auto}',
      '.dsh-pc-prompt{min-height:190px}',
      '.dsh-pc-brand{font-size:24px}',
      '.dsh-pc-editor{font-size:14px}',
      '.dsh-pc-presets{gap:4px 5px}',
      '.dsh-pc-preset{font-size:11px;padding:1px 8px}',
      '}',
      '@media (prefers-reduced-motion:reduce){.dsh-pc-trigger,.dsh-pc-editor,.dsh-pc-seg button,.dsh-pc-btn,.dsh-pc-preset{transition:none}}',
    ].join('')

    function insertStyles() {
      const element = document.createElement('style')
      element.setAttribute('data-dsh-plugin', NS)
      element.textContent = CSS
      document.head.appendChild(element)
      return () => element.remove()
    }

    /* ------------------------------------------------------------- components */

    // The composer slot supplies `useInput` and `inputActions` (the session
    // standard kit). Calling the selector hook through this small wrapper keeps
    // the hook order stable, while the same panel can still render from the
    // sidebar `main` seat, where no composer is attached.
    function CheckupExperienceWithInput(props) {
      const liveDraft = props.useInput((state) => (state && typeof state.draft === 'string' ? state.draft : ''))
      return h(CheckupExperienceBody, { ...props, liveDraft })
    }

    function CheckupExperience(props) {
      if (typeof props.useInput === 'function') return h(CheckupExperienceWithInput, props)
      return h(CheckupExperienceBody, { ...props, liveDraft: '' })
    }

    function CheckupExperienceBody(props) {
      const t = makeT(props)
      const { onClose, active = true } = props
      const [view, setView] = React.useState('checkup')
      const [text, setText] = React.useState('')
      const [level, setLevel] = React.useState('standard')
      const [mode, setMode] = React.useState('rewrite')
      const [context, setContext] = React.useState('')
      const [presetNote, setPresetNote] = React.useState('')
      const [analysis, setAnalysis] = React.useState(null)
      const [checkedText, setCheckedText] = React.useState('')
      const [brief, setBrief] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [error, setError] = React.useState('')
      const [errorAction, setErrorAction] = React.useState('check')
      const [filter, setFilter] = React.useState('all')
      const [copyState, setCopyState] = React.useState('')
      const [fillState, setFillState] = React.useState('')
      const [activeFinding, setActiveFinding] = React.useState('')
      const [editorView, setEditorView] = React.useState('edit')
      const [dismissedIds, setDismissedIds] = React.useState(() => new Set())
      const [confirmingDraft, setConfirmingDraft] = React.useState(null)

      const textareaRef = React.useRef(null)
      const previewRef = React.useRef(null)
      const promptRef = React.useRef(null)
      const copyBtnRef = React.useRef(null)
      const fillBtnRef = React.useRef(null)
      const confirmDraftRef = React.useRef(null)
      const loadDraftConfirmRef = React.useRef(null)
      const findingRefs = React.useRef(new Map())
      const levelRef = React.useRef(level)
      const modeRef = React.useRef(mode)
      const contextRef = React.useRef(context)
      const textRef = React.useRef(text)
      const dismissedRef = React.useRef(dismissedIds)
      const langRef = React.useRef(activeLanguage(props))
      const briefControllerRef = React.useRef(null)
      const seqRef = React.useRef(0)
      const editorId = React.useId()
      const titleId = React.useId()

      const lang = activeLanguage(props)
      levelRef.current = level
      modeRef.current = mode
      contextRef.current = context
      textRef.current = text
      dismissedRef.current = dismissedIds
      langRef.current = lang
      const stale = Boolean(analysis) && checkedText !== text
      const locked = busy !== ''
      const inputActions = props.inputActions
      const canFill = Boolean(inputActions && typeof inputActions.setDraft === 'function')
      const liveDraft = typeof props.liveDraft === 'string' ? props.liveDraft : ''
      const draftHasText = liveDraft.trim() !== ''
      const overLimit = text.length > MAX_TEXT
      const overBy = Math.max(0, text.length - MAX_TEXT)
      const previewAvailable = Boolean(analysis) && !stale
      const previewMode = editorView === 'preview' && previewAvailable
      const loadDraftConfirming = confirmingDraft !== null && confirmingDraft === liveDraft && text !== liveDraft
      const briefMode = brief && brief.mode === 'review' ? 'review' : 'rewrite'
      const briefContext = brief && typeof brief.context === 'string' ? brief.context.trim() : ''
      const briefLang = brief && brief.lang === 'en' ? 'en' : 'zh'
      const briefDirty =
        Boolean(brief) &&
        (brief.level !== level ||
          briefMode !== mode ||
          briefContext !== context.trim() ||
          briefLang !== lang)

      React.useEffect(() => {
        if (!active) return undefined
        const timer = window.setTimeout(() => {
          if (view === 'brief' && canFill && fillBtnRef.current) fillBtnRef.current.focus()
          else if (view === 'brief' && copyBtnRef.current) copyBtnRef.current.focus()
          else if (view === 'checkup' && editorView === 'edit' && textareaRef.current) textareaRef.current.focus()
        }, 0)
        return () => window.clearTimeout(timer)
      }, [active, view, canFill, editorView])

      React.useEffect(() => {
        if (active) return
        seqRef.current += 1
        if (briefControllerRef.current) {
          try {
            briefControllerRef.current.abort()
          } catch {
            /* the request already finished */
          }
          briefControllerRef.current = null
        }
        confirmDraftRef.current = null
        loadDraftConfirmRef.current = null
        setConfirmingDraft(null)
        setFillState('')
        setBusy('')
      }, [active])

      React.useEffect(
        () => () => {
          seqRef.current += 1
          if (briefControllerRef.current) {
            try {
              briefControllerRef.current.abort()
            } catch {
              /* the request already finished */
            }
            briefControllerRef.current = null
          }
        },
        [],
      )

      function handleTextChange(event) {
        const next = String(event.target.value || '')
        if (next !== text) {
          loadDraftConfirmRef.current = null
          setConfirmingDraft(null)
          setDismissedIds(new Set())
          setActiveFinding('')
        }
        setText(next)
        setError('')
      }

      function fillSample() {
        if (locked) return
        seqRef.current += 1
        setText(SAMPLE_TEXT)
        setAnalysis(null)
        setCheckedText('')
        setBrief(null)
        setDismissedIds(new Set())
        setActiveFinding('')
        setFilter('all')
        setError('')
        setErrorAction('check')
        setView('checkup')
        setEditorView('edit')
        setCopyState('')
        setFillState('')
        confirmDraftRef.current = null
        loadDraftConfirmRef.current = null
        setConfirmingDraft(null)
        window.setTimeout(() => {
          if (textareaRef.current) textareaRef.current.focus()
        }, 0)
      }

      function clearText() {
        if (locked) return
        seqRef.current += 1
        setText('')
        setAnalysis(null)
        setCheckedText('')
        setBrief(null)
        setDismissedIds(new Set())
        setActiveFinding('')
        setFilter('all')
        setError('')
        setErrorAction('check')
        setView('checkup')
        setEditorView('edit')
        setCopyState('')
        setFillState('')
        confirmDraftRef.current = null
        loadDraftConfirmRef.current = null
        setConfirmingDraft(null)
        window.setTimeout(() => {
          if (textareaRef.current) textareaRef.current.focus()
        }, 0)
      }

      function switchEditorView(next) {
        if (locked || next === editorView) return
        if (next === 'preview' && !previewAvailable) return
        setEditorView(next)
        setActiveFinding('')
        if (next === 'preview') {
          window.setTimeout(() => {
            if (previewRef.current) previewRef.current.focus()
          }, 0)
        }
      }

      function handleDraftLoad() {
        if (locked) return
        const decision = planDraftLoad({
          text,
          liveDraft,
          confirmingDraft: loadDraftConfirmRef.current,
        })
        if (decision.type === 'unavailable') {
          loadDraftConfirmRef.current = null
          setConfirmingDraft(null)
          return
        }
        if (decision.type === 'focus') {
          loadDraftConfirmRef.current = null
          setConfirmingDraft(null)
          if (editorView !== 'edit') setEditorView('edit')
          window.setTimeout(() => {
            if (textareaRef.current) textareaRef.current.focus()
          }, 0)
          return
        }
        if (decision.type === 'confirm') {
          // Replacing existing text with a different composer draft needs a
          // second click bound to the exact draft snapshot that was shown.
          loadDraftConfirmRef.current = decision.draft
          setConfirmingDraft(decision.draft)
          setError('')
          return
        }
        seqRef.current += 1
        loadDraftConfirmRef.current = null
        setConfirmingDraft(null)
        setText(decision.draft)
        setAnalysis(null)
        setCheckedText('')
        setBrief(null)
        setDismissedIds(new Set())
        setActiveFinding('')
        setFilter('all')
        setError('')
        setErrorAction('check')
        setView('checkup')
        setEditorView('edit')
        setCopyState('')
        setFillState('')
        confirmDraftRef.current = null
        window.setTimeout(() => {
          if (textareaRef.current) textareaRef.current.focus()
        }, 0)
      }

      function selectFinding(finding) {
        if (!finding) return
        setActiveFinding(finding.id)
        setEditorView('edit')
        window.setTimeout(() => {
          scrollTextareaToRange(textareaRef.current, finding.start, finding.end)
        }, 0)
      }

      function selectPreviewFinding(findingId) {
        const list = analysis && Array.isArray(analysis.findings) ? analysis.findings : []
        const finding = list.find((item) => item.id === findingId)
        if (!finding) return
        setActiveFinding(findingId)
        setFilter('all')
        window.setTimeout(() => {
          const button = findingRefs.current.get(findingId)
          if (!button) return
          const item =
            typeof button.closest === 'function' ? button.closest('li') || button : button
          if (typeof item.scrollIntoView === 'function') {
            try {
              item.scrollIntoView({ block: 'center', behavior: 'smooth' })
            } catch {
              item.scrollIntoView()
            }
          }
          if (typeof button.focus === 'function') {
            try {
              button.focus({ preventScroll: true })
            } catch {
              button.focus()
            }
          }
        }, 0)
      }

      function toggleDismissed(findingId) {
        if (locked) return
        const next = new Set(dismissedIds)
        if (next.has(findingId)) next.delete(findingId)
        else next.add(findingId)
        setDismissedIds(next)
      }

      async function runCheck() {
        if (locked) return
        const requestText = text
        if (!requestText.trim()) {
          setError(t('editor.required'))
          setErrorAction('check')
          return
        }
        if (requestText.length > MAX_TEXT) return
        const seq = ++seqRef.current
        const lang = activeLanguage(props)
        setBusy('check')
        setError('')
        try {
          const result = await callRpc('analyze', { text: requestText, level, lang }, lang)
          if (seqRef.current !== seq) return
          if (!result || result.ok !== true) {
            setError(result?.offline ? t('common.offline') : result?.reason || t('common.error'))
            setErrorAction('check')
            return
          }
          setAnalysis(result)
          setCheckedText(requestText)
          setBrief(null)
          setDismissedIds(new Set())
          setActiveFinding('')
          setFilter('all')
          setView('checkup')
        } finally {
          if (seqRef.current === seq) setBusy('')
        }
      }

      function briefSettingsStillMatch(snapshot) {
        if (textRef.current !== snapshot.text) return false
        if (levelRef.current !== snapshot.level) return false
        if (modeRef.current !== snapshot.mode) return false
        if (contextRef.current.trim() !== snapshot.context) return false
        if (langRef.current !== snapshot.lang) return false
        const current = dismissedRef.current
        if (current.size !== snapshot.ignoredIds.size) return false
        for (const id of snapshot.ignoredIds) if (!current.has(id)) return false
        return true
      }

      async function requestBrief(snapshot, refresh) {
        if (briefControllerRef.current) {
          try {
            briefControllerRef.current.abort()
          } catch {
            /* the previous request already finished */
          }
        }
        const seq = ++seqRef.current
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        briefControllerRef.current = controller
        setBusy('brief')
        setError('')
        try {
          const args = briefRequestArgs({
            text: snapshot.text,
            level: snapshot.level,
            mode: snapshot.mode,
            context: snapshot.context,
            ignoredIds: snapshot.ignoredIds,
            lang: snapshot.lang,
          })
          const result = await callRpc(
            'brief',
            args,
            snapshot.lang,
            controller ? controller.signal : undefined,
          )
          if (seqRef.current !== seq) return
          if (!result || result.ok !== true || typeof result.prompt !== 'string') {
            setError(result?.offline ? t('common.offline') : result?.reason || t('common.error'))
            setErrorAction(refresh ? 'refresh' : 'brief')
            return
          }
          // An in-flight response must never replace newer text or settings.
          if (!briefSettingsStillMatch(snapshot)) return
          setBrief(result)
          setCopyState('')
          setFillState('')
          confirmDraftRef.current = null
          if (!refresh) setView('brief')
        } finally {
          if (seqRef.current === seq) {
            setBusy('')
            if (briefControllerRef.current === controller) briefControllerRef.current = null
          }
        }
      }

      async function buildBrief() {
        if (locked) return
        const requestText = text
        if (!requestText.trim()) {
          setError(t('editor.required'))
          setErrorAction('check')
          return
        }
        if (requestText.length > MAX_TEXT) return
        if (analysis && checkedText !== requestText) {
          setError(t('result.stale'))
          setErrorAction('check')
          return
        }
        await requestBrief(
          {
            text: requestText,
            level,
            mode,
            context: context.trim(),
            ignoredIds: new Set(dismissedIds),
            lang: activeLanguage(props),
          },
          false,
        )
      }

      async function refreshBrief() {
        if (locked || !brief || !analysis) return
        const requestText = checkedText
        if (!requestText.trim() || requestText.length > MAX_TEXT) return
        if (checkedText !== text) {
          setError(t('result.stale'))
          setErrorAction('check')
          return
        }
        await requestBrief(
          {
            text: requestText,
            level,
            mode,
            context: context.trim(),
            ignoredIds: new Set(dismissedIds),
            lang: activeLanguage(props),
          },
          true,
        )
      }

      async function copyBrief() {
        const prompt = brief && typeof brief.prompt === 'string' ? brief.prompt : ''
        if (!prompt) {
          setCopyState('fail')
          return
        }
        let copied = false
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(prompt)
            copied = true
          }
        } catch {
          copied = false
        }
        if (!copied) {
          const node = promptRef.current
          if (node) {
            try {
              node.focus()
              node.select()
              if (typeof document.execCommand === 'function') copied = document.execCommand('copy')
            } catch {
              copied = false
            }
          }
        }
        if (copied) {
          setCopyState('done')
        } else {
          const node = promptRef.current
          if (node) {
            try {
              node.focus()
              node.select()
              setCopyState('fallback')
            } catch {
              setCopyState('fail')
            }
          } else {
            setCopyState('fail')
          }
        }
      }

      function fillIntoComposer() {
        const prompt = brief && typeof brief.prompt === 'string' ? brief.prompt : ''
        const decision = planFillAction({
          prompt,
          canFill,
          liveDraft,
          fillState,
          confirmedDraft: confirmDraftRef.current,
        })
        if (decision.type === 'fail') {
          setFillState('fail')
          return
        }
        if (decision.type === 'unavailable') {
          setFillState('unavailable')
          return
        }
        if (decision.type === 'filled') {
          confirmDraftRef.current = null
          setFillState('filled')
          if (decision.close && typeof onClose === 'function') onClose()
          return
        }
        if (decision.type === 'confirm') {
          // Replacing a non-empty composer draft is destructive. The snapshot
          // makes a changed draft ask again instead of using stale consent.
          confirmDraftRef.current = decision.confirmDraft
          setFillState('confirm')
          return
        }
        try {
          inputActions.setDraft(prompt)
        } catch {
          setFillState('fail')
          return
        }
        confirmDraftRef.current = null
        setFillState('filled')
        if (typeof onClose === 'function') onClose()
      }

      function goBack() {
        seqRef.current += 1
        if (briefControllerRef.current) {
          try {
            briefControllerRef.current.abort()
          } catch {
            /* the request already finished */
          }
          briefControllerRef.current = null
        }
        setBusy('')
        setError('')
        setCopyState('')
        setFillState('')
        confirmDraftRef.current = null
        setView('checkup')
        setEditorView('edit')
      }

      function retryFailed() {
        if (locked) return
        if (errorAction === 'refresh') refreshBrief()
        else if (errorAction === 'brief') buildBrief()
        else runCheck()
      }

      function applyContextPreset(presetText) {
        if (locked) return
        const next = contextPresetState(context, presetText, lang, CONTEXT_MAX_LENGTH)
        if (next.action === 'fill' || next.action === 'append') {
          setContext(next.value)
          setPresetNote(next.action === 'fill' ? 'context.presetNotes.fill' : 'context.presetNotes.append')
          setError('')
        } else if (next.action === 'present') {
          setPresetNote('context.presetNotes.present')
        } else if (next.action === 'overflow') {
          setPresetNote('context.presetNotes.overflow')
        }
      }

      function renderContextPresets() {
        const presets = contextPresetChips(t, mode, context)
        if (!presets.length) return null
        const note = presetNote ? t(presetNote) : ''
        return h(
          'div',
          { className: 'dsh-pc-presets', 'data-testid': 'context-presets' },
          h('span', { className: 'dsh-pc-presetlabel' }, t('context.presetsLabel')),
          h(
            'div',
            { className: 'dsh-pc-presetchips', role: 'group', 'aria-label': t('context.presetsAria') },
            presets.map((item) => {
              return h(
                'button',
                {
                  key: item.id,
                  type: 'button',
                  className: 'dsh-pc-preset',
                  'data-preset': item.id,
                  'aria-pressed': item.active,
                  title: item.text,
                  disabled: locked,
                  onClick: () => applyContextPreset(item.text),
                },
                item.label,
              )
            }),
          ),
          h('span', { className: 'dsh-pc-presetnote', role: 'status', 'aria-live': 'polite' }, note),
        )
      }

      function renderStructureSummary() {
        const view = structureSummaryView(t, analysis)
        if (!view) return null
        return h(
          'aside',
          {
            className: 'dsh-pc-structure',
            'data-testid': 'structure-signals',
            'aria-label': view.ariaLabel,
          },
          h(
            'div',
            { className: 'dsh-pc-structurehead' },
            h('span', { className: 'dsh-pc-structuretitle' }, view.heading),
            h('span', { className: 'dsh-pc-structuretag' }, view.note),
          ),
          h(
            'ul',
            { className: 'dsh-pc-structurelist' },
            view.items.map((item) =>
              h(
                'li',
                { key: item.id, className: 'dsh-pc-structureitem', 'data-signal': item.id },
                h(
                  'div',
                  { className: 'dsh-pc-structuremeta' },
                  h('strong', { className: 'dsh-pc-structurename' }, item.title),
                  item.countText
                    ? h('span', { className: 'dsh-pc-structurecount' }, item.countText)
                    : null,
                ),
                item.message ? h('p', { className: 'dsh-pc-structuremsg' }, item.message) : null,
              ),
            ),
          ),
        )
      }

      function renderResult() {
        if (!analysis) return null
        if (stale) {
          return h(
            'div',
            { className: 'dsh-pc-stale', role: 'status' },
            h('span', { className: 'dsh-pc-stalemark', 'aria-hidden': true }),
            h('span', null, t('result.stale')),
          )
        }
        if (analysis.total === 0) {
          return h(
            'section',
            { className: 'dsh-pc-result', 'aria-label': t('result.none') },
            h(
              'div',
              { className: 'dsh-pc-cleancard', role: 'status' },
              h('strong', { className: 'dsh-pc-cleantitle' }, t('result.none')),
              h('p', { className: 'dsh-pc-note' }, t('result.cleanNote')),
            ),
            renderStructureSummary(),
            analysis.stats?.protected &&
              (analysis.stats.protected.code || analysis.stats.protected.link || analysis.stats.protected.quote)
              ? h(
                  'p',
                  { className: 'dsh-pc-protected' },
                  t('result.protected', {
                    code: analysis.stats.protected.code,
                    links: analysis.stats.protected.link,
                    quotes: analysis.stats.protected.quote,
                  }),
                )
              : null,
          )
        }

        const shown = analysis.findings || []
        const visible = filter === 'all' ? shown : shown.filter((item) => item.group === filter)
        const groups = analysis.groups || []
        let emptyGroupMessage = t('result.emptyGroup')
        if (filter !== 'all' && analysis.truncated) {
          const info = groups.find((group) => group.id === filter)
          if (info && info.count > 0) {
            emptyGroupMessage = t('result.truncatedGroup', { shown: analysis.shown })
          }
        }
        return h(
          'section',
          { className: 'dsh-pc-result', 'aria-label': t('result.heading', { n: analysis.total }) },
          h(
            'div',
            { className: 'dsh-pc-resulthead' },
            h('h3', { className: 'dsh-pc-resulttitle', role: 'status' }, t('result.heading', { n: analysis.total })),
            h('p', { className: 'dsh-pc-note' }, t('result.note')),
          ),
          renderStructureSummary(),
          h(
            'div',
            { className: 'dsh-pc-chips', role: 'group', 'aria-label': t('result.filterAll') },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-pc-chip',
                'aria-pressed': filter === 'all',
                onClick: () => setFilter('all'),
              },
              h('span', null, t('result.filterAll')),
              h('span', { className: 'dsh-pc-chipcount' }, String(analysis.total)),
            ),
            groups.map((group) =>
              h(
                'button',
                {
                  key: group.id,
                  type: 'button',
                  className: 'dsh-pc-chip',
                  'aria-pressed': filter === group.id,
                  disabled: group.count === 0,
                  onClick: () => setFilter(group.id),
                },
                h('span', { className: 'dsh-pc-dot', 'data-group': group.id, 'aria-hidden': true }),
                h('span', null, t(`group.${group.id}`)),
                h('span', { className: 'dsh-pc-chipcount' }, String(group.count)),
              ),
            ),
          ),
          visible.length === 0
            ? h('p', { className: 'dsh-pc-note' }, emptyGroupMessage)
            : h(
                'ol',
                { className: 'dsh-pc-findings' },
                visible.map((finding, index) => {
                  const dismissed = dismissedIds.has(finding.id)
                  const active = activeFinding === finding.id
                  return h(
                    'li',
                    {
                      key: `${finding.id || index}-${finding.start}`,
                      className: 'dsh-pc-finding',
                      'data-group': finding.group,
                      'data-dismissed': dismissed ? 'true' : undefined,
                      'data-active': active ? 'true' : undefined,
                    },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-pc-fselect',
                        ref: (node) => {
                          if (node) findingRefs.current.set(finding.id, node)
                          else findingRefs.current.delete(finding.id)
                        },
                        'aria-pressed': active,
                        onClick: () => selectFinding(finding),
                      },
                      h(
                        'div',
                        { className: 'dsh-pc-fmeta' },
                        h('span', { className: 'dsh-pc-dot', 'data-group': finding.group, 'aria-hidden': true }),
                        h('span', { className: 'dsh-pc-fgroup' }, t(`group.${finding.group}`)),
                        h(
                          'span',
                          { className: 'dsh-pc-floc' },
                          t('finding.line', { line: finding.line, col: finding.column }),
                        ),
                      ),
                      h(
                        'div',
                        { className: 'dsh-pc-fmain' },
                        h('mark', { className: 'dsh-pc-match' }, `“${finding.matched}”`),
                        h('span', { className: 'dsh-pc-ftitle' }, finding.title),
                      ),
                      h('p', { className: 'dsh-pc-fmsg' }, finding.message),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-pc-dismiss',
                        disabled: locked,
                        'aria-pressed': dismissed,
                        'aria-label': t(dismissed ? 'result.restoreAria' : 'result.dismissAria', {
                          matched: finding.matched,
                        }),
                        onClick: () => toggleDismissed(finding.id),
                      },
                      t(dismissed ? 'result.restore' : 'result.dismiss'),
                    ),
                  )
                }),
              ),
          analysis.truncated
            ? h(
                'p',
                { className: 'dsh-pc-truncated' },
                t('result.truncated', { shown: analysis.shown, total: analysis.total }),
              )
            : null,
          analysis.stats?.protected &&
            (analysis.stats.protected.code || analysis.stats.protected.link || analysis.stats.protected.quote)
            ? h(
                'p',
                { className: 'dsh-pc-protected' },
                t('result.protected', {
                  code: analysis.stats.protected.code,
                  links: analysis.stats.protected.link,
                  quotes: analysis.stats.protected.quote,
                }),
              )
            : null,
        )
      }

      function renderCheckup() {
        const segments = previewMode
          ? previewSegments(text, Array.isArray(analysis.findings) ? analysis.findings : [])
          : []
        const describedBy = [overLimit ? `${editorId}-over` : '', loadDraftConfirming ? `${editorId}-draft` : '']
          .filter(Boolean)
          .join(' ')
        return h(
          React.Fragment,
          null,
          h(
            'div',
            { className: 'dsh-pc-fieldhead' },
            h('label', { className: 'dsh-pc-label', htmlFor: editorId }, t('editor.label')),
            h(
              'span',
              {
                className: 'dsh-pc-count',
                'data-over': overLimit ? 'true' : undefined,
                role: 'status',
                'aria-live': 'polite',
              },
              t('editor.charCount', { n: text.length, max: MAX_TEXT }),
            ),
            previewAvailable
              ? h(
                  'div',
                  { className: 'dsh-pc-tabs', role: 'group', 'aria-label': t('editor.viewLabel') },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsh-pc-tab',
                      'aria-pressed': !previewMode,
                      disabled: locked,
                      onClick: () => switchEditorView('edit'),
                    },
                    t('editor.editTab'),
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsh-pc-tab',
                      'aria-pressed': previewMode,
                      disabled: locked,
                      onClick: () => switchEditorView('preview'),
                    },
                    t('editor.previewTab'),
                  ),
                )
              : null,
          ),
          previewMode
            ? h(
                'div',
                {
                  ref: previewRef,
                  className: 'dsh-pc-preview',
                  role: 'group',
                  tabIndex: 0,
                  'aria-label': t('editor.previewLabel'),
                },
                segments.map((segment, index) => {
                  if (segment.kind !== 'finding') {
                    return h(React.Fragment, { key: `seg-${index}` }, segment.text)
                  }
                  const finding = segment.finding
                  const dismissed = dismissedIds.has(finding.id)
                  const markLabel = t('finding.markAria', {
                    line: finding.line,
                    group: t(`group.${finding.group}`),
                    matched: finding.matched,
                  })
                  return h(
                    'mark',
                    {
                      key: `mark-${finding.id}-${index}`,
                      className: 'dsh-pc-mark',
                      'data-group': finding.group,
                      'data-dismissed': dismissed ? 'true' : undefined,
                      role: 'button',
                      tabIndex: 0,
                      title: markLabel,
                      'aria-label': markLabel,
                      onClick: () => selectPreviewFinding(finding.id),
                      onKeyDown: (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          selectPreviewFinding(finding.id)
                        }
                      },
                    },
                    segment.text,
                  )
                }),
              )
            : h('textarea', {
                id: editorId,
                ref: textareaRef,
                className: 'dsh-pc-editor',
                value: text,
                rows: 6,
                placeholder: t('editor.placeholder'),
                spellCheck: false,
                disabled: locked,
                'aria-label': t('editor.label'),
                'aria-invalid': overLimit ? true : undefined,
                'aria-describedby': describedBy || undefined,
                onChange: handleTextChange,
                onKeyDown: (event) => {
                  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                    event.preventDefault()
                    if (!locked && text.length <= MAX_TEXT) runCheck()
                  }
                },
              }),
          previewMode
            ? h('p', { className: 'dsh-pc-previewhint' }, t('editor.previewHint'))
            : null,
          h(
            'div',
            { className: 'dsh-pc-editorbar' },
            h('span', { className: 'dsh-pc-shortcut' }, t('editor.shortcut')),
            h(
              'div',
              { className: 'dsh-pc-editorlinks' },
              h(
                'button',
                { type: 'button', className: 'dsh-pc-ghost', onClick: fillSample, disabled: locked },
                t('editor.sample'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-pc-ghost',
                  onClick: clearText,
                  disabled: locked || (!text && !analysis && !brief),
                },
                t('editor.clear'),
              ),
              canFill && draftHasText
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsh-pc-ghost',
                      disabled: locked,
                      'data-confirming': loadDraftConfirming ? 'true' : undefined,
                      onClick: handleDraftLoad,
                    },
                    loadDraftConfirming ? t('editor.confirmDraft') : t('editor.loadDraft'),
                  )
                : null,
            ),
          ),
          overLimit
            ? h(
                'div',
                { id: `${editorId}-over`, className: 'dsh-pc-overlimit', role: 'alert' },
                t('editor.overLimit', { over: overBy, n: text.length, max: MAX_TEXT }),
              )
            : null,
          loadDraftConfirming
            ? h(
                'p',
                { id: `${editorId}-draft`, className: 'dsh-pc-drafthint', role: 'status' },
                t('editor.draftConfirm'),
              )
            : null,
          h(
            'div',
            { className: 'dsh-pc-levelrow' },
            h(
              'div',
              { className: 'dsh-pc-levelhead' },
              h('span', { className: 'dsh-pc-label' }, t('level.label')),
              h('span', { className: 'dsh-pc-levelhint' }, t(`level.${level}Hint`)),
            ),
            h(
              'div',
              { className: 'dsh-pc-seg', role: 'group', 'aria-label': t('level.label') },
              LEVELS.map((id) =>
                h(
                  'button',
                  {
                    key: id,
                    type: 'button',
                    'aria-pressed': level === id,
                    title: t(`level.${id}Hint`),
                    disabled: locked,
                    onClick: () => setLevel(id),
                  },
                  t(`level.${id}`),
                ),
              ),
            ),
          ),
          h(
            'div',
            { className: 'dsh-pc-levelrow' },
            h(
              'div',
              { className: 'dsh-pc-levelhead' },
              h('span', { className: 'dsh-pc-label' }, t('mode.label')),
              h('span', { className: 'dsh-pc-levelhint' }, t(`mode.${mode}Hint`)),
            ),
            h(
              'div',
              { className: 'dsh-pc-seg dsh-pc-seg-two', role: 'group', 'aria-label': t('mode.label') },
              MODES.map((id) =>
                h(
                  'button',
                  {
                    key: id,
                    type: 'button',
                    'aria-pressed': mode === id,
                    title: t(`mode.${id}Hint`),
                    disabled: locked,
                    onClick: () => {
                      setMode(id)
                      setPresetNote('')
                      setError('')
                    },
                  },
                  t(`mode.${id}`),
                ),
              ),
            ),
          ),
          h(
            'div',
            { className: 'dsh-pc-contextrow' },
            h(
              'div',
              { className: 'dsh-pc-levelhead' },
              h('label', { className: 'dsh-pc-label', htmlFor: `${editorId}-context` }, t('context.label')),
              h('span', { className: 'dsh-pc-levelhint' }, t('context.hint')),
            ),
            h('input', {
              id: `${editorId}-context`,
              type: 'text',
              className: 'dsh-pc-context',
              value: context,
              maxLength: 500,
              placeholder: t('context.placeholder'),
              spellCheck: false,
              disabled: locked,
              onChange: (event) => {
                setContext(String(event.target.value || ''))
                setPresetNote('')
                setError('')
              },
            }),
            renderContextPresets(),
          ),
          error
            ? h(
                'div',
                { className: 'dsh-pc-error', role: 'alert' },
                h('span', { className: 'dsh-pc-errtext' }, error),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-pc-errretry',
                    onClick: retryFailed,
                    disabled: locked,
                  },
                  t('common.retry'),
                ),
              )
            : null,
          renderResult(),
        )
      }

      function renderBrief() {
        if (!brief) return null
        const review = brief.mode === 'review'
        const copied = copyState === 'done' || copyState === 'fallback'
        let status = ''
        if (copyState) status = t(`brief.${copyState === 'done' ? 'copied' : copyState === 'fallback' ? 'copyFallback' : 'copyFail'}`)
        let fillStatus = ''
        let fillTone
        if (fillState === 'filled') {
          fillStatus = t('brief.filled')
          fillTone = 'done'
        } else if (fillState === 'confirm') {
          fillStatus = t('brief.fillConfirm')
          fillTone = 'fallback'
        } else if (fillState === 'unavailable') {
          fillStatus = t(review ? 'brief.fillUnavailableReview' : 'brief.fillUnavailable')
          fillTone = 'fail'
        } else if (fillState === 'fail') {
          fillStatus = t(review ? 'brief.fillFailReview' : 'brief.fillFail')
          fillTone = 'fail'
        }
        return h(
          React.Fragment,
          null,
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-pc-back',
              onClick: goBack,
            },
            '← ',
            t('action.back'),
          ),
          h(
            'div',
            { className: 'dsh-pc-briefhead' },
            h('h3', null, t(review ? 'brief.headingReview' : 'brief.heading')),
            h('p', { className: 'dsh-pc-briefintro' }, t('brief.intro')),
          ),
          h(
            'div',
            { className: 'dsh-pc-briefcontrols' },
            h(
              'div',
              { className: 'dsh-pc-briefrow' },
              h('span', { className: 'dsh-pc-label' }, t('level.label')),
              h(
                'div',
                { className: 'dsh-pc-seg', role: 'group', 'aria-label': t('level.label') },
                LEVELS.map((id) =>
                  h(
                    'button',
                    {
                      key: id,
                      type: 'button',
                      'aria-pressed': level === id,
                      title: t(`level.${id}Hint`),
                      disabled: locked,
                      onClick: () => {
                        if (locked) return
                        setLevel(id)
                        setError('')
                      },
                    },
                    t(`level.${id}`),
                  ),
                ),
              ),
            ),
            h(
              'div',
              { className: 'dsh-pc-briefrow' },
              h('span', { className: 'dsh-pc-label' }, t('mode.label')),
              h(
                'div',
                {
                  className: 'dsh-pc-seg dsh-pc-seg-two',
                  role: 'group',
                  'aria-label': t('mode.label'),
                },
                MODES.map((id) =>
                  h(
                    'button',
                    {
                      key: id,
                      type: 'button',
                      'aria-pressed': mode === id,
                      title: t(`mode.${id}Hint`),
                      disabled: locked,
                      onClick: () => {
                        if (locked) return
                        setMode(id)
                        setPresetNote('')
                        setError('')
                      },
                    },
                    t(`mode.${id}`),
                  ),
                ),
              ),
            ),
            h(
              'div',
              { className: 'dsh-pc-briefrow dsh-pc-briefcontextrow' },
              h(
                'label',
                { className: 'dsh-pc-label', htmlFor: `${editorId}-brief-context` },
                t('brief.contextLabel'),
              ),
              h('input', {
                id: `${editorId}-brief-context`,
                type: 'text',
                className: 'dsh-pc-context dsh-pc-briefcontext',
                value: context,
                maxLength: 500,
                placeholder: t('brief.contextPlaceholder'),
                spellCheck: false,
                disabled: locked,
                onChange: (event) => {
                  setContext(String(event.target.value || ''))
                  setPresetNote('')
                  setError('')
                },
              }),
              renderContextPresets(),
            ),
            h(
              'div',
              { className: 'dsh-pc-briefrefresh' },
              h(
                'p',
                {
                  className: 'dsh-pc-briefhint',
                  'data-dirty': briefDirty ? 'true' : undefined,
                  role: 'status',
                  'aria-live': 'polite',
                },
                briefDirty ? t('brief.dirty') : t('brief.controlsHint'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-pc-btn dsh-pc-refreshbtn',
                  disabled: locked || !briefDirty,
                  onClick: refreshBrief,
                },
                busy === 'brief'
                  ? t('brief.refreshing')
                  : t(mode === 'review' ? 'brief.refreshReview' : 'brief.refresh'),
              ),
            ),
          ),
          h(
            'div',
            { className: 'dsh-pc-warning' },
            h('span', { className: 'dsh-pc-warnmark', 'aria-hidden': true }, '!'),
            h('span', null, t(review ? 'brief.warningReview' : 'brief.warning')),
          ),
          h('textarea', {
            ref: promptRef,
            className: 'dsh-pc-prompt',
            value: brief.prompt,
            readOnly: true,
            rows: 12,
            spellCheck: false,
            'aria-label': t(review ? 'brief.headingReview' : 'brief.heading'),
            onFocus: (event) => {
              // A single click should not leave the caret in the middle of a
              // read-only prompt. Selection is what makes the keyboard fallback
              // work after the clipboard API is blocked.
              try {
                event.target.select()
              } catch {
                /* selection is optional */
              }
            },
          }),
          h(
            'p',
            {
              className: 'dsh-pc-copystatus',
              'data-state': copyState || undefined,
              role: 'status',
              'aria-live': 'polite',
            },
            status,
          ),
          fillStatus
            ? h(
                'p',
                {
                  className: 'dsh-pc-copystatus',
                  'data-state': fillTone,
                  role: 'status',
                  'aria-live': 'polite',
                },
                fillStatus,
              )
            : null,
        )
      }

      let footer
      if (view === 'brief') {
        const review = brief && brief.mode === 'review'
        const copied = copyState === 'done' || copyState === 'fallback'
        const confirmingFill = fillState === 'confirm' && draftHasText
        let fillLabel = canFill ? (onClose ? t('action.fillAndClose') : t('action.fill')) : t('action.fill')
        if (confirmingFill) fillLabel = t('action.replaceDraft')
        else if (fillState === 'filled') fillLabel = t('action.fillAgain')
        footer = h(
          React.Fragment,
          null,
          error
            ? h(
                'div',
                { className: 'dsh-pc-error', role: 'alert', style: { flexBasis: '100%', marginTop: 0 } },
                h('span', { className: 'dsh-pc-errtext' }, error),
                h(
                  'button',
                  { type: 'button', className: 'dsh-pc-errretry', onClick: retryFailed, disabled: locked },
                  t('common.retry'),
                ),
              )
            : null,
          h('span', { className: 'dsh-pc-privacy' }, t('panel.privacy')),
          h(
            'div',
            { className: 'dsh-pc-actions' },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-pc-btn',
                onClick: goBack,
              },
              t('action.back'),
            ),
            h(
              'button',
              {
                type: 'button',
                ref: copyBtnRef,
                className: canFill ? 'dsh-pc-btn' : 'dsh-pc-btn primary',
                onClick: copyBrief,
                disabled: locked,
              },
              COPY_ICON,
              copied ? t('action.copyAgain') : t(review ? 'action.copyReview' : 'action.copy'),
            ),
            h(
              'button',
              {
                type: 'button',
                ref: fillBtnRef,
                className: canFill ? 'dsh-pc-btn primary' : 'dsh-pc-btn',
                onClick: fillIntoComposer,
                disabled: locked,
                title: canFill
                  ? undefined
                  : t(review ? 'brief.fillUnavailableReview' : 'brief.fillUnavailable'),
              },
              fillLabel,
            ),
          ),
        )
      } else {
        footer = h(
          React.Fragment,
          null,
          h('span', { className: 'dsh-pc-privacy' }, t('panel.privacy')),
          h(
            'div',
            { className: 'dsh-pc-actions' },
            analysis && !stale
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-pc-btn',
                    onClick: buildBrief,
                    disabled: locked || !text.trim() || overLimit,
                  },
                  busy === 'brief'
                    ? t('action.briefing')
                    : t(mode === 'review' ? 'action.briefReview' : 'action.brief'),
                )
              : null,
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-pc-btn primary',
                onClick: runCheck,
                disabled: locked || !text.trim() || overLimit,
              },
              busy === 'check' ? t('action.checking') : analysis ? t('action.recheck') : t('action.check'),
            ),
          ),
        )
      }

      return h(
        'div',
        {
          className: `dsh-pc-panel ${onClose ? 'dsh-pc-panel-modal' : 'dsh-pc-panel-page'}`,
          role: onClose ? 'dialog' : 'region',
          'aria-modal': onClose ? 'true' : undefined,
          'aria-labelledby': titleId,
          'data-dsh-pc-mode': onClose ? 'modal' : 'page',
          tabIndex: -1,
        },
        h(
          'div',
          { className: 'dsh-pc-head' },
          h(
            'div',
            { className: 'dsh-pc-brandline' },
            h(
              'span',
              { className: 'dsh-pc-seal', 'aria-hidden': true },
              React.cloneElement(GLYPH, { width: 20, height: 20 }),
            ),
            h(
              'div',
              { className: 'dsh-pc-heading' },
              h('div', { className: 'dsh-pc-eyebrow' }, t('panel.eyebrow')),
              h(
                'div',
                { className: 'dsh-pc-title-row' },
                h('h2', { id: titleId, className: 'dsh-pc-brand' }, t('panel.brand')),
                h('span', { className: 'dsh-pc-subtitle' }, t('panel.subtitle')),
              ),
            ),
          ),
          h('p', { className: 'dsh-pc-tagline' }, t('panel.intro')),
          h('p', { className: 'dsh-pc-tagline', style: { marginTop: '3px' } },
            h('span', { className: 'dsh-pc-boundary' }, t('panel.boundary')),
          ),
          onClose
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-pc-close',
                  'aria-label': t('common.close'),
                  onClick: onClose,
                },
                '×',
              )
            : null,
        ),
        h('div', { className: 'dsh-pc-body' }, view === 'brief' ? renderBrief() : renderCheckup()),
        h('div', { className: 'dsh-pc-foot' }, footer),
      )
    }

    /**
     * The composer button owns the top-layer modal. The panel is mounted for
     * the lifetime of this button even while hidden so closing and reopening
     * does not throw away a draft; `active` reruns the focus effect on reopen.
     */
    function CheckupLauncher(props) {
      const [open, setOpen] = React.useState(false)
      const triggerRef = React.useRef(null)
      const overlayRef = React.useRef(null)
      const close = React.useCallback(() => {
        // Move focus out of the dialog before hiding it. Otherwise the focused
        // editor becomes a descendant of an aria-hidden/display:none subtree
        // for one paint, which browsers (rightly) report as an a11y violation.
        if (triggerRef.current) triggerRef.current.focus()
        setOpen(false)
      }, [])

      React.useEffect(() => {
        if (!open) return undefined
        function onKeyDown(event) {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            close()
            return
          }
          if (event.key !== 'Tab') return
          const root = overlayRef.current
          if (!root) return
          const items = getTabbableElements(root)
          if (items.length === 0) {
            event.preventDefault()
            return
          }
          const active = document.activeElement
          const index = items.indexOf(active)
          const last = items.length - 1
          if (event.shiftKey) {
            if (index <= 0) {
              event.preventDefault()
              const target = items[focusWrapIndex(items.length, index, true)]
              if (target && typeof target.focus === 'function') target.focus()
            }
          } else if (index === -1 || index === last) {
            event.preventDefault()
            const target = items[focusWrapIndex(items.length, index, false)]
            if (target && typeof target.focus === 'function') target.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        return () => {
          document.removeEventListener('keydown', onKeyDown, true)
          document.body.style.overflow = previousOverflow
        }
      }, [open, close])

      const t = makeT(props)
      const modal = ReactDOM.createPortal(
        h(
          'div',
          {
            ref: overlayRef,
            className: 'dsh-pc-overlay',
            hidden: !open,
            'aria-hidden': open ? undefined : 'true',
            'data-dsh-pc-overlay': 'true',
            onMouseDown: (event) => {
              if (event.target === event.currentTarget) close()
            },
          },
          h(CheckupExperience, { ...props, mode: 'modal', active: open, onClose: close }),
        ),
        document.body,
      )

      return h(
        React.Fragment,
        null,
        h(
          'span',
          { className: 'dsh-pc-root' },
          h(
            'button',
            {
              type: 'button',
              ref: triggerRef,
              className: 'dsh-pc-trigger',
              title: t('button.title'),
              'aria-label': t('button.aria'),
              'aria-haspopup': 'dialog',
              'aria-expanded': open,
              onClick: () => {
                if (open) close()
                else setOpen(true)
              },
            },
            GLYPH,
            h('span', { className: 'dsh-pc-trigger-label' }, t('button.label')),
          ),
        ),
        modal,
      )
    }

    function CheckupPage(props) {
      return h(
        'div',
        { className: 'dsh-pc-page' },
        h(CheckupExperience, { ...props, mode: 'page', active: true }),
      )
    }

    function CheckupGlyph(props) {
      const size = Number(props && props.size) || 18
      return React.cloneElement(GLYPH, {
        width: size,
        height: size,
        style: {
          display: 'block',
          flex: 'none',
          color: props && props.active ? 'var(--dsw-alias-brand-primary)' : 'inherit',
        },
      })
    }

    /* ----------------------------------------------------------------- apply */

    function slotLabel(locale) {
      try {
        if (locale && typeof locale.bind === 'function') {
          const value = locale.bind(NS)('button.label')
          if (typeof value === 'string' && value && value !== 'button.label') return value
        }
      } catch {
        /* use the language fallback below */
      }
      let active = ''
      try {
        active = String(locale?.getLocale?.()?.active || '')
      } catch {
        active = ''
      }
      if (!active && typeof navigator !== 'undefined') active = String(navigator.language || '')
        return active.toLowerCase().startsWith('en') ? 'Plain speech' : '人话体检'
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.effect(() => insertStyles(), 'dsh-prose-checkup: styles')

        const locale = typeof ctx.get === 'function' ? ctx.get('locale') : undefined
        if (locale && typeof locale.register === 'function') {
          for (const [lang, dict] of Object.entries(DICTS)) {
            ctx.effect(() => {
              try {
                return locale.register(NS, lang, dict)
              } catch {
                return null
              }
            }, `dsh-prose-checkup: locale ${lang}`)
          }
        }

        const disposers = []
        const remember = (disposable) => {
          if (typeof disposable === 'function') disposers.push(disposable)
        }
        try {
          // Composer seat: the compact trigger that opens the top-layer dialog.
          remember(
            ctx.slots.inject('conversation.input.right', () =>
              ctx.slots.register(
                {
                  name: 'conversation.input.right',
                  id: 'dsh-prose-checkup',
                  order: 34,
                  label: () => slotLabel(locale),
                  locale: NS,
                },
                CheckupLauncher,
              ),
            ),
          )
          // The left-rail entry and the main page are one pair: selection uses
          // the same key, and selectPanel(id) rejects ids missing from `main`.
          remember(
            ctx.slots.inject('sidebar.panellist', () =>
              ctx.slots.register(
                {
                  name: 'sidebar.panellist',
                  id: PANEL_ID,
                  order: 20,
                  label: () => slotLabel(locale),
                },
                CheckupGlyph,
              ),
            ),
          )
          remember(
            ctx.slots.inject('main', () =>
              ctx.slots.register(
                {
                  name: 'main',
                  key: PANEL_ID,
                  locale: NS,
                },
                CheckupPage,
              ),
            ),
          )
        } catch (error) {
          for (const dispose of disposers.reverse()) {
            try {
              dispose()
            } catch {
              /* best-effort rollback of a partial registration */
            }
          }
          throw error
        }
        return () => {
          for (const dispose of disposers.reverse()) {
            try {
              dispose()
            } catch {
              /* the slot registry is already tearing down */
            }
          }
        }
      },
    }
  },
})
