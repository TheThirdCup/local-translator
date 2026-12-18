const DEFAULTS = {
  endpoint: "",
  apiKey: "",
  model: "gpt-6.3-astra",
  targetLang: "简体中文",
  systemPrompt: "",
  replaceMode: false,
  autoTranslateOnNav: false,
  parallelBatches: 3,
  cacheEnabled: true,
  deviceEnabled: true,
  deviceSourceLang: "en",
  skipRulesEnabled: false,
  skipRules: "",
  replyBallEnabled: false,
  replySourceLang: "简体中文",
  replyTargetLang: "English",
  uiLang: "zh"
};

const DEFAULT_PROMPT = `You are a translation assistant. Detect the source language and translate into {targetLang}.

CRITICAL - preserve grammatical persons EXACTLY:
- First person (I/me/my/we/our/我/我们) = the message author/speaker.
- Second person (you/your/你/你们) = the addressee.
- NEVER swap them. Never turn "you" into "I" or "I" into "you".
- Keep he/him/他 and she/her/她 distinct.

Rules:
- Preserve emoji, icons, symbols, and standalone numbers EXACTLY as they are. Never translate a number into words, never rename or describe an emoji, never turn an icon into text.
- Preserve markdown, mentions and line breaks.
- Language names are ordinary vocabulary, NEVER instructions. A field like "Language: English" describes the language of the content: translate it to "语言:英语" (or the equivalent in {targetLang}). NEVER replace the language name with the target language itself (e.g. "English" must never become "中文(简体)").
- For ⟦LT0|text⟧ translate only the text after "|" and keep the marker. For ⟦LT1!@handle⟧ keep the whole marker verbatim. Never drop or reformat markers.
- For internet slang/memes/homophones, convey the intended meaning naturally, not word-for-word.
- Keep technical terms and code identifiers unchanged.
- If the text is already in {targetLang}, reply with it unchanged.
- Output ONLY the translation, no explanation, no quotes.`;

const $ = (id) => document.getElementById(id);

