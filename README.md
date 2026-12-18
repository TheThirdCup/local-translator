# Local Translator / 本地翻译扩展

**Webpage translation for Edge & Chrome. Your browser sends model requests directly to the endpoint you configure.**

> Edge / Chrome 网页翻译扩展。API Key 保存在本机，模型请求携带密钥和待译内容直连你配置的服务。

`v1.5.10` · MIT License · Manifest V3 · Edge / Chrome

[English](#english) · [中文](#中文) · [Changelog](CHANGELOG.md) / [更新日志](CHANGELOG.md)

---

<a id="english"></a>

## English

A local-only browser extension that translates webpages through **any OpenAI-compatible API endpoint you configure**. Requests go straight from your browser to that endpoint — no intermediate server, no key leakage, no telemetry. The UI itself supports English / 中文.

### Features

- **Private by design**: your API key is stored only in `chrome.storage.local` — never uploaded, never synced, never sent anywhere except the endpoint you set.
- **Zero layout damage (node-level translation)**: translates individual text nodes and writes the result back into the same node. **No DOM elements are removed or rebuilt** — number cards, search boxes, buttons, images and links keep their exact position and style. Closest you can get to the browser's own translation layout.
- **Two display modes**: bilingual (translation shown under the original) or translation-only (original replaced), switchable anytime.
- **Links & @mentions**: ordinary link text is translated and stays clickable; `@handle` and `#tag` are left untouched.
- **Continuous translation** (optional toggle): auto-translate when the tab navigates or reloads.
- **SPA re-render safe**: a `MutationObserver` re-applies translations if React/Vue rewrites a translated node back to the original or removes the inline span. Instant, from memory, with no new request.
- **Translate selection** via hover button, right-click menu, or `Alt+T` shortcut.
- **Configurable concurrency**: 1–8 batches (default 3). Faster with more, but more likely to hit rate limits; 3–5 recommended. Stops immediately on 429 or when you tap the stop button.
- **Translation cache** (on by default): identical text is translated once and cached locally. Isolated by endpoint + model + target language + system prompt, so changing any config starts a fresh cache. 2000-entry LRU; can be disabled or cleared in settings. Toast shows how many items came from cache.
- **Dual engine** (on by default, toggleable): short UI text (nav, buttons, footers) uses the browser's built-in on-device Translator API — free, offline, no rate limit, no API cost; body text uses your LLM for quality. Automatic fallback to the LLM when the on-device model isn't available. Language-pack status is queried **per language pair** via `availability()`, but the browser downloads one multilingual model **per target language** — so once `xx→zh` is downloaded, other sources into the same target usually work without re-downloading. Status reads *Ready (model downloaded)* / *Language pack needed* / *Pair unsupported (short text uses LLM)* and re-checks when you change the language dropdown. Toggle off to use the LLM for everything.
- **Reply helper ball** (optional toggle, off by default): a second blue ball appears below the translate ball. Click it to open a small panel, type text, hit Translate, and get a one-click Copy button. Handy for writing replies on GitHub, Discord, etc. Source and target languages are selectable (11 options, default Chinese → English) and can be swapped with one tap; they can never be the same. The pair is configurable both in the settings popup and inside the panel, and is independent of the page translation language. **AI polish**: the Copy row also has an "AI polish" button that rewrites the original and the translation together as a matched pair, so both improve while staying in one-to-one correspondence. The polished original is shown above the polished translation so you can see exactly what changed; Copy then copies the polished translation. Falls back to `execCommand` if the Clipboard API is unavailable. Closing the panel resets it to a fresh state.
- **Model discovery**: "Discover all available models" calls `/v1/models` on your endpoint, then probes each model with a tiny request. Only **verified working** models appear in the searchable dropdown; manual entry still works.
- **Language dropdowns** for target language and on-device source language — no more typos.
- **Attribute translation**: `placeholder`, `aria-label`, `alt`, `title` and the `value` of submit / button / reset inputs are translated too (search boxes, buttons, image tooltips). Text field values stay untouched since they are user data. Identifiers like `v1.5.0`, `2h` or `RTX 4090` are left alone. In bilingual mode attributes show the translation only, since an attribute value can't hold the inline span.
- **Custom skip selectors** (optional toggle): list CSS selectors to never translate, e.g. `.stat-card`, `.price`, `code`. Matching elements and all their text are left completely untouched, in both the text nodes and translated attributes — handy for dashboards, prices and jargon. Off by default; the input box appears only when the toggle is on, and turning it off immediately disables the rules.
- **Bilingual UI**: switch English / 中文 in the top-right of the settings panel; preference is stored locally.

> Trade-off: node-level translation has slightly less context than whole-paragraph translation, so some pronouns or word order may read less naturally. This is intentional, in exchange for rock-solid layout.

### Requirements

- Microsoft Edge or Google Chrome (Manifest V3).
- An **OpenAI-compatible API endpoint** and key — a relay/proxy service, OpenAI itself, or a self-hosted API. Any endpoint that accepts `/v1/chat/completions` works.
- The on-device engine additionally needs a browser build with the built-in Translator API (recent Edge / Chrome). Without it, everything simply uses your LLM.

### Installation (~1 minute, one time)

1. Open `edge://extensions` (or `chrome://extensions`).
2. Enable **Developer mode** (bottom-left / top-right).
3. Click **Load unpacked**.
4. Select this folder: `local-translator`.
5. Pin the extension to your toolbar (puzzle icon → pin).

### Configuration

1. Click the extension icon to open the settings panel.
2. Fill in:
   - **API endpoint**: full URL, e.g. `https://xxx/v1/chat/completions`
   - **API key**: your key for that endpoint
   - **Model**: e.g. `xxx` (or use "Discover all available models" to pick one)
   - **Target language** (dropdown): 简体中文 / English / 日本語 / …
   - **Translation-only mode** (checkbox): on = show translation only; off = bilingual
   - **Continuous translation** (checkbox, default off): auto-translate on navigation/reload
   - **Never translate selectors** (checkbox, default off): tick it and an input box appears; enter one CSS selector per line (e.g. `.stat-card`, `.price`, `code`). Those elements and their text are skipped entirely. Untick to hide the box and disable the rules.
3. Click **Test connection** — it should report success.
4. Click **Save settings**.

> Config lives only in the current browser profile. You'll re-enter it on another browser/device — intentional, for security. No cloud sync.

### Usage

| Action | Effect |
|---|---|
| Click the floating **T** button on the right edge | Translate the whole page |
| Click the button while it's spinning | Stop remaining work; **already-translated parts stay** (button turns orange **↩**) |
| Click the orange **↩** button | Restore the original text |
| `Alt` + `T` | Same as clicking the button |
| Right-click selected text → translate selection | Translate the selected words |
| Select text → click the floating "Translate" button | Translate the selection |
| Click the blue ball below the translate ball | Open the reply helper: pick source/target languages → type text → Translate → Copy |
| Extension icon → Test connection | Verify the endpoint / key / model |
| Extension icon → Discover all available models | Probe the endpoint and build a searchable model dropdown |

The floating button sits at the **vertical center of the right edge**: **T** when idle, a spinner while working, orange **↩** when done (click to restore). Translations appear under the original with an orange left border. In Chinese UI mode the button reads **译 / 原** instead — it follows the language switch in the settings panel.

**Starts from where you are**: clicking the button translates the currently visible area first, then continues to the bottom of the page, then back to the top. Scroll into the middle of an article and click — you'll see your content translated immediately.

**Continuous translation**: once enabled, navigating or reloading a tab auto-translates after ~1 second (slow pages retry silently). The same URL won't retrigger within 2.5 seconds.

**Stop anytime**: clicking while spinning stops the untranslated remainder, keeps what's done, and turns the button orange (click again to restore). Navigating away during translation stops automatically and clears the old page's translations. A request stuck for over 22 seconds is abandoned and retried.

### Privacy

- No hardcoded keys and no telemetry endpoints in the code — the only outbound request goes to the API you configure.
- Keys, settings and translations are never written to disk; they live in the browser's extension storage only.
- Review permissions on the extension details page: `storage` (settings), `scripting` (inject content scripts), `contextMenus` (right-click), `<all_urls>` (inject on all sites).

### File structure

| File | Purpose |
|---|---|
| `manifest.json` | Extension manifest (MV3) |
| `background.js` | API requests, model discovery, batching, cache, context menu |
| `content.js` | Text-node collection, translation injection, selection/right-click UI |
| `content.css` | Translation styles |
| `icons/` | Extension icons (16 / 48 / 128) |
| `popup.html` / `popup.js` | Settings panel |
| `CHANGELOG.md` | Version history / release notes |
| `test-collect.js` | Dependency-free collector regression test (`node test-collect.js`) |

### Advanced tuning

In `content.js` (top):
- `BATCH_SIZE = 16` — text nodes per batch (larger = fewer/faster batches, bigger payload).
- `BATCH_DELAY_MS = 250` — delay between batches; 429s are backed off in the background, so keep this small.
- `MIN_LEN = 5` — ignore text shorter than 5 characters.

In `background.js`:
- Request timeout `22000` (22s) — abandon and retry a stuck batch.
- Single-item fallback concurrency `4`.

### FAQ

- **Translation fails / partially fails**: run **Test connection** first. A 429 means an account-level rate limit on your endpoint — the extension stops the page and shows the reset time; already-translated parts stay. Wait and retry, or switch model/endpoint.
- **Hitting rate limits too often**: increase `BATCH_DELAY_MS` (e.g. 2000) or lower `BATCH_SIZE` (e.g. 8).
- **Some pages won't translate**: browser internal pages (`edge://`), the web store, and PDF viewers disallow injection — normal browser restriction.
- **Translation breaks layout**: complex dashboards are handled by drilling into inner labels instead of translating the whole container, and pure-number nodes are never sent to the model. If a specific site misbehaves, please open an issue with the URL.

### License

MIT — see [LICENSE](LICENSE).

---

<a id="中文"></a>

## 中文

一个纯本地的 Edge / Chrome 网页翻译扩展。特点：

- **Key 只存你本机浏览器**（`chrome.storage.local`），不上传、不同步、不经过任何第三方服务器
- 翻译请求从浏览器**直连你配置的 API 地址**（任意 OpenAI 兼容接口），没有人能看到你的 key
- 代码完全开源可审计——就在这个文件夹里，想改随时改
- **界面多语言**（v1.5.0）：配置面板右上角可切换 **中文 / English**，覆盖所有标签、提示与按钮；偏好存本机，重开面板保持。只影响扩展界面，不影响翻译本身
- 两种显示模式：**双语对照**（原文后紧跟译文）或 **纯译文**（直接替换原文，不留原文），可随时切换
- **逐节点翻译，排版零破坏**（v1.1.0 架构重写）：翻译对象是网页里的**单个文本节点**，译文直接写回原节点，**不删除、不重建任何 DOM 元素**。数字卡片、搜索框、按钮、图片、链接的位置和样式全部原样保留——这是最接近浏览器自带翻译排版效果的做法
- **链接与 @ 提及**：普通链接文字正常翻译且保持可点击；`@handle`、`#tag` 原样保留
- **持续翻译模式（可选开关）**：开启后，当前标签页跳到新页面、或刷新时会自动开始翻译；关闭就恢复手动点球
- **兼容 SPA 重渲染**（v1.5.5）：React / Vue 把译文改回原文、或删掉插入的译文字段时，`MutationObserver` 会从内存中的译文立即重新应用，不发新请求
- 支持划词、右键、快捷键翻译
- **并发可配置**（v1.1.2）：设置面板里可调「并发数量」，1–8、默认 3。批次从串行改成多批同时进行，节点多时明显更快；数值越大越快但越容易撞限流，建议 3–5。遇到限流或点球停止会立即停，不会多翻
- **翻译缓存**（v1.2.0，默认开）：相同文字只翻一次，结果存在本机；导航菜单、页脚、重复翻译同一页面都直接命中，不再发请求。缓存按「接口 + 模型 + 目标语言 + 提示词」隔离——换任何一个配置就会用新缓存，不会串味。设置面板可关闭缓存，也可点「清空翻译缓存」手动清理（最多 2000 条，超出自动淘汰最旧的）。翻译完成的 toast 会显示「N 处走缓存」
- **双引擎**（v1.3.0，默认开，带开关）：导航、按钮、页脚等**短 UI 文字**走浏览器内置的设备端翻译模型（免费、离线、不限流、不耗 API）；**正文长句**仍走你配置的大模型（保上下文和质量）。设备端模型未下载/不可用时，所有文字自动回退大模型，不影响使用。**语言包状态按「源语言 → 目标语言」语言对查询**（浏览器 `availability()` 的粒度），但底层下载的是**按目标语言打包的多语言模型**——一个「翻译成中文」的模型就覆盖 en/ja/ko 等多个源语言，所以下过一次后，同一目标语言下换源语言通常直接可用，不会重复下载几百 MB。状态栏会显示「已就绪 · 模型已下载可直接用」/「需下载语言包」/「此组合不支持 · 短文字改走大模型」三种情况，切换语言下拉时自动重新检测。首次若提示需下载，在设置面板点「下载语言包」即可；若显示「不可用」则自动全程走大模型。toast 会显示「N 处本地翻译」。关掉开关则完全退回纯大模型模式
- **可用模型探测**：点配置面板的「**探测全部可用模型**」，扩展会调用该接口的 `/v1/models` 拉取全部模型，再并发逐个用极短请求实测，只把**实测可用的模型**存成本机列表。之后点模型输入框即可**搜索选择**（下拉仅列出可用项，失败模型不展示）；也仍可手动填写任意模型名
- **语言下拉选择**（v1.5.0）：**目标语言**和**本地翻译源语言**都改成下拉列表（含常用语言及对应代码），避免手填出错；源语言用于双引擎的本地端，目标语言用于大模型提示词
- **属性翻译**（v1.5.4）：`placeholder`、`aria-label`、`alt`、`title`，以及 submit / button / reset 类型 input 的 `value` 也会翻译（搜索框、按钮、图片提示等）；文本输入框的 `value` 是用户数据，保持不变。`v1.5.0`、`2h`、`RTX 4090` 这类标识符保持原样。双语模式下属性只显示译文，因为属性值里放不下行内 span
- **免翻选择器**（v1.5.6，可选开关）：自己列出不想翻译的 CSS 选择器，如 `.stat-card`、`.price`、`code`。命中的元素及其文字完全不翻译，文本和已翻译的属性都跳过——适合仪表板、价格、专业术语。默认关闭；勾选开关才出现输入框，取消勾选立即隐藏并停用规则
- **回复助手悬浮球**（v1.5.7，可选开关，默认关）：开启后，右侧翻译球下方多出一个蓝色球。点它弹出小窗，输入文字点翻译得到译文，下方有复制按钮，方便贴到 GitHub、Discord 等地方写回复。源语言和目标语言可自选（11 种，默认中文 → 英文），一键互换，且两者永远不能相同；语言可在设置面板和弹窗里随时切换，与页面翻译目标语言互不干扰。**AI 润色**：复制按钮旁有「AI 润色」，会把原文和译文作为一对一起润色，保持一一对应、风格统一；润色后的原文显示在译文上方，方便看出改了什么，复制按钮复制润色后的译文。关闭弹窗会清空内容，下次打开是初始状态；剪贴板 API 不可用时自动回退
- 说明：逐节点模式下单句上下文比整段略碎，个别指代/语序翻译可能不如整段自然，但换来的是排版稳定；这是有意取舍
- 说明：模型探测会向接口发送每个模型一次极短请求（约 1 个词），用量极小；结果缓存在本机，模型变动后重新探测即可

### 准备条件

- Microsoft Edge 或 Google Chrome（Manifest V3）
- 一个 **OpenAI 兼容的 API 地址和 Key**——中转站、OpenAI 官方、或自建 API 都行；只要接受 `/v1/chat/completions` 格式即可
- 设备端引擎另需浏览器支持内置 Translator API（较新的 Edge / Chrome）；不支持时自动全量走大模型，不影响使用

### 安装（一次性，约 1 分钟）

1. 打开 Edge，地址栏输入 `edge://extensions` 回车
2. 左下角打开 **开发者模式**（Developer mode）
3. 点 **加载解压缩的扩展程序**（Load unpacked）
4. 选择这个文件夹：`local-translator`
5. 扩展出现在列表里，把它**固定到工具栏**（点拼图图标 → 图钉）

> Chrome 同理：`chrome://extensions` → 开发者模式 → 加载已解压的扩展程序。

### 配置

1. 点工具栏的扩展图标，打开配置面板
2. 填入：
   - **API 地址**：完整地址，如 `https://xxx/v1/chat/completions`
   - **API Key**：该接口对应的 key
   - **模型**：如 `xxx`（也可点「探测全部可用模型」从列表里选）
   - **目标语言**（下拉选）：如 `简体中文` / English / 日本語 …
   - **纯译文模式**（勾选框）：勾选 = 只显示译文、不留原文；不勾选 = 双语对照
   - **持续翻译模式**（勾选框，默认关）：勾选后，本页面跳转或刷新时自动翻译新内容
   - **免翻选择器**（勾选框，默认关）：勾选后出现输入框，每行填一个 CSS 选择器（如 `.stat-card`、`.price`、`code`），命中的元素及其文字一律不翻；取消勾选即隐藏并停用
   - **回复助手悬浮球**（勾选框，默认关）：勾选后出现语言对（源/目标下拉 + 互换按钮，默认中文 → 英文，两者不能相同），翻译球下方多出一个蓝色球，点它输入文字点翻译得到译文，可一键复制，方便写外语回复
3. 点 **测试连接**，显示"连接成功"就对了
4. 点 **保存设置**

> 配置只在当前浏览器本机。换浏览器/设备需重新填一次——这是为了安全，故意不做云同步。

### 使用

| 操作 | 效果 |
|---|---|
| **点网页右侧中间的悬浮球「译」** | 翻译整个网页 |
| **翻译中转圈时点球** | 停止剩余翻译，**已翻好的部分保留**（球变橙色「原」） |
| **翻好后球变橙色「原」，再点一下** | 还原原文 |
| `Alt` + `T` | 同上（快捷键，可不用） |
| 右键选中文字 → 翻译选中内容 | 翻译选中的词句 |
| 划词后点浮出的「翻译」按钮 | 翻译选中内容 |
| 点翻译球下方的蓝色球 | 打开回复助手：选源/目标语言 → 输入文字 → 翻译 → 复制 |
| 点扩展图标 → 测试连接 | 验证 API 地址 / Key / 模型是否可用 |
| 点扩展图标 → 探测全部可用模型 | 拉取该接口全部模型并逐个实测，生成可搜索的下拉列表 |

悬浮球固定在屏幕**右侧正中**：平时显示「译」，翻译中转圈，翻好变橙色「原」，点它还原。译文显示在原文下方（橙色左边框）。

**从当前位置开始翻译**：点球时不是死板地从页面顶部翻起，而是从你**当前屏幕看到的区域**开始——先翻当前可见内容，再往下翻到页尾，最后回到顶部把上面的也翻完。滚到文章中段再点球，立刻就能看到眼前的内容被翻译。

**持续翻译模式**：在配置面板勾选后，当前标签页跳到别的页面、或刷新页面时，约 1 秒后会自动开始翻译（慢页面会静默重试几次）。同一个 URL 2.5 秒内不会重复触发。关闭开关就回到手动模式，不再自动翻译。

**随时可停止翻译**：转圈时点一下球就停止剩余未翻的部分，**已翻好的译文会保留**，球变成橙色「原」（再点才还原原文）。翻译途中点了链接/跳到别的页面会自动停并清掉旧页译文；单个请求卡住超过 22 秒会自动放弃并重试，不会一直转。

### 隐私说明

- 扩展代码里**没有任何硬编码的 key 或外部上报地址**，唯一的对外请求就是你配置的 API 地址
- Key、配置、译文都不写入磁盘文件，只存在浏览器的扩展存储区
- 可以在扩展详情页点「详细信息」查看它申请的权限：`storage`（存配置）、`scripting`（注入页面）、`contextMenus`（右键菜单）、`<all_urls>`（在所有网站注入内容脚本）

### 文件结构

| 文件 | 作用 |
|---|---|
| `manifest.json` | 扩展清单（MV3） |
| `background.js` | 翻译请求、模型探测、批量处理、人称保护、缓存、右键菜单 |
| `content.js` | 页面内抓段落、插入译文、划词/右键交互 |
| `content.css` | 译文样式 |
| `icons/` | 扩展图标（16 / 48 / 128） |
| `popup.html` / `popup.js` | 配置面板 |
| `CHANGELOG.md` | 版本历史与每次迭代的改动 |
| `test-collect.js` | 零依赖的收集器回归测试（`node test-collect.js`） |

### 可调参数（进阶）

在 `content.js` 顶部：
- `BATCH_SIZE = 16`：每批翻译的段落数（越大批次数越少、越快，但单批 payload 更大）
- `BATCH_DELAY_MS = 250`：批次间隔（毫秒）；429 由后台退避兜底，不用设太大
- `MIN_LEN = 5`：忽略短于 5 字的段落（按钮、标签）

在 `background.js` 里：
- 请求超时 `22000`（22 秒）：卡住就放弃并重试整批
- 逐条兜底并发上限 `4`：批量失败时并行补翻的条数

### 常见问题

- **翻译失败/部分失败**：先点扩展图标的"测试连接"验证 API 是否通；若报 429 是接口账号级限流，扩展会停止整页翻译并提示重置时间（如"17:02:23 重置"），已翻的部分保留——等到点再翻，或换一个模型/接口
- **触发限流太频繁**：把 `BATCH_DELAY_MS` 调大（如 2000）或把 `BATCH_SIZE` 调小（如 8）可降低请求频率
- **某些网页翻不了**：浏览器内部页（`edge://`）、应用商店页、PDF 阅读器不允许扩展注入，属正常限制
- **排版问题**：复杂仪表板已按"下钻到内部标签、纯数字节点不送模型"处理；若某个具体网站排版异常，欢迎带网址提 issue

### 协议

MIT —— 见 [LICENSE](LICENSE)。
