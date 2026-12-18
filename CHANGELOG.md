# Changelog / 更新日志

All notable changes to this project are documented here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

本项目所有重要改动均记录于此，格式参考 [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)。按版本倒序排列 / Versions are listed newest first.

---

## [1.5.10] - Unreleased / 未发布

- Organize preferences, model setup and advanced options into tabs with dark mode and a persistent save button. 设置页分组，适配深色模式，保存按钮常驻。

- Separate floating controls, compact the language swap button, and default new configurations to `gpt-6.3-astra` without replacing saved choices. 浮球间距 10px，互换按钮 30px，保留已保存模型。

- Keep good translations on failed fallback, retry transient batch errors once, and discard late selection replies. 保留补译失败前的有效结果，短暂故障整批重试一次，划词只展示当前结果。
- Restore detached text before reuse, refresh the floating button, handle Japanese UI and repeated polishing. 修复节点复用、浮球状态、日文设备翻译及连续润色错配。

- Preserve source text in bilingual mode, keep inline spacing, and skip stale DOM writes. 双语模式保留原文，修复行内空格及动态页面回写。
- Invalidate stale reply and polish results on edit or language changes. 编辑内容或切换语言后清除过期结果，保留草稿。
- Handle Unicode letters and separate device/model caches. 放宽多语种文字采集，隔离设备语言和模型缓存。
- Avoid duplicate starts, report failures and keep timeouts through body reads. 防止重复启动、请求失败扩散和错误成功提示，超时覆盖正文。

## [1.5.9] - 2026-12-18

### Added / 新增

- The reply helper now supports selectable source and target languages (11 options, default Chinese → English). Both the settings popup and the on-page panel offer two dropdowns plus a swap button; picking the same language on both sides swaps the other one, so the pair can never be identical. The choice is stored locally and shared between the two UIs. The background `translate-reply` message carries both languages and applies an explicit "translate from X into Y" instruction.
- 回复助手现在支持自选源语言和目标语言（11 种，默认中文 → 英文）。设置面板和弹窗里都有两个下拉加一个互换按钮；选到相同语言时另一侧会自动交换，因此两者永远不相同。选择存本地，两处界面共享。后台新增 `translate-reply` 消息携带两种语言，并下发明确的"从 X 译到 Y"指令。
- Added an **AI polish** button beside Copy in the reply panel. One click polishes the original and the translation together as a matched pair (single numbered request), so both improve while staying in one-to-one correspondence and consistent in tone. The polished original is shown in a labelled block above the polished translation so you can see exactly what changed; Copy copies the polished translation. Disabled during the request, cancelled by the panel-reset token, and cleared with the panel.
- 复制按钮旁新增 **AI 润色** 按钮。点击后把原文和译文作为一对一起润色（单次编号请求），保持一一对应、语气统一；润色后的原文显示在译文上方并带标签，方便看出改了什么，复制按钮复制润色后的译文。请求期间按钮禁用，关闭弹窗时由 token 作废并清空。

### Changed / 变更

- Redesigned the reply panel: gradient header with icon and language hint, rounded input with a focus ring, a primary Translate button and a subtle Copy button, and the translation shown in a labelled card. Dark mode restyled to match.
- 重新设计回复弹窗：渐变头部带图标和语言提示、圆角输入框和聚焦描边、主色翻译按钮与浅色复制按钮、译文放进带标签的卡片；深色模式同步适配。

### Fixed / 修复

- Closing the reply panel now resets it to a fresh state: input, translation and copy button are cleared, so reopening never shows the previous content. Any in-flight translation is cancelled by a token so a late result can't refill the cleared panel.
- 关闭回复弹窗现在会重置为初始状态：清空输入、译文和复制按钮，再次打开不会残留上次内容。进行中的翻译通过 token 作废，迟到的结果无法回填到已清空的弹窗。
- The reply panel now always follows the current UI language. Opening it re-reads the saved language from storage and redraws every label, so switching the tool to English no longer leaves the panel in Chinese (the storage change event can be missed on an already-loaded page). The ball and panel icon also localize (文 / A).
- 回复弹窗现在始终跟随当前界面语言：打开时从本地存储重读语言并重绘所有文案，因此把工具切换成英文后弹窗不会再停留在中文（已加载的页面可能收不到存储变更事件）。悬浮球和弹窗图标也随语言切换（文 / A）。

---

## [1.5.8] - 2026-12-18

### Fixed / 修复

- The reply helper ball now actually appears when enabled. Its `display: none !important` base rule was overriding the inline `display: flex` set by the script, so the ball (and its popup) stayed hidden even with the toggle on. Visibility is now driven by a class, which wins the specificity battle; the copy-button row uses the same fix.
- 回复助手悬浮球现在开启后能正常出现。它的基础样式 `display: none !important` 之前盖掉了脚本设置的内联 `display: flex`，导致开关打开后球和弹窗仍然隐藏。现在显隐改由 class 控制，优先级正确；复制按钮行也做了同样修复。

---

## [1.5.7] - 2026-12-18

### Added / 新增