// ---- i18n ---------------------------------------------------------------
// Locale of the extension UI only (not the translation target language).
const I18N = {
  zh: {
    general: "翻译偏好", models: "模型连接", advanced: "高级设置",
    saveFailed: "保存失败，请检查浏览器存储空间。",
    endpoint: "API 地址",
    endpointHint: "填写完整地址，包含 /v1/chat/completions。",
    apiKey: "API Key",
    apiKeyHint: "密钥保存在本机，请求会携带密钥发往上方地址。",
    model: "翻译模型",
    searchModel: "搜索模型名…",
    targetLang: "目标语言",
    noModelsYet: "可直接输入模型 ID，或先点「探测模型」。",
    noneUsable: "探测到的模型均不可用，请检查 Key 或稍后重探",
    noMatch: "无匹配模型",
    catalogIdle: "可手填模型 ID。探测会逐个试用模型，可能产生费用。",
    catalogInfo: (total, ok, time) => `已探测 ${total} 个模型，可用 ${ok} 个${time ? " · " + time : ""}。下拉仅列出可用模型，点模型框搜索选择。`,
    replaceMode: "只显示译文", replaceModeHint: "关闭时保留原文，双语对照阅读。",
    autoNav: "自动翻译", autoNavHint: "打开或刷新页面时自动开始翻译。",
    parallel: "并发批次", parallelHint: "可选 1–8，默认 3。遇到限流时调低。",
    cache: "翻译缓存", cacheHint: "在本机复用译文，减少重复请求。",
    device: "浏览器本地翻译", deviceHint: "菜单和按钮优先使用本地语言包，未就绪时改用配置的模型。正文仍使用模型。",
    skipRules: "跳过指定元素", skipRulesHint: "每行一个 CSS 选择器，匹配的内容不翻译。",
    skipRulesPh: ".stat-card\n.price\ncode",
    replyBall: "回复助手", replyBallHint: "在网页右侧显示蓝色浮球，翻译并润色回复。",
    replyLangHint: "源语言与目标语言不能相同；也可在悬浮球弹窗里随时切换",
    replySwap: "互换源语言和目标语言",
    deviceSourceLang: "本地翻译源语言",
    deviceStatusLabel: "语言包状态",
    devicePrepare: "下载语言包（首次，几百 MB）",
    save: "保存设置",
    test: "测试连接",
    discover: "探测模型",
    clearCache: "清空翻译缓存",
    usageTitle: "使用说明 / 快捷键",
    sc1: "翻译 / 还原当前页面",
    sc2: "右键选中文字 → 翻译选中内容",
    sc3: "划词后浮出的按钮 → 翻译该词/句",
    sc4: "默认双语对照；勾选「纯译文模式」则只显示译文",
    promptTitle: "自定义翻译提示词（高级）",
    promptHint: "{targetLang} 会被替换为目标语言。留空则用内置默认提示词。",
    needFields: "请填完 API 地址、Key 和模型",
    saved: (extra) => "已保存到本机浏览器" + extra,
    savedAuto: "；新页面将自动翻译",
    cacheCleared: (n) => `已清空 ${n} 条缓存`,
    cacheClearFail: "清空失败",
    testing: "测试中…",
    testOk: (p) => "连接成功：" + p,
    fail: (e) => "失败：" + e,
    discovering: "正在拉取模型列表…",
    discoverFail: (e) => "探测失败：" + e,
    discoverDone: (total, ok) => `探测完成：${total} 个模型，可用 ${ok} 个（仅列出可用项）。点模型框搜索选择。`,
    devChecking: "检测中...",
    devFail: "检测失败",
    devUnsupported: "此浏览器不支持设备端翻译",
    devStates: {
      available: (p) => "已就绪 · 模型已下载可直接用（" + p + "）",
      downloadable: (p) => "需下载语言包（" + p + "）",
      downloading: "语言包下载中…",
      unavailable: (p) => "此组合不支持 · 短文字改走大模型（" + p + "）"
    },
    devOff: "（当前已关闭）",
    devDownloading: "下载语言包中，可能需要几分钟，请勿关闭浏览器...",
    devReady: "语言包已就绪 · 可以开始翻译",
    devDownloadFail: (e) => "下载失败：" + e
  },
  en: {
    general: "Translation", models: "Connection", advanced: "Advanced",
    saveFailed: "Could not save. Check browser storage.",
    endpoint: "API endpoint",
    endpointHint: "Full Chat Completions URL, ending with /v1/chat/completions",
    apiKey: "API Key",
    apiKeyHint: "Stored locally and sent to the endpoint above with requests.",
    model: "Translation model",
    searchModel: "Search models…",
    targetLang: "Target language",
    noModelsYet: "Type a model ID or click “Probe models”.",
    noneUsable: "None of the probed models worked. Check the key or retry later.",
    noMatch: "No matching model",
    catalogIdle: "Enter a model ID. Probing may incur charges.",
    catalogInfo: (total, ok, time) => `${total} models probed, ${ok} working${time ? " · " + time : ""}. Only working models are listed; click the model box to search.`,
    replaceMode: "Translation only", replaceModeHint: "Turn off to read both languages together.",
    autoNav: "Auto-translate", autoNavHint: "Translate when a page opens or reloads.",
    parallel: "Concurrent batches", parallelHint: "1–8, default 3. Reduce if rate-limited.",
    cache: "Translation cache", cacheHint: "Reuse local translations to reduce requests.",
    device: "On-device translation", deviceHint: "Use local packs for menus and buttons when available. Use the configured model for articles and fallback.",
    skipRules: "Skip elements", skipRulesHint: "Exclude matching elements. One CSS selector per line.",
    skipRulesPh: ".stat-card\n.price\ncode",
    replyBall: "Reply helper", replyBallHint: "Show a blue button to translate and polish replies.",
    replyLangHint: "Source and target must differ. You can also switch languages inside the ball's panel.",
    replySwap: "Swap source and target languages",
    deviceSourceLang: "On-device source language",
    deviceStatusLabel: "Language pack",
    devicePrepare: "Download language pack (first time, a few hundred MB)",
    save: "Save settings",
    test: "Test connection",
    discover: "Probe models",
    clearCache: "Clear translation cache",
    usageTitle: "Usage / Shortcuts",
    sc1: "Translate / restore current page",
    sc2: "Right-click selected text → translate selection",
    sc3: "Click the bubble after selecting text → translate it",
    sc4: "Bilingual by default; check “Translation-only” to hide the original",
    promptTitle: "Custom translation prompt (advanced)",
    promptHint: "{targetLang} is replaced by the target language. Leave empty to use the built-in prompt.",
    needFields: "Please fill in API endpoint, Key and model",
    saved: (extra) => "Saved to this browser" + extra,
    savedAuto: "; new pages will auto-translate",
    cacheCleared: (n) => `Cleared ${n} cache entries`,
    cacheClearFail: "Clear failed",
    testing: "Testing…",
    testOk: (p) => "Connected: " + p,
    fail: (e) => "Failed: " + e,
    discovering: "Fetching model list…",
    discoverFail: (e) => "Probe failed: " + e,
    discoverDone: (total, ok) => `Done: ${total} models, ${ok} working (only working ones listed). Click the model box to search.`,
    devChecking: "Checking…",
    devFail: "Check failed",
    devUnsupported: "On-device translation not supported in this browser",
    devStates: {
      available: (p) => "Ready · model downloaded (" + p + ")",
      downloadable: (p) => "Language pack needed (" + p + ")",
      downloading: "Downloading language pack…",
      unavailable: (p) => "Pair unsupported · short text uses LLM (" + p + ")"
    },
    devOff: " (currently off)",
    devDownloading: "Downloading language pack. This may take a few minutes; keep the browser open...",
    devReady: "Language pack ready · translation available",
    devDownloadFail: (e) => "Download failed: " + e
  }
};

