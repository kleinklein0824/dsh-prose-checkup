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
    const NESTED = {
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
          "sample": "填入示例",
          "clear": "清空",
          "shortcut": "Ctrl / ⌘ + Enter 体检",
          "required": "先写点或贴点中文，再来体检。"
        },
        "level": {
          "label": "改写力度",
          "light": "轻修",
          "standard": "标准",
          "deep": "深改",
          "lightHint": "只动最明显的套话，保住原结构。",
          "standardHint": "删模板和空评价，重写机械句。",
          "deepHint": "可重搭结构，细节与边界一个都不能丢。"
        },
        "action": {
          "check": "体检这段文字",
          "recheck": "重新体检",
          "checking": "正在体检…",
          "brief": "带走改写单",
          "briefing": "正在生成…",
          "back": "返回体检",
          "copy": "复制改写单",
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
          "emptyGroup": "这一类没有命中。"
        },
        "group": {
          "template": "模板骨架",
          "hollow": "空评价与夸张",
          "degree": "程度词",
          "jargon": "行话",
          "evidence": "待核实的主张"
        },
        "finding": {
          "line": "第 {line} 行 · 第 {col} 列"
        },
        "brief": {
          "heading": "给 DeepSeek 的改写单",
          "intro": "它会带上这份体检、力度和原文。发出去之前，你可以先看一眼。",
          "warning": "原样保留：数字、条件、否定、引用、代码和链接。原文没有的数据，不补。",
          "copied": "已复制。回到会话输入框，粘贴并发给 DeepSeek。",
          "copyFallback": "浏览器没让写剪贴板。已选中全文，请按 Ctrl+C / ⌘C。",
          "copyFail": "复制失败，请手动选中文本复制。",
          "empty": "先回到体检页填一段文字。",
          "preparing": "正在整理改写单…",
          "filled": "已填入当前对话的输入框。可以继续编辑，再发送。",
          "fillConfirm": "输入框里已有草稿。再点一次「覆盖草稿并填入」会替换它。",
          "fillUnavailable": "当前没有可用的对话输入框。请从输入框旁打开「人话体检」，或先复制改写单。",
          "fillFail": "没能写入输入框，请先复制改写单。"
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
          "sample": "Use an example",
          "clear": "Clear",
          "shortcut": "Ctrl / ⌘ + Enter to check",
          "required": "Write or paste some Chinese text first."
        },
        "level": {
          "label": "Rewrite strength",
          "light": "Light",
          "standard": "Standard",
          "deep": "Deep",
          "lightHint": "Touch only the clearest filler and keep the structure.",
          "standardHint": "Remove templates and empty praise; rewrite mechanical sentences.",
          "deepHint": "Restructure freely, but keep every detail and boundary."
        },
        "action": {
          "check": "Check this text",
          "recheck": "Check again",
          "checking": "Checking…",
          "brief": "Build rewrite brief",
          "briefing": "Preparing…",
          "back": "Back to checkup",
          "copy": "Copy rewrite brief",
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
          "emptyGroup": "No matches in this group."
        },
        "group": {
          "template": "Template frame",
          "hollow": "Empty praise & hype",
          "degree": "Intensifiers",
          "jargon": "Jargon",
          "evidence": "Claims to verify"
        },
        "finding": {
          "line": "Line {line} · Col {col}"
        },
        "brief": {
          "heading": "Rewrite brief for DeepSeek",
          "intro": "It carries the checkup, the strength and the original text. Read it once before sending.",
          "warning": "Keep numbers, conditions, negations, quotations, code and links intact. Never invent missing data.",
          "copied": "Copied. Go back to the composer, paste, and send it to DeepSeek.",
          "copyFallback": "The browser blocked the clipboard. The full text is selected: press Ctrl+C / ⌘C.",
          "copyFail": "Copy failed. Select the text and copy it manually.",
          "empty": "Go back to the checkup and enter some text first.",
          "preparing": "Preparing the rewrite brief…",
          "filled": "Added to the current composer. You can keep editing before sending.",
          "fillConfirm": "The composer already has a draft. Click “Replace draft & put it in” once more to replace it.",
          "fillUnavailable": "There is no current composer on this screen. Open “Plain speech” beside the composer, or copy the brief first.",
          "fillFail": "Could not write to the composer. Copy the rewrite brief instead."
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

    async function callRpc(method, args) {
      try {
        const response = await fetch(RPC, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ method, args: args || {} }),
        })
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
      '.dsh-pc-seg button:focus-visible,.dsh-pc-ghost:focus-visible,.dsh-pc-back:focus-visible,.dsh-pc-errretry:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',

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
      '.dsh-pc-fieldhead{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px}',
      '.dsh-pc-label{font-size:12px;font-weight:650;letter-spacing:.03em;color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-count{font-size:11px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-editor{display:block;width:100%;min-height:126px;max-height:270px;resize:vertical;box-sizing:border-box;',
      'padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-2);',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:13.5px;line-height:1.7;outline:none;',
      'transition:border-color .15s ease,box-shadow .15s ease}',
      '.dsh-pc-editor::placeholder{color:var(--dsw-alias-label-secondary);opacity:.78}',
      '.dsh-pc-editor:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px var(--dsw-alias-brand-primary)}',
      '.dsh-pc-editor:disabled{opacity:.62;cursor:default}',
      '.dsh-pc-editorbar{display:flex;align-items:center;justify-content:space-between;gap:8px 12px;flex-wrap:wrap;margin-top:5px}',
      '.dsh-pc-shortcut{font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-editorlinks{display:flex;align-items:center;gap:12px;margin-left:auto}',
      '.dsh-pc-ghost{border:0;background:transparent;padding:2px 0;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11.5px;cursor:pointer;text-decoration:underline;text-decoration-color:var(--dsw-alias-border-l2);text-underline-offset:3px}',
      '.dsh-pc-ghost:hover{color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-ghost:disabled{opacity:.45;cursor:default;text-decoration:none}',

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

      '.dsh-pc-error{display:flex;align-items:flex-start;gap:10px;margin-top:13px;padding:8px 10px 8px 11px;border:1px solid var(--dsw-alias-border-l2);',
      'border-left:3px solid var(--dsw-alias-state-error-primary);border-radius:8px;background:var(--dsw-alias-bg-layer-2);',
      'color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.55}',
      '.dsh-pc-errtext{flex:1;min-width:0;word-break:break-word}',
      '.dsh-pc-errretry{flex:none;border:0;background:transparent;padding:0;color:var(--dsw-alias-label-primary);font:inherit;font-size:11.5px;',
      'text-decoration:underline;text-underline-offset:3px;cursor:pointer}',
      '.dsh-pc-errretry:disabled{opacity:.45;cursor:default}',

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
      '.dsh-pc-finding{position:relative;padding:10px 0 10px 12px;border-top:1px solid var(--dsw-alias-border-l2)}',
      '.dsh-pc-finding:first-child{border-top:0}',
      '.dsh-pc-finding::before{content:"";position:absolute;left:0;top:14px;bottom:14px;width:2px;border-radius:2px;background:var(--pc-group,#999);opacity:.76}',
      '.dsh-pc-finding[data-group="template"]{--pc-group:#A08466}',
      '.dsh-pc-finding[data-group="hollow"]{--pc-group:#D07B58}',
      '.dsh-pc-finding[data-group="jargon"]{--pc-group:#957CBB}',
      '.dsh-pc-finding[data-group="evidence"]{--pc-group:#4A91A0}',
      '.dsh-pc-finding[data-group="degree"]{--pc-group:#C19A44}',
      '.dsh-pc-fmeta{display:flex;align-items:center;gap:6px;font-size:10.8px;line-height:1.45;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-fgroup{font-weight:600;letter-spacing:.02em}',
      '.dsh-pc-floc{margin-left:auto;flex:none;font-size:10.5px;font-variant-numeric:tabular-nums}',
      '.dsh-pc-fmain{display:flex;align-items:baseline;flex-wrap:wrap;gap:3px 8px;margin-top:4px}',
      '.dsh-pc-match{display:inline;border:1px solid var(--dsw-alias-border-l2);border-radius:5px;background:var(--dsw-alias-bg-layer-2);',
      'color:var(--dsw-alias-label-primary);padding:1px 5px;font-size:12.4px;font-weight:650;line-height:1.55;word-break:break-word}',
      '.dsh-pc-ftitle{font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-fmsg{margin:5px 0 0;font-size:12.2px;line-height:1.66;color:var(--dsw-alias-label-secondary);word-break:break-word}',
      '.dsh-pc-protected,.dsh-pc-truncated{margin:8px 0 0;font-size:10.8px;line-height:1.55;color:var(--dsw-alias-label-secondary)}',
      '.dsh-pc-protected{padding-top:8px;border-top:1px dashed var(--dsw-alias-border-l2)}',
      '.dsh-pc-cleancard{margin-top:11px;padding:11px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
      '.dsh-pc-cleantitle{display:block;font-family:"Songti SC","STSong","Noto Serif SC","Source Han Serif SC",serif;font-size:17px;line-height:1.4;font-weight:700}',
      '.dsh-pc-stale{display:flex;align-items:flex-start;gap:8px;margin-top:13px;padding:9px 11px;border:1px dashed var(--dsw-alias-border-l1);',
      'border-radius:9px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}',
      '.dsh-pc-stalemark{width:6px;height:6px;border-radius:50%;flex:none;margin-top:6px;background:#C19A44}',

      '.dsh-pc-back{display:inline-flex;align-items:center;gap:4px;border:0;background:transparent;padding:0;margin:0 0 10px;color:var(--dsw-alias-label-secondary);',
      'font:inherit;font-size:11.5px;line-height:1.5;cursor:pointer}',
      '.dsh-pc-back:hover{color:var(--dsw-alias-label-primary)}',
      '.dsh-pc-briefhead h3{margin:0;font-family:"Songti SC","STSong","Noto Serif SC","Source Han Serif SC",serif;font-size:21px;line-height:1.35;font-weight:700;letter-spacing:.01em}',
      '.dsh-pc-briefintro{margin:3px 0 10px;font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary)}',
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
      '}',
      '@media (prefers-reduced-motion:reduce){.dsh-pc-trigger,.dsh-pc-editor,.dsh-pc-seg button,.dsh-pc-btn{transition:none}}',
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
      const [analysis, setAnalysis] = React.useState(null)
      const [checkedText, setCheckedText] = React.useState('')
      const [brief, setBrief] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [error, setError] = React.useState('')
      const [errorAction, setErrorAction] = React.useState('check')
      const [filter, setFilter] = React.useState('all')
      const [copyState, setCopyState] = React.useState('')
      const [fillState, setFillState] = React.useState('')

      const textareaRef = React.useRef(null)
      const promptRef = React.useRef(null)
      const copyBtnRef = React.useRef(null)
      const fillBtnRef = React.useRef(null)
      const confirmDraftRef = React.useRef(null)
      const seqRef = React.useRef(0)
      const editorId = React.useId()
      const titleId = React.useId()

      const stale = Boolean(analysis) && checkedText !== text
      const locked = busy !== ''
      const inputActions = props.inputActions
      const canFill = Boolean(inputActions && typeof inputActions.setDraft === 'function')
      const liveDraft = typeof props.liveDraft === 'string' ? props.liveDraft : ''
      const draftHasText = liveDraft.trim() !== ''

      React.useEffect(() => {
        if (!active) return undefined
        const timer = window.setTimeout(() => {
          if (view === 'brief' && canFill && fillBtnRef.current) fillBtnRef.current.focus()
          else if (view === 'brief' && copyBtnRef.current) copyBtnRef.current.focus()
          else if (view === 'checkup' && textareaRef.current) textareaRef.current.focus()
        }, 0)
        return () => window.clearTimeout(timer)
      }, [active, view, canFill])

      React.useEffect(() => {
        if (active) return
        setFillState('')
        confirmDraftRef.current = null
      }, [active])

      function handleTextChange(event) {
        setText(String(event.target.value || ''))
        setError('')
      }

      function fillSample() {
        if (locked) return
        seqRef.current += 1
        setText(SAMPLE_TEXT)
        setAnalysis(null)
        setCheckedText('')
        setFilter('all')
        setError('')
        setErrorAction('check')
        setView('checkup')
        setCopyState('')
        setFillState('')
        confirmDraftRef.current = null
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
        setFilter('all')
        setError('')
        setErrorAction('check')
        setView('checkup')
        setCopyState('')
        setFillState('')
        confirmDraftRef.current = null
        window.setTimeout(() => {
          if (textareaRef.current) textareaRef.current.focus()
        }, 0)
      }

      async function runCheck() {
        if (locked) return
        const requestText = text
        if (!requestText.trim()) {
          setError(t('editor.required'))
          setErrorAction('check')
          return
        }
        const seq = ++seqRef.current
        setBusy('check')
        setError('')
        try {
          const result = await callRpc('analyze', { text: requestText, level })
          if (seqRef.current !== seq) return
          if (!result || result.ok !== true) {
            setError(result?.offline ? t('common.offline') : result?.reason || t('common.error'))
            setErrorAction('check')
            return
          }
          setAnalysis(result)
          setCheckedText(requestText)
          setFilter('all')
          setView('checkup')
        } finally {
          if (seqRef.current === seq) setBusy('')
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
        if (analysis && checkedText !== requestText) {
          setError(t('result.stale'))
          setErrorAction('check')
          return
        }
        const seq = ++seqRef.current
        setBusy('brief')
        setError('')
        try {
          const result = await callRpc('brief', { text: requestText, level })
          if (seqRef.current !== seq) return
          if (!result || result.ok !== true || typeof result.prompt !== 'string') {
            setError(result?.offline ? t('common.offline') : result?.reason || t('common.error'))
            setErrorAction('brief')
            return
          }
          setBrief(result)
          setCopyState('')
          setFillState('')
          confirmDraftRef.current = null
          setView('brief')
        } finally {
          if (seqRef.current === seq) setBusy('')
        }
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
        setCopyState('')
        setFillState('')
        confirmDraftRef.current = null
        setView('checkup')
      }

      function retryFailed() {
        if (locked) return
        if (errorAction === 'brief') buildBrief()
        else runCheck()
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
        return h(
          'section',
          { className: 'dsh-pc-result', 'aria-label': t('result.heading', { n: analysis.total }) },
          h(
            'div',
            { className: 'dsh-pc-resulthead' },
            h('h3', { className: 'dsh-pc-resulttitle', role: 'status' }, t('result.heading', { n: analysis.total })),
            h('p', { className: 'dsh-pc-note' }, t('result.note')),
          ),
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
            ? h('p', { className: 'dsh-pc-note' }, t('result.emptyGroup'))
            : h(
                'ol',
                { className: 'dsh-pc-findings' },
                visible.map((finding, index) =>
                  h(
                    'li',
                    {
                      key: `${finding.id || index}-${finding.start}`,
                      className: 'dsh-pc-finding',
                      'data-group': finding.group,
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
                ),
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
        return h(
          React.Fragment,
          null,
          h(
            'div',
            { className: 'dsh-pc-fieldhead' },
            h('label', { className: 'dsh-pc-label', htmlFor: editorId }, t('editor.label')),
            h(
              'span',
              { className: 'dsh-pc-count' },
              t('editor.charCount', { n: text.length, max: MAX_TEXT }),
            ),
          ),
          h('textarea', {
            id: editorId,
            ref: textareaRef,
            className: 'dsh-pc-editor',
            value: text,
            rows: 6,
            maxLength: MAX_TEXT,
            placeholder: t('editor.placeholder'),
            spellCheck: false,
            disabled: locked,
            'aria-label': t('editor.label'),
            onChange: handleTextChange,
            onKeyDown: (event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault()
                if (!locked) runCheck()
              }
            },
          }),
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
            ),
          ),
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
          fillStatus = t('brief.fillUnavailable')
          fillTone = 'fail'
        } else if (fillState === 'fail') {
          fillStatus = t('brief.fillFail')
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
            h('h3', null, t('brief.heading')),
            h('p', { className: 'dsh-pc-briefintro' }, t('brief.intro')),
          ),
          h(
            'div',
            { className: 'dsh-pc-warning' },
            h('span', { className: 'dsh-pc-warnmark', 'aria-hidden': true }, '!'),
            h('span', null, t('brief.warning')),
          ),
          h('textarea', {
            ref: promptRef,
            className: 'dsh-pc-prompt',
            value: brief.prompt,
            readOnly: true,
            rows: 12,
            spellCheck: false,
            'aria-label': t('brief.heading'),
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
                className: 'dsh-pc-btn primary',
                onClick: copyBrief,
              },
              COPY_ICON,
              copied ? t('action.copyAgain') : t('action.copy'),
            ),
            h(
              'button',
              {
                type: 'button',
                ref: fillBtnRef,
                className: canFill ? 'dsh-pc-btn primary' : 'dsh-pc-btn',
                onClick: fillIntoComposer,
                title: canFill ? undefined : t('brief.fillUnavailable'),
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
                    disabled: locked || !text.trim(),
                  },
                  busy === 'brief' ? t('action.briefing') : t('action.brief'),
                )
              : null,
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-pc-btn primary',
                onClick: runCheck,
                disabled: locked || !text.trim(),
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
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          close()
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
      return active.toLowerCase().startsWith('en') ? 'Plain speech check' : '人话体检'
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