- Added an optional **reply helper ball** for Chinese to English. Tick "Reply helper ball" in settings (off by default) and a blue ball appears just below the main translate ball. Click it to open a small panel: type Chinese, hit Translate, and the English version appears below with a Copy button for pasting into GitHub, Discord or anywhere. The source is always Chinese and the target always English, independent of the page translation target language. Copy falls back to `execCommand` when the Clipboard API is blocked. Both balls follow the UI language switch.
- 新增可选的**回复助手悬浮球**（中译英）。在设置里勾选"回复助手悬浮球"（默认关），翻译球下方会出现一个蓝色球。点它弹出小窗：输入中文、点翻译，下方显示英文并带复制按钮，方便贴到 GitHub、Discord 等地方回复。源语言固定中文、目标固定英文，不受页面翻译目标语言影响。剪贴板 API 被拦时自动回退到 `execCommand`。两个球都跟随界面语言切换。

---

## [1.5.6] - 2026-12-17

### Added / 新增

- Added optional **never-translate selectors**. Tick "Never translate selectors" in the settings panel and a text box appears; enter one CSS selector per line (e.g. `.stat-card`, `.price`, `code`). Matching elements and all their text are skipped entirely, in both the text-node walker and the translated attributes. Invalid selectors are ignored so a typo can't break collection for the whole page. The toggle is off by default; unticking it hides the box and disables the rules immediately.
- 新增可选的**免翻选择器**。在设置面板勾选"免翻选择器"后出现输入框，每行填一个 CSS 选择器（如 `.stat-card`、`.price`、`code`）。命中的元素及其文字完全不翻译，文本节点和属性两条通道都会跳过；非法选择器会被忽略，写错也不会让整页收集失效。默认关闭，取消勾选即隐藏输入框并立即停用规则。
- `test-collect.js` now covers custom skip rules: `.stat-card` is collected with rules off and skipped with rules on. Verified the case fails when `effectiveSkip()` is removed.
- `test-collect.js` 新增自定义跳过规则用例：规则关闭时 `.stat-card` 会被收集，开启时被跳过。已验证删掉 `effectiveSkip()` 后该用例会 FAIL。

---

## [1.5.5] - 2026-12-16

### Added / 新增

- Added `test-collect.js`, a dependency-free regression test for the text-node collector. It runs the real `nodeOK()` / `collectNodes()` source from `content.js` against a mock DOM, asserting that `textarea` and contenteditable nodes holding `"secret"` are never collected while normal prose still is. Run it with `node test-collect.js`. This caught two real skip-list regressions during authoring.
- 新增 `test-collect.js`，一个零依赖的文本节点收集器回归测试。它把 `content.js` 里真实的 `nodeOK()` / `collectNodes()` 源码放到 mock DOM 上跑，断言 `textarea` 和 contenteditable 节点里的 `"secret"` 永远不会被收集，而正常正文仍会被收集。用 `node test-collect.js` 运行。编写过程中它成功抓到了两处真实的跳过规则回归。

### Fixed / 修复

- Translations now survive React/Vue re-renders on SPA pages. A `MutationObserver` watches text, attributes and injected spans; if a framework rewrites a translated node back to its original string or removes the inline span, the saved translation is re-applied from memory instantly with no new API call. Writes are idempotent, mutations are debounced, and a per-node retry cap prevents an endless fight with a framework that keeps reverting.
- React / Vue 等 SPA 重渲染不再冲掉译文。`MutationObserver` 监听文本、属性和插入的译文 span；框架把译文改回原文或删掉译文字段时，直接从内存中的译文重新应用，不发新请求。写入是幂等的，变更做了防抖，每个节点还有重试上限，避免和持续重渲染的框架死磕。

### Changed / 变更

- Each translated record now stores both the original and the translated text, so toggling back to the original stays instant and re-applying needs no refetch.
- 每条译文记录现在同时保存原文和译文，切回原文依旧瞬时，重新应用也无需重新请求。

---

## [1.5.4] - 2026-12-15

### Added / 新增

- The `value` of submit / button / reset inputs is now translated too. It is the visible label on those buttons, so an English "Sign in" becomes "登录" like any other UI text.
- submit / button / reset 类型 input 的 `value` 现在也会翻译。它是这些按钮的可见文字，所以英文 "Sign in" 会和其它 UI 文案一样变成 "登录"。

### Fixed / 修复

- Text field values are explicitly left alone. `value` on text / search / password inputs is user data, not UI text, so it never goes to the translator.
- 文本输入框的 `value` 明确跳过。text / search / password 等输入框的 `value` 是用户数据而不是界面文案，不会被送去翻译。

---

## [1.5.3] - 2026-12-15

### Added / 新增

- Element attributes are now translated too: `placeholder`, `aria-label`, `alt` and `title` (e.g. a search box's "Search..." or a button's "Close dialog"). They go through the same batch / cache / on-device pipeline and are restored on switching back.
- 元素属性现在也会翻译：`placeholder`、`aria-label`、`alt`、`title`（如搜索框的 "Search..."、按钮的 "Close dialog"）。它们走同一套批处理 / 缓存 / 设备端通道，切换还原时一并恢复。

### Fixed / 修复