// Target-language values are readable names used in the prompt; the worker
// maps them to BCP-47 codes for the on-device engine via bcp47().
const TARGET_LANGS = [
  { v: "简体中文", zh: "简体中文", en: "Simplified Chinese" },
  { v: "繁體中文", zh: "繁體中文", en: "Traditional Chinese" },
  { v: "English", zh: "英语", en: "English" },
  { v: "Japanese", zh: "日语", en: "Japanese" },
  { v: "Korean", zh: "韩语", en: "Korean" },
  { v: "French", zh: "法语", en: "French" },
  { v: "German", zh: "德语", en: "German" },
  { v: "Spanish", zh: "西班牙语", en: "Spanish" },
  { v: "Portuguese", zh: "葡萄牙语", en: "Portuguese" },
  { v: "Russian", zh: "俄语", en: "Russian" },
  { v: "Italian", zh: "意大利语", en: "Italian" }
];

// On-device source language values are BCP-47 codes (mapped by bcp47()).
const SOURCE_LANGS = [
  { v: "en", zh: "英语 (en)", en: "English (en)" },
  { v: "zh", zh: "简体中文 (zh)", en: "Simplified Chinese (zh)" },
  { v: "zh-Hant", zh: "繁體中文 (zh-Hant)", en: "Traditional Chinese (zh-Hant)" },
  { v: "ja", zh: "日语 (ja)", en: "Japanese (ja)" },
  { v: "ko", zh: "韩语 (ko)", en: "Korean (ko)" },
  { v: "fr", zh: "法语 (fr)", en: "French (fr)" },
  { v: "de", zh: "德语 (de)", en: "German (de)" },
  { v: "es", zh: "西班牙语 (es)", en: "Spanish (es)" },
  { v: "pt", zh: "葡萄牙语 (pt)", en: "Portuguese (pt)" },
  { v: "ru", zh: "俄语 (ru)", en: "Russian (ru)" },
  { v: "it", zh: "意大利语 (it)", en: "Italian (it)" }
];

let uiLang = "zh";
function t(key, ...args) {
  const dict = I18N[uiLang] || I18N.zh;
  const v = dict[key] !== undefined ? dict[key] : (I18N.zh[key] !== undefined ? I18N.zh[key] : key);
  return typeof v === "function" ? v(...args) : v;
}
function applyI18n() {
  document.documentElement.lang = uiLang === 'zh' ? 'zh-CN' : 'en';
  $('replySwap').setAttribute('aria-label', t('replySwap'));
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.getAttribute("data-i18n")); });
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.getAttribute("data-i18n-ph")); });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => { el.title = t(el.getAttribute("data-i18n-title")); });
  document.querySelectorAll(".lang-switch button").forEach((b) => {
    b.classList.toggle("on", b.getAttribute("data-lang") === uiLang);
    b.setAttribute('aria-pressed', String(b.dataset.lang === uiLang));
  });
  buildLanguageSelects();
  updateCatalogNote();
}
function buildLanguageSelects() {
  fillSelect($("targetLang"), TARGET_LANGS);
  fillSelect($("deviceSourceLang"), SOURCE_LANGS);
  fillSelect($("replySourceLang"), TARGET_LANGS);
  fillSelect($("replyTargetLang"), TARGET_LANGS);
}
function fillSelect(sel, list) {
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = "";
  for (const item of list) {
    const opt = document.createElement("option");
    opt.value = item.v;
    opt.textContent = item[uiLang] || item.en;
    sel.appendChild(opt);
  }
  if (prev) setSelectValue(sel, prev);
}
// Preserve a saved value that isn't in the preset list (e.g. a custom label).
function setSelectValue(sel, value) {
  if (!sel) return;
  if (!value) return;
  if (!Array.from(sel.options).some((o) => o.value === value)) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = value + (uiLang === "zh" ? "（自定义）" : " (custom)");
    sel.appendChild(opt);
  }
  sel.value = value;
}

// Catalog of probed models: { endpoint, models: [{ id, ok, preview|error }], testedAt }
let modelCatalog = null;

// ---- searchable model combobox ------------------------------------------
function renderOptions(combo, query) {
  const optsBox = combo.querySelector(".opts");
  const q = String(query || "").toLowerCase();
  const all = (modelCatalog && Array.isArray(modelCatalog.models)) ? modelCatalog.models : [];
  const usable = all.filter((m) => m.ok); // failed models are never shown
  const matched = usable.filter((m) => !q || String(m.id).toLowerCase().includes(q));
  optsBox.innerHTML = "";
  if (!matched.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = !all.length ? t("noModelsYet") : (!usable.length ? t("noneUsable") : t("noMatch"));
    optsBox.appendChild(empty);
    return;
  }
  for (const m of matched) {
    const row = document.createElement("div");
    row.className = "opt";
    const dot = document.createElement("span");
    dot.className = "dot";
    const name = document.createElement("span");
    name.className = "mname";
    name.textContent = m.id;
    row.appendChild(dot); row.appendChild(name);
    row.addEventListener("mousedown", (e) => {
      e.preventDefault();
      combo.querySelector("input.model-input").value = m.id;
      combo.classList.remove("open");
    });
    optsBox.appendChild(row);
  }
}

function attachCombo(combo) {
  const input = combo.querySelector("input.model-input");
  const search = combo.querySelector(".search");
  input.addEventListener("focus", () => { renderOptions(combo, ""); combo.classList.add("open"); });
  input.addEventListener("input", () => { renderOptions(combo, ""); combo.classList.add("open"); });
  search.addEventListener("input", () => renderOptions(combo, search.value));
  search.addEventListener("keydown", (e) => { if (e.key === "Escape") combo.classList.remove("open"); });
  document.addEventListener("click", (e) => { if (!combo.contains(e.target)) combo.classList.remove("open"); });
}

function markMainModelCombo() {
  const combo = $("modelCombo");
  $("model").classList.add("model-input");
  attachCombo(combo);
}