- Version chips and badges are no longer sent to the model: `v1.5.0`, `2h`, `RTX 4090`, `HTTP 404`, `1080p` and similar letter+digit identifiers are skipped. These have a letter so the old "no words" check let them through.
- 版本号和徽章不再送模型：`v1.5.0`、`2h`、`RTX 4090`、`HTTP 404`、`1080p` 这类字母+数字标识符会被跳过。它们含字母，所以旧的「无单词」判断拦不住。
- Pure numeric date forms such as `12月14日` are left as data instead of being translated.
- `12月14日` 这类纯数字日期保持原样，不再送翻译。

> Note / 说明: attribute values are plain strings, so in bilingual mode they show the translation only (no inline span) — the same as translation-only mode.
> 注意：属性值是纯字符串，双语模式下只显示译文（无法插入行内 span），与纯译文模式一致。

## [1.5.2] - 2026-12-15

### Fixed / 修复

- Language-name fields such as `Language: English` (and bare names like `English`) are now resolved locally with the browser's `Intl.DisplayNames` instead of being sent to the model. They can no longer be mistaken for the target language and rendered as `中文(简体)`.
- `Language: English` 这类语言名字段（以及单独的 `English`）现在用浏览器内置 `Intl.DisplayNames` 在本地生成，不再送模型翻译，因此不会再被误当成目标语言而显示成「中文(简体)」。
- Hardened the default prompt in both `background.js` and `popup.js`: language names are vocabulary, never instructions.
- 两处默认提示词（`background.js` 与 `popup.js`）同步加固：语言名是词汇，不是指令。
- `bcp47()` now recognises native spellings such as `日本語` / `한국어`; cache lookup safely skips entries resolved locally.
- `bcp47()` 新增 `日本語` / `한국어` 等原生写法的识别；缓存查询会安全跳过本地已处理的条目。

## [1.5.1] - 2026-12-14

### Changed / 变更

- The on-page floating ball, selection bubble and toasts now follow the UI language: English shows `T` / `↩`, 中文 shows `译` / `原`.
- 页面内悬浮球、划词气泡与提示条跟随界面语言：英文显示 `T` / `↩`，中文显示 `译` / `原`。
- English README rewritten to match the current feature set; private endpoints and model names removed from all examples.
- 英文 README 重写以匹配当前功能；示例中移除了私有接口与模型名。

## [1.5.0] - 2026-12-14

First public release / 首次开源发布.

### Added / 新增

- Bilingual UI switch (English / 中文) in the settings panel; preference stored locally.
- 设置面板右上角可切换中英界面，偏好存在本机。
- Dropdowns for target language and on-device source language — no more typos.
- 目标语言与本地源语言改为下拉选择，避免手填出错。
- Model discovery: probe `/v1/models`, test each model with a tiny request, and list only verified working models in a searchable dropdown.
- 模型探测：拉取 `/v1/models` 并逐个用极短请求实测，可搜索的下拉只列实测可用的模型。
- All core features from the development builds: node-level translation, bilingual / translation-only modes, continuous translation, selection / right-click / `Alt+T`, configurable concurrency, translation cache, dual engine, and 429 handling.
- 开发期的全部核心功能：逐节点翻译、双语/纯译文、持续翻译、划词/右键/`Alt+T`、并发配置、翻译缓存、双引擎与限流处理。

## [1.3.0] - 2026-12 · pre-release

### Added / 新增

- Dual engine: short UI text goes to the browser's built-in on-device Translator (free, offline, no rate limit); body text goes to your LLM. Automatic fallback when the on-device model is unavailable.
- 双引擎：导航、按钮等短 UI 文字走浏览器内置的设备端翻译（免费、离线、不限流），正文走你配置的大模型；设备端不可用时自动回退。

## [1.2.0] - 2026-12 · pre-release

### Added / 新增

- Translation cache, on by default: identical text is translated once. 2000-entry LRU, isolated by endpoint + model + target language + system prompt.
- 翻译缓存，默认开启：相同文字只翻一次。最多 2000 条、超出淘汰最旧，按接口 + 模型 + 目标语言 + 提示词隔离。

## [1.1.2] - 2026-12 · pre-release

### Changed / 变更

- Configurable concurrency (1–8, default 3); batches are translated in parallel instead of serially.
- 并发数量可配置（1–8，默认 3）；批次由串行改为并行。

## [1.1.0] - 2026-12 · pre-release

### Changed / 变更

- Architecture rewrite to node-level translation: the result is written back into the original text node, with no DOM elements removed or rebuilt. Number cards, search boxes, buttons, images and links keep their exact layout.
- 架构重写为逐节点翻译：译文直接写回原文本节点，不删除、不重建任何 DOM 元素；数字卡片、搜索框、按钮、图片与链接的排版原样保留。

[1.5.3]: https://github.com/TheThirdCup/local-translator/commit/e972206
[1.5.2]: https://github.com/TheThirdCup/local-translator/commit/b90b9cf
[1.5.1]: https://github.com/TheThirdCup/local-translator/commit/83d06db
[1.5.0]: https://github.com/TheThirdCup/local-translator/commit/78a1db9