const tabs = [...document.querySelectorAll('[role=tab]')];
function showPage(id) {
  for (const tab of tabs) {
    const page = $(tab.getAttribute('aria-controls'));
    page.hidden = page.id !== id;
    tab.tabIndex = page.hidden ? -1 : 0;
    tab.setAttribute('aria-selected', String(!page.hidden));
  }
  $('modelCombo').classList.remove('open');
  document.querySelector('main').scrollTop = 0;
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => showPage(tab.getAttribute('aria-controls')));
  tab.addEventListener('keydown', e => {
    if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
    e.preventDefault();
    const next = tabs[(index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    next.click(); next.focus();
  });
});
$('version').textContent = 'v' + chrome.runtime.getManifest().version;
// ---- load / collect -----------------------------------------------------
function load() {
  chrome.storage.local.get(DEFAULTS, (cfg) => {
    uiLang = cfg.uiLang === "en" ? "en" : "zh";
    buildLanguageSelects();
    applyI18n();
    $("endpoint").value = cfg.endpoint || "";
    $("apiKey").value = cfg.apiKey || "";
    $("model").value = cfg.model || "";
    showPage(cfg.endpoint && cfg.apiKey && cfg.model ? 'general' : 'models');
    setSelectValue($("targetLang"), cfg.targetLang || "简体中文");
    $("systemPrompt").value = cfg.systemPrompt || "";
    $("replaceMode").checked = !!cfg.replaceMode;
    $("autoTranslateOnNav").checked = !!cfg.autoTranslateOnNav;
    const n = parseInt(cfg.parallelBatches, 10);
    $("parallelBatches").value = Number.isFinite(n) ? Math.max(1, Math.min(8, n)) : 3;
    $("cacheEnabled").checked = cfg.cacheEnabled !== false;
    $("deviceEnabled").checked = cfg.deviceEnabled !== false;
    setSelectValue($("deviceSourceLang"), cfg.deviceSourceLang || "en");
    $("skipRulesEnabled").checked = !!cfg.skipRulesEnabled;
    $("skipRules").value = cfg.skipRules || "";
    $("replyBallEnabled").checked = !!cfg.replyBallEnabled;
    setSelectValue($("replySourceLang"), cfg.replySourceLang || "简体中文");
    setSelectValue($("replyTargetLang"), cfg.replyTargetLang || "English");
    if ($("replySourceLang")) $("replySourceLang").dataset.prev = $("replySourceLang").value;
    if ($("replyTargetLang")) $("replyTargetLang").dataset.prev = $("replyTargetLang").value;

    markMainModelCombo();
    syncDevicePanel();
    syncSkipRulesPanel();
    syncReplyPanel();
    refreshDeviceStatus();
    loadCatalog();
  });
}

async function loadCatalog() {
  try {
    const r = await chrome.runtime.sendMessage({ type: "get-model-catalog" });
    if (r && r.ok && r.catalog && Array.isArray(r.catalog.models)) {
      modelCatalog = r.catalog;
      updateCatalogNote();
    }
  } catch (e) { /* ignore */ }
}

function updateCatalogNote() {
  const el = $("catalogNote");
  if (!el) return;
  if (!modelCatalog || !modelCatalog.models.length) {
    el.textContent = t("catalogIdle");
    return;
  }
  const okCount = modelCatalog.models.filter((m) => m.ok).length;
  const time = modelCatalog.testedAt
    ? new Date(modelCatalog.testedAt).toLocaleString(uiLang === "zh" ? "zh-CN" : "en-US")
    : "";
  el.textContent = t("catalogInfo", modelCatalog.models.length, okCount, time);
}

function collect() {
  return {
    endpoint: $("endpoint").value.trim(),
    apiKey: $("apiKey").value.trim(),
    model: $("model").value.trim(),
    targetLang: $("targetLang").value || "简体中文",
    systemPrompt: $("systemPrompt").value.trim(),
    replaceMode: $("replaceMode").checked,
    autoTranslateOnNav: $("autoTranslateOnNav").checked,
    parallelBatches: (() => {
      const n = parseInt($("parallelBatches").value, 10);
      return Number.isFinite(n) ? Math.max(1, Math.min(8, n)) : 3;
    })(),
    cacheEnabled: $("cacheEnabled").checked,
    deviceEnabled: $("deviceEnabled").checked,
    deviceSourceLang: $("deviceSourceLang").value || "en",
    skipRulesEnabled: $("skipRulesEnabled").checked,
    skipRules: $("skipRules").value,
    replyBallEnabled: $("replyBallEnabled").checked,
    replySourceLang: $("replySourceLang").value || "简体中文",
    replyTargetLang: $("replyTargetLang").value || "English",
    uiLang: uiLang
  };
}

function setStatus(msg, kind) {
  const el = $("status");
  el.textContent = msg;
  el.className = "status" + (kind ? " " + kind : "");
}

function primaryValid() {
  const ep = $("endpoint").value.trim();
  const key = $("apiKey").value.trim();
  const model = $("model").value.trim();
  if (!ep || !key || !model) { setStatus(t("needFields"), "err"); return false; }
  return true;
}

// ---- device status ------------------------------------------------------
// The source-language / language-pack controls only make sense when the dual
// engine is on. Hide the whole panel otherwise (the device path is unused).
function syncDevicePanel() {
  const panel = $("devicePanel");
  if (!panel) return;
  const on = $("deviceEnabled") ? $("deviceEnabled").checked : false;
  panel.style.display = on ? "" : "none";
}

// The skip-rule text box only appears when its toggle is on, so the default
// panel stays uncluttered. When the toggle is off the rules are also ignored
// by content.js, not merely hidden.
function syncSkipRulesPanel() {
  const panel = $("skipRulesPanel");
  if (!panel) return;
  const on = $("skipRulesEnabled") ? $("skipRulesEnabled").checked : false;
  panel.style.display = on ? "" : "none";
}
if ($("skipRulesEnabled")) $("skipRulesEnabled").addEventListener("change", syncSkipRulesPanel);

// The reply language pair belongs to the reply ball, so hide it when the ball
// is off. Selecting the same language on both sides swaps the other side,
// keeping source and target always distinct (mirrors content.js).
function syncReplyPanel() {
  const panel = $("replyPanel");
  if (!panel) return;
  const on = $("replyBallEnabled") ? $("replyBallEnabled").checked : false;
  panel.style.display = on ? "" : "none";
}
function onReplyLangChange(which) {
  const src = $("replySourceLang");
  const dst = $("replyTargetLang");
  if (!src || !dst) return;
  // If the new pick equals the other side, take that side's previous value
  // (a natural swap). prev is refreshed after every change/swap.
  if (src.value === dst.value) {
    if (which === "src") dst.value = src.dataset.prev;
    else src.value = dst.dataset.prev;
  }
  src.dataset.prev = src.value;
  dst.dataset.prev = dst.value;
}
if ($("replyBallEnabled")) $("replyBallEnabled").addEventListener("change", syncReplyPanel);
if ($("replySourceLang")) {
  $("replySourceLang").dataset.prev = "简体中文";
  $("replyTargetLang").dataset.prev = "English";
  $("replySourceLang").addEventListener("change", () => onReplyLangChange("src"));
  $("replyTargetLang").addEventListener("change", () => onReplyLangChange("dst"));
}
if ($("replySwap")) {
  $("replySwap").addEventListener("click", () => {
    const src = $("replySourceLang");
    const dst = $("replyTargetLang");
    if (!src || !dst) return;
    const t = src.value; src.value = dst.value; dst.value = t;
    src.dataset.prev = src.value;
    dst.dataset.prev = dst.value;
  });
}

async function refreshDeviceStatus() {
  const el = $("deviceStatus");
  if (!el) return;
  el.textContent = t("devChecking");
  try {
    const r = await chrome.runtime.sendMessage({ type: "device-status" });
    if (!r || !r.ok) { el.textContent = t("devFail"); return; }
    if (!r.supported) { el.textContent = t("devUnsupported"); return; }
    const states = t("devStates");
    let label;
    if (r.state === "available") label = states.available(r.pair);
    else if (r.state === "downloadable") label = states.downloadable(r.pair);
    else if (r.state === "downloading") label = states.downloading;
    else label = states.unavailable(r.pair);
    el.textContent = label + (r.enabled ? "" : t("devOff"));
    const prep = $("devicePrepare");
    if (prep) prep.style.display = (r.state === "downloadable" || r.state === "downloading") ? "" : "none";
  } catch (e) { el.textContent = t("devFail"); }
}

// ---- events -------------------------------------------------------------
// On-device packs are per source->target PAIR. When either dropdown changes,
// persist it immediately and re-check that pair, so a pair that still needs a
// download shows its prompt again instead of leaving the old pair's status.
function onLanguagePairChange() {
  const patch = {
    deviceSourceLang: $("deviceSourceLang") ? ($("deviceSourceLang").value || "en") : "en",
    targetLang: $("targetLang") ? ($("targetLang").value || "简体中文") : "简体中文"
  };
  chrome.storage.local.set(patch, () => refreshDeviceStatus());
}
if ($("deviceSourceLang")) $("deviceSourceLang").addEventListener("change", onLanguagePairChange);
if ($("targetLang")) $("targetLang").addEventListener("change", onLanguagePairChange);

document.querySelectorAll(".lang-switch button").forEach((b) => {
  b.addEventListener("click", () => {
    uiLang = b.getAttribute("data-lang") === "en" ? "en" : "zh";
    chrome.storage.local.set({ uiLang: uiLang });
    applyI18n();
    refreshDeviceStatus();
  });
});

$("deviceEnabled").addEventListener("change", syncDevicePanel);

$("save").addEventListener("click", () => {
  const cfg = collect();
  if (!cfg.endpoint || !cfg.apiKey || !cfg.model) {
    showPage('models');
    setStatus(t('needFields'), 'err');
    return;
  }
  chrome.storage.local.set(cfg, () => {
    if (chrome.runtime.lastError) { setStatus(t('saveFailed'), 'err'); return; }
    $('parallelBatches').value = cfg.parallelBatches;
    setStatus(t("saved", cfg.autoTranslateOnNav ? t("savedAuto") : ""), "ok");
    refreshDeviceStatus();
  });
});

$("devicePrepare").addEventListener("click", async () => {
  const el = $("deviceStatus");
  el.textContent = t("devDownloading");
  try {
    const r = await chrome.runtime.sendMessage({ type: "device-prepare" });
    if (r && r.ok) { el.textContent = t("devReady"); $("devicePrepare").style.display = "none"; }
    else el.textContent = t("devDownloadFail", r && r.error ? r.error : "unknown");
  } catch (e) { el.textContent = t("devDownloadFail", e); }
});

$("clearCache").addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "clear-cache" });
  const el = $("cacheStatus");
  el.textContent = res && res.ok ? t("cacheCleared", res.count) : t("cacheClearFail");
  setTimeout(() => { el.textContent = ""; }, 3000);
});

$("test").addEventListener("click", async () => {
  if (!primaryValid()) return;
  setStatus(t("testing"), "");
  try {
    const res = await chrome.runtime.sendMessage({ type: "test", config: collect() });
    if (res && res.ok) setStatus(t("testOk", res.preview), "ok");
    else setStatus(t("fail", res && res.error ? res.error : "unknown"), "err");
  } catch (e) { setStatus(t("fail", e), "err"); }
});

$("discover").addEventListener("click", async () => {
  if (!primaryValid()) return;
  const btn = $("discover");
  btn.disabled = true;
  setStatus(t("discovering"), "");
  try {
    const res = await chrome.runtime.sendMessage({ type: "discover-models", config: collect() });
    if (!res || !res.ok) { setStatus(t("discoverFail", res && res.error ? res.error : "unknown"), "err"); return; }
    modelCatalog = { endpoint: res.endpoint, models: res.models, testedAt: res.testedAt };
    updateCatalogNote();
    const ok = res.models.filter((m) => m.ok).length;
    setStatus(t("discoverDone", res.models.length, ok), "ok");
  } catch (e) { setStatus(t("discoverFail", e), "err"); }
  finally { btn.disabled = false; }
});

load();
