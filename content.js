"use strict";

const LT_VERSION = chrome.runtime.getManifest?.().version || "1.5.10";
console.info("[Local Translator] content.js build " + LT_VERSION + " loaded");

// Runs in every page. Collects translatable TEXT NODES, asks the background
// worker to translate them, and writes each translation back into that exact
// node. NO element is ever removed or rebuilt, so the page's DOM, CSS, form
// controls, numbers and links keep their original structure and styling.

const BATCH_SIZE = 24;        // node-level units are smaller, so batch a few more
const MIN_LEN = 2;            // per-node: allow short words like "Edit"
const MAX_LEN = 1200;

// Languages offered by the reply helper. Values are the readable names used
// in the prompt (same set as the popup's target-language list); on-page labels
// follow the current UI language. Defaults to Chinese -> English.
const REPLY_LANGS = [
  { v: "简体中文", zh: "简体中文", en: "Chinese" },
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
let replySourceLang = "简体中文";
let replyTargetLang = "English";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- on-page UI strings (follow the popup's language switch) -------------
// The floating ball and selection bubble live in the page, not the popup, so
// they need their own tiny dictionary keyed off storage.local.uiLang.
const PAGE_I18N = {
  zh: {
    fabIdle: "译", fabTranslated: "原",
    fabIdleTitle: "点击翻译整个网页", fabTranslatedTitle: "已翻译 · 点击还原原文",
    bubble: "翻译", bubbleDone: "已翻译", bubbleRetry: "重试",
    fail: "失败：", unknown: "未知错误",
    stale: "扩展刚更新，请刷新页面后再翻译",
    noBlocks: "没有找到可翻译的段落",
    starting: (n) => `从当前位置开始翻译 ${n} 处...`,
    cacheNote: (n) => `，${n} 处走缓存`, deviceNote: (n) => `，${n} 处本地翻译`,
    rateLimitFallback: "接口限流",
    rateLimited: (msg, done, note) => `${msg}，已暂停（已翻 ${done} 处${note}）`,
    failed: (done, bad, note) => `完成 ${done} 处，${bad} 处失败${note}`,
    done: (n, note) => `翻译完成：${n} 处${note}`,
    stopped: "已停止，保留已翻译部分", restored: "已还原原文",
    replyFabTitle: "回复翻译助手",
    replyIcon: "文",
    replyTitle: "回复翻译助手",
    replyResultLabel: "译文",
    replyPlaceholder: "输入文字，点翻译得到译文…",
    replyTranslate: "翻译", replyTranslating: "翻译中…",
    replyCopy: "复制", replyCopied: "已复制", replyCopyFail: "复制失败，请手动选中",
    replyPolish: "AI 润色", replyPolishing: "润色中…", replyPolished: "已润色",
    replyPolishFail: "润色失败", replyPolishedSource: "润色后原文",
    replyEmpty: "请先输入文字",
    replyNeedConfig: "请先在扩展里填好 API 地址 / Key / 模型",
    replySwap: "互换源语言和目标语言"
  },
  en: {
    fabIdle: "T", fabTranslated: "↩",
    fabIdleTitle: "Click to translate the whole page", fabTranslatedTitle: "Translated · click to restore original",
    bubble: "Translate", bubbleDone: "Done", bubbleRetry: "Retry",
    fail: "Error: ", unknown: "Unknown error",
    stale: "Extension just updated — reload the page to translate",
    noBlocks: "No translatable text found",
    starting: (n) => `Translating ${n} blocks from here...`,
    cacheNote: (n) => `, ${n} from cache`, deviceNote: (n) => `, ${n} on-device`,
    rateLimitFallback: "Endpoint rate limit",
    rateLimited: (msg, done, note) => `${msg}, paused (${done} done${note})`,
    failed: (done, bad, note) => `${done} done, ${bad} failed${note}`,
    done: (n, note) => `Translated ${n} blocks${note}`,
    stopped: "Stopped, translated parts kept", restored: "Original restored",
    replyFabTitle: "Reply translator",
    replyIcon: "A",
    replyTitle: "Reply translator",
    replyResultLabel: "Translation",
    replyPlaceholder: "Type text, hit Translate to get a translation…",
    replyTranslate: "Translate", replyTranslating: "Translating…",
    replyCopy: "Copy", replyCopied: "Copied", replyCopyFail: "Copy failed, please select manually",
    replyPolish: "AI polish", replyPolishing: "Polishing…", replyPolished: "Polished",
    replyPolishFail: "Polish failed", replyPolishedSource: "Polished original",
    replyEmpty: "Type some text first",
    replyNeedConfig: "Please set API endpoint / Key / model in the extension first",
    replySwap: "Swap source and target languages"
  }
};
let pageLang = "zh";
let pageT = PAGE_I18N.zh;
function applyPageLang(lang) {
  pageLang = lang === "en" ? "en" : "zh";
  pageT = PAGE_I18N[pageLang];
  if (fab) setFabState(busy && !preparing ? "busy" : hasTranslations() ? "translated" : "idle");
  if (bubble && bubble.querySelector(".lt-bubble-btn")) {
    bubble.querySelector(".lt-bubble-btn").textContent = pageT.bubble;
  }
  refreshReplyUiLang();
}
// (storage hookup is at the end of this file, after fab/bubble are declared)

// node -> { original, translation, mode:"replace"|"bilingual", span? }
// Both strings are kept so an SPA re-render that reverts the text can be
// re-applied instantly from memory, with no API call and no refetch.
let translatedNodes = new Map();
let spanOwner = new WeakMap(); // injected span -> node it belongs to
// Element attributes are not text nodes — the walker never sees them. Keep a
// parallel record so placeholder/aria-label/alt/title/value get translated too
// and are restored together with the text nodes.
let translatedAttrs = []; // [{ el, attr, original, translation }]
let attrTranslated = new WeakMap(); // el -> Map<attr, record>
let busy = false;
let preparing = false;
let runId = 0; // increments on navigation to cancel in-flight translation
let reapplyObserver = null; // watches SPA re-renders that overwrite our text
let restoring = false; // true while we put originals back, ignore mutations

// --- helpers -------------------------------------------------------------
function stripNonWords(s) {
  return String(s)
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, "")
    .replace(/[0-9\u0660-\u0669\uff10-\uff19]/g, "")
    .replace(/[\s\p{P}\p{S}]/gu, "");
}

// Caret / icon-only nodes (▼, ❤, ...) should survive in-place replacement.
function isPureSymbol(s) {
  return /\S/.test(s) && !/[A-Za-z\u4e00-\u9fff0-9]/.test(s);
}

// No translatable letters at all — pure numbers ("5,822"), dates, punctuation.
function hasNoWords(s) {
  return /\S/.test(s) && !/\p{L}/u.test(s);
}

// Compact letter+digit tokens are identifiers, not prose: version chips
// (v1.5.0), time badges (2h, 3 days ago), model numbers (RTX 4090, HTTP 404),
// resolutions (1080p, 4K). They carry no translatable words but DO contain a
// letter, so hasNoWords() alone lets them through to the model. Skip them.
// Deliberately narrow: a normal sentence like "Version 2 is out" is unaffected.
function isIdentifierLike(s) {
  const t = String(s || "").trim();
  if (!t) return false;
  // version chips: v1.5.0, V2, r3, 1.2.3
  if (/^[vVrR]\d+(?:\.\d+)*$/.test(t)) return true;
  if (/^\d+(?:\.\d+)+$/.test(t)) return true;
  // time badges: 2h, 5m, 3d, 2 weeks, 4h ago
  if (/^\d+\s?(?:h|m|s|d|w|y|hr|hrs|min|sec|day|days|week|weeks|year|years)\b(?:\s+ago)?$/i.test(t)) return true;
  // model / status / standard codes: RTX 4090, HTTP 404, GPT-4, COVID-19
  if (/^[A-Z]{2,}[-\s]?\d+[A-Za-z0-9]*$/.test(t)) return true;
  // resolutions: 1080p, 4K, 720P
  if (/^\d+[pPkK]$/.test(t)) return true;
  return false;
}

function isVisible(el) {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return false;
  const s = getComputedStyle(el);
  return s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0";
}

// --- which text nodes to translate --------------------------------------
// Skip containers where text is data/code, not prose. We test the TEXT NODE's
// parent, so a search box's <input> is naturally skipped (it has no text node)
// and a card's big number node is skipped by hasNoWords below.
const SKIP_SEL =
  "script,style,pre,code,kbd,samp,textarea,input,select,option,noscript," +
  "[translate='no'],.notranslate,[data-lt-skip],.lt-translation,.lt-inline-translation";

// User-defined "never translate" selectors. Filled from storage.local at
// startup (and on change) when the toggle is on. Empty when off, so the
// default behaviour is exactly the original skip list.
let USER_SKIP_SEL = "";
function effectiveSkip(sel) {
  return USER_SKIP_SEL ? sel + "," + USER_SKIP_SEL : sel;
}

function nodeOK(node) {
  if (!node.nodeValue || !node.nodeValue.trim()) return false;
  if (translatedNodes.has(node)) return false;
  const p = node.parentElement;
  if (!p) return false;
  if (p.closest(effectiveSkip(SKIP_SEL))) return false;
  if (p.isContentEditable) return false;
  const text = node.nodeValue.trim();
  if (text.length < MIN_LEN || text.length > MAX_LEN) return false;
  if (text.split("\n").length > 14) return false;
  // Hashtag-only line (#webdev #javascript...) — leave links alone.
  if (/^(#[\w-]+\s*)+$/.test(text)) return false;
  // @mention / #tag on its own node — keep verbatim.
  if (/^[@#][\w-]+$/.test(text)) return false;
  // Drop nodes with no real word content (pure numbers, symbols, emoji).
  if (hasNoWords(text)) return false;
  // Identifiers (v1.5.0, 2h, RTX 4090) have a letter but no translatable word.
  if (isIdentifierLike(text)) return false;
  // Pure numeric date forms: 12月14日, 2026-12-15, 12/15 — leave as data.
  if (/^[\d\s\-/.,:年月日月号]+$/.test(text) && /\d/.test(text)) return false;
  if (!/\p{L}/u.test(stripNonWords(text))) return false;
  if (!isVisible(p)) return false;
  return true;
}

// UI chrome = nav/header/footer/button/sidebar text and short labels. These
// are simple and repetitive — ideal for the free on-device translator. Body
// prose stays on the configured model for better wording/context.
const UI_CHROME_SEL =
  "nav,header,footer,aside,button,menu,[role='navigation'],[role='menu']," +
  "[role='menubar'],[role='menuitem'],[role='tablist'],[role='tab']," +
  "[role='button'],[role='banner'],[role='contentinfo']";

function isUiChrome(node) {
  const p = node.parentElement;
  if (!p) return false;
  let el = p, depth = 0;
  while (el && depth < 6) {
    if (el.matches && el.matches(UI_CHROME_SEL)) return true;
    el = el.parentElement; depth++;
  }
  const t = node.nodeValue.trim();
  // Short label-like string (a few words, no sentence punctuation).
  if (t.length <= 36 && (t.match(/\s+/g) || []).length <= 6 && !/[.!?。！？；;:,]$/.test(t)) {
    return true;
  }
  return false;
}

function collectNodes() {
  const out = [];
  const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return nodeOK(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  });
  while (walker.nextNode()) out.push(walker.currentNode);
  return orderFromViewport(out);
}

// --- attribute units -----------------------------------------------------
// Attributes are not part of the text-node walker. These carry visible
// English prose on most pages: placeholder, aria-label, alt, title, plus the
// value of submit/button/reset inputs (their visible label). Render as a
// plain replace (an attribute value can't host the bilingual <span>), and
// record the original so "restore" puts everything back.
const TRANS_ATTRS = ["placeholder", "aria-label", "alt", "title", "value"];
const ATTR_SELECTOR = "[placeholder],[aria-label],[alt],[title],input[value]";
const ATTR_SKIP_SEL =
  "script,style,pre,code,kbd,samp,noscript," +
  "[translate='no'],.notranslate,[data-lt-skip],.lt-translation,.lt-inline-translation," +
  ".lt-fab,.lt-bubble,.lt-toast";

// value is only a visible label on submit/button/reset inputs. On text fields
// it is user data and must stay untouched.
function isButtonValueInput(el) {
  if (!el || el.tagName !== "INPUT") return false;
  const t = (el.type || el.getAttribute("type") || "").toString().toLowerCase();
  return t === "submit" || t === "button" || t === "reset";
}

function collectAttrUnits() {
  const out = [];
  let all;
  try {
    all = document.querySelectorAll(ATTR_SELECTOR);
  } catch (e) { return out; }
  for (const el of all) {
    if (!isVisible(el)) continue;
    if (el.closest(effectiveSkip(ATTR_SKIP_SEL))) continue;
    for (const attr of TRANS_ATTRS) {
      if (!el.hasAttribute(attr)) continue;
      if (attr === "value" && !isButtonValueInput(el)) continue;
      const value = el.getAttribute(attr);
      if (!value || !value.trim()) continue;
      const text = value.trim();
      if (text.length < MIN_LEN || text.length > MAX_LEN) continue;
      if (hasNoWords(text) || isIdentifierLike(text)) continue;
      if (/^[\d\s\-/.,:年月号]+$/.test(text) && /\d/.test(text)) continue;
      if (!/\p{L}/u.test(stripNonWords(text))) continue;
      // Already translated this exact attribute on this element?
      let done = attrTranslated.get(el);
      if (done && done.has(attr)) continue;
      out.push({ kind: "attr", el, attr, text, original: value });
    }
  }
  return out;
}

function renderAttrTranslation(el, attr, text) {
  if (!el.hasAttribute(attr)) return;
  let done = attrTranslated.get(el);
  if (!done) { done = new Map(); attrTranslated.set(el, done); }
  if (done.has(attr)) return;
  const original = el.getAttribute(attr);
  const rec = { el, attr, original, translation: text };
  translatedAttrs.push(rec);
  el.setAttribute(attr, text);
  done.set(attr, rec);
}

// Sort by document position, then rotate so translation begins at the first
// node still visible in the viewport: current screen -> bottom -> back to top.
function orderFromViewport(nodes) {
  const withPos = nodes.map((n) => {
    const el = n.parentElement || document.body;
    const r = el.getBoundingClientRect();
    return { n, docTop: r.top + window.scrollY, bottom: r.bottom };
  });
  withPos.sort((a, b) => a.docTop - b.docTop);
  let start = withPos.findIndex((x) => x.bottom > 0);
  if (start < 0) start = 0;
  const ordered = withPos.map((x) => x.n);
  return ordered.slice(start).concat(ordered.slice(0, start));
}

// --- rendering -----------------------------------------------------------
// replace:   write the translation straight into the node (structure untouched)
// bilingual: insert one inline <span> right after the node with the translation
function renderNodeTranslation(node, text, mode) {
  if (translatedNodes.has(node)) return;
  const original = node.nodeValue;
  if (mode === "replace") {
    text = original.match(/^\s*/)[0] + text.trim() + original.match(/\s*$/)[0];
    node.nodeValue = text;
    translatedNodes.set(node, { original, translation: text, mode: "replace" });
  } else {
    const span = document.createElement("span");
    span.className = "lt-inline-translation";
    span.setAttribute("data-lt-skip", "1");
    span.textContent = text;
    // Insert after the text node without touching the node itself or its parent
    // element's layout beyond adding an inline translation marker.
    if (node.parentNode) {
      node.parentNode.insertBefore(span, node.nextSibling);
      translatedNodes.set(node, { original, translation: text, mode: "bilingual", span });
      spanOwner.set(span, node);
    }
  }
}

function restoreAll() {
  restoring = true;
  clearTimeout(reapplyTimer);
  reapplyTimer = null;
  pendingRecords = [];
  for (const [node, rec] of translatedNodes.entries()) {
    if (rec.mode === "replace") {
      if (node.nodeValue === rec.translation) node.nodeValue = rec.original;
    } else if (rec.span && rec.span.parentNode) {
      rec.span.parentNode.removeChild(rec.span);
    }
  }
  translatedNodes.clear();
  spanOwner = new WeakMap();
  for (const rec of translatedAttrs) {
    if (rec.el.getAttribute(rec.attr) === rec.translation) rec.el.setAttribute(rec.attr, rec.original);
  }
  translatedAttrs = [];
  attrTranslated = new WeakMap();
  restoring = false;
}

function hasTranslations() {
  return translatedNodes.size > 0 || translatedAttrs.length > 0;
}

// --- SPA re-render guard -------------------------------------------------
// React/Vue can rewrite a translated text node back to its source string, or
// drop our inline <span>, on a re-render. Watch those mutations and re-apply
// from the saved translation in memory. No model call, no refetch.
//
// Loop safety: we only write when the current value is exactly `original` (or
// the span is missing), so our own writes are idempotent and cannot retrigger
// a change. A per-record retry cap stops us fighting a framework that keeps
// reverting forever. Everything is debounced because a framework re-render
// emits a burst of mutations.
const REAPPLY_DELAY = 90;
const MAX_REAPPLY = 12;
let reapplyTimer = null;
let pendingRecords = [];

function reapplyNode(node, rec) {
  if (!node.parentNode || node.isConnected === false ||
      (node.nodeValue !== rec.original && !(rec.mode === 'replace' && node.nodeValue === rec.translation))) {
    // A virtual list can reinsert this same Text object after the observer runs.
    if (rec.mode === 'replace' && node.nodeValue === rec.translation) node.nodeValue = rec.original;
    translatedNodes.delete(node);
    if (rec.span?.parentNode) rec.span.parentNode.removeChild(rec.span);
    return;
  }
  if (rec.retries >= MAX_REAPPLY) return;
  if (rec.mode === "replace") {
    // Only overwrite if the framework put the original string back.
    if (node.nodeValue !== rec.original) return;
    rec.retries = (rec.retries || 0) + 1;
    node.nodeValue = rec.translation;
  } else {
    // Framework may have removed the inline translation span.
    if (!rec.span || !rec.span.parentNode) {
      rec.retries = (rec.retries || 0) + 1;
      const span = document.createElement("span");
      span.className = "lt-inline-translation";
      span.setAttribute("data-lt-skip", "1");
      span.textContent = rec.translation;
      node.parentNode.insertBefore(span, node.nextSibling);
      rec.span = span;
      spanOwner.set(span, node);
    }
  }
}

function reapplyAttr(el) {
  const recs = attrTranslated.get(el);
  if (!recs) return;
  for (const [attr, rec] of recs) {
    const value = el.getAttribute(attr);
    if (value !== rec.original && value !== rec.translation) {
      recs.delete(attr);
      translatedAttrs = translatedAttrs.filter(item => item !== rec);
      continue;
    }
    if (rec.retries >= MAX_REAPPLY) continue;
    if (el.getAttribute(attr) !== rec.original) continue;
    rec.retries = (rec.retries || 0) + 1;
    el.setAttribute(attr, rec.translation);
  }
}

function flushReapply() {
  reapplyTimer = null;
  const records = pendingRecords;
  pendingRecords = [];
  if (restoring || !hasTranslations()) return;
  for (const m of records) {
    if (m.type === "characterData") {
      const rec = translatedNodes.get(m.target);
      if (rec) reapplyNode(m.target, rec);
    } else if (m.type === "attributes" && m.attributeName) {
      reapplyAttr(m.target);
    } else if (m.type === "childList") {
      for (const removed of m.removedNodes) {
        const self = translatedNodes.get(removed);
        if (self) reapplyNode(removed, self);
        const owner = spanOwner.get(removed);
        if (!owner) continue;
        const rec = translatedNodes.get(owner);
        if (rec) reapplyNode(owner, rec);
      }
    }
  }
  if (!busy && !hasTranslations()) setFabState('idle');
}

function startReapplyObserver() {
  if (reapplyObserver) return;
  if (typeof MutationObserver === "undefined") return;
  reapplyObserver = new MutationObserver((records) => {
    if (restoring || !hasTranslations()) return;
    for (const m of records) {
      if (translatedNodes.has(m.target) || attrTranslated.has(m.target) ||
          (m.type === 'childList' && Array.from(m.removedNodes).some(n => spanOwner.has(n) || translatedNodes.has(n)))) {
        pendingRecords.push(m);
      }
    }
    if (pendingRecords.length && !reapplyTimer) reapplyTimer = setTimeout(flushReapply, REAPPLY_DELAY);
  });
  reapplyObserver.observe(document.documentElement || document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: TRANS_ATTRS
  });
}

// --- config --------------------------------------------------------------
// Concurrent translation batches: configurable, 1..8, default 3. Higher is
// faster but hits the relay harder; clamp so a bad stored value can't spin up
// dozens of workers.
function clampParallel(v) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return 3;
  return Math.max(1, Math.min(8, n));
}

async function readConfig() {
  try {
    if (chrome.storage && chrome.storage.local) {
      const r = await new Promise((resolve) =>
        chrome.storage.local.get(
          { replaceMode: false, autoTranslateOnNav: false, parallelBatches: 3 },
          resolve
        )
      );
      return {
        replaceMode: !!r.replaceMode,
        autoTranslateOnNav: !!r.autoTranslateOnNav,
        parallelBatches: clampParallel(r.parallelBatches)
      };
    }
  } catch (e) { /* fall through to messaging */ }
  try {
    const cfg = await chrome.runtime.sendMessage({ type: "get-config" });
    if (cfg && cfg.ok) {
      return {
        replaceMode: !!cfg.replaceMode,
        autoTranslateOnNav: !!cfg.autoTranslateOnNav,
        parallelBatches: clampParallel(cfg.parallelBatches)
      };
    }
  } catch (e) { /* ignore */ }
  return null;
}

// --- continuous mode -----------------------------------------------------
let autoTimer = null;

function scheduleAutoTranslate(delay = 1000) {
  if (autoTimer) clearTimeout(autoTimer);
  autoTimer = setTimeout(async () => {
    autoTimer = null;
    const cfg = await readConfig();
    if (!cfg || !cfg.autoTranslateOnNav) return;
    if (busy || hasTranslations()) return;
    const now = Date.now();
    const lastUrl = sessionStorage.getItem("lt-auto-url");
    const lastAt = Number(sessionStorage.getItem("lt-auto-at") || 0);
    if (lastUrl === location.href && now - lastAt < 2500) return;
    sessionStorage.setItem("lt-auto-url", location.href);
    sessionStorage.setItem("lt-auto-at", String(now));
    for (let attempt = 0; attempt < 3; attempt++) {
      const result = await translatePage(true);
      if (result !== "no-blocks") return;
      await sleep(1200);
    }
  }, delay);
}

// --- page translation ----------------------------------------------------
async function translatePage(auto = false) {
  if (busy) return "busy";
  const myRun = ++runId;
  busy = true;
  preparing = true;
  try {
    return await translateRun(auto, myRun);
  } finally {
    if (myRun === runId) {
      preparing = false;
      busy = false;
      setFabState(hasTranslations() ? "translated" : "idle");
    }
  }
}

async function translateRun(auto, myRun) {
  const cfg = await readConfig();
  if (myRun !== runId) return "cancelled";
  if (!cfg) {
    if (!auto) showToast(pageT.stale, 3500);
    return "no-config";
  }
  const mode = cfg.replaceMode ? "replace" : "bilingual";
  // Text nodes (viewport-ordered) first, then attribute units. Both go through
  // the same batch/cache/device pipeline; only the render step differs.
  const units = []
    .concat(collectNodes().map((n) => ({ kind: "node", node: n, original: n.nodeValue, text: n.nodeValue.trim() })))
    .concat(collectAttrUnits());
  if (units.length === 0) {
    if (!auto) showToast(pageT.noBlocks);
    return "no-blocks";
  }
  preparing = false;
  setFabState("busy");
  showToast(`[${LT_VERSION}] ${pageT.starting(units.length)}`, 2000);

  let done = 0;
  let failed = 0;
  let cacheHits = 0;
  let deviceHits = 0;
  let cancelled = false;
  let rateLimited = false;
  let limitMessage = "";
  let fatal = "";
  let skipped = 0;
  // Run a few batches at once. Node-level translation creates many small
  // batches; doing them strictly one-by-one (plus a 200ms gap) was the main
  // speed cost. Capped parallelism keeps it fast without hammering the relay.
  const batches = [];
  for (let i = 0; i < units.length; i += BATCH_SIZE) {
    batches.push(units.slice(i, i + BATCH_SIZE));
  }
  let cursor = 0;
  const parallel = clampParallel(cfg.parallelBatches);
  const runners = new Array(Math.min(parallel, batches.length)).fill(0).map(async () => {
    while (true) {
      if (myRun !== runId) { cancelled = true; return; }
      if (rateLimited || fatal) return;
      const idx = cursor++;
      if (idx >= batches.length) return;
      const batch = batches[idx];
      const texts = batch.map((u) => u.text);
      // 1 = UI chrome (prefer free on-device engine), 0 = body prose (model).
      // Attributes are short labels, so treat them as UI chrome too.
      const uiHints = batch.map((u) => (u.kind === "attr" ? 1 : (isUiChrome(u.node) ? 1 : 0)));
      try {
        const res = await chrome.runtime.sendMessage({ type: "translate-batch", texts, uiHints });
        if (myRun !== runId) { cancelled = true; return; }
        if (res && res.rateLimited) {
          rateLimited = true;
          limitMessage = res.error || pageT.rateLimitFallback;
        } else if (res?.fatal) {
          fatal = res.status ? `HTTP ${res.status}` : (pageLang === 'zh' ? '请检查翻译配置' : 'Check translation settings');
        }
        if (Array.isArray(res?.results)) {
          batch.forEach((u, j) => {
            const t = res.results[j];
            if (typeof t !== 'string' || !t.trim()) { failed++; return; }
            const target = u.kind === 'attr' ? u.el : u.node;
            const now = u.kind === 'attr' ? target.getAttribute(u.attr) : target.nodeValue;
            if (target.isConnected === false || now !== u.original) { skipped++; return; }
            try {
              if (t !== texts[j]) {
                if (u.kind === "attr") renderAttrTranslation(u.el, u.attr, t);
                else renderNodeTranslation(u.node, t, mode);
              }
              done++;
            } catch { failed++; }
          });
          if (res.cacheHits) cacheHits += res.cacheHits;
          if (res.deviceHits) deviceHits += res.deviceHits;
        } else {
          failed += batch.length;
        }
      } catch (e) {
        failed += batch.length;
      }
    }
  });
  await Promise.all(runners);
  if (cancelled || myRun !== runId) return "cancelled";
  const remaining = units.length - done - failed;
  const note = remaining > 0 ? (pageLang === 'zh' ? `，跳过 ${skipped} 处，未处理 ${remaining-skipped} 处` : `, ${skipped} skipped, ${remaining-skipped} pending`) : '';
  const hitNote = `${cacheHits ? pageT.cacheNote(cacheHits) : ""}${deviceHits ? pageT.deviceNote(deviceHits) : ""}${note}`;
  if (rateLimited || fatal) showToast(`${limitMessage || fatal}: ${pageT.failed(done, failed, hitNote)}`, 6000);
  else if (failed > 0) showToast(pageT.failed(done, failed, hitNote), 4000);
  else showToast(pageT.done(done, hitNote), 2500);
  return failed ? "failed" : "done";
}

function cancelTranslation(notify, keepTranslations) {
  runId++;
  preparing = false;
  busy = false;
  if (!keepTranslations) restoreAll();
  setFabState(hasTranslations() ? "translated" : "idle");
  if (notify) showToast(pageT.stopped, 1500);
}

function togglePage() {
  if (preparing) return;
  if (busy) {
    cancelTranslation(true, true);
    return;
  }
  if (hasTranslations()) {
    restoreAll();
    setFabState("idle");
    showToast(pageT.restored, 1500);
  } else {
    translatePage();
  }
}

// --- floating side button ------------------------------------------------
let fab = null;

function setFabState(state) {
  if (!fab) return;
  const label = fab.querySelector(".lt-fab-label");
  fab.classList.remove("lt-state-busy", "lt-state-translated");
  if (state === "busy") {
    fab.classList.add("lt-state-busy");
    label.textContent = "";
  } else if (state === "translated") {
    fab.classList.add("lt-state-translated");
    label.textContent = pageT.fabTranslated;
    fab.title = pageT.fabTranslatedTitle;
  } else {
    label.textContent = pageT.fabIdle;
    fab.title = pageT.fabIdleTitle;
  }
}

function createFab() {
  if (fab) return;
  fab = document.createElement("div");
  fab.className = "lt-fab";
  fab.setAttribute("data-lt-skip", "1");
  fab.title = pageT.fabIdleTitle;
  fab.innerHTML = '<span class="lt-fab-label"></span>';
  fab.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePage();
  });
  (document.body || document.documentElement).appendChild(fab);
  // Read the language synchronously-ish before first paint; the storage hookup
  // at the end also calls applyPageLang for popup switches and late responses.
  try {
    chrome.storage.local.get({ uiLang: "zh" }, (r) => {
      if (r.uiLang === "en") applyPageLang("en");
    });
  } catch (e) { /* stay zh */ }
  setFabState("idle");
}

if (document.body) createFab();
else document.addEventListener("DOMContentLoaded", createFab, { once: true });

// --- reply helper: second floating ball (Chinese -> English) -------------
// Optional, off by default. Toggling on shows a ball just below the main one;
// clicking it opens a small panel to type Chinese and get an English reply,
// with a copy button for pasting into GitHub / Discord / anywhere.
let replyFab = null;
let replyPanel = null;
let replyToken = 0; // invalidates in-flight translations when the panel is reset
let replyLastSource = ""; // the exact input that produced the current translation

function langOptionsHtml(selected) {
  return REPLY_LANGS.map((l) => {
    const label = l[pageLang] || l.en;
    return `<option value="${l.v}"${l.v === selected ? " selected" : ""}>${label}</option>`;
  }).join("");
}

// Rebuild both language selects in the current UI language, keeping values.
function refreshReplyLangSelects() {
  if (!replyPanel) return;
  const src = replyPanel.querySelector(".lt-reply-src");
  const dst = replyPanel.querySelector(".lt-reply-dst");
  const swap = replyPanel.querySelector(".lt-reply-swap");
  if (src) src.innerHTML = langOptionsHtml(replySourceLang);
  if (dst) dst.innerHTML = langOptionsHtml(replyTargetLang);
  if (swap) swap.title = pageT.replySwap;
}

function refreshReplyUiLang() {
  if (replyFab) {
    replyFab.title = pageT.replyFabTitle;
    replyFab.textContent = pageT.replyIcon;
  }
  if (!replyPanel) return;
  const icon = replyPanel.querySelector(".lt-reply-icon");
  if (icon) icon.textContent = pageT.replyIcon;
  const title = replyPanel.querySelector(".lt-reply-title");
  const resultLabel = replyPanel.querySelector(".lt-reply-result-label");
  const polishedSourceLabel = replyPanel.querySelector(".lt-reply-polished-source-label");
  const input = replyPanel.querySelector(".lt-reply-input");
  const translateBtn = replyPanel.querySelector(".lt-reply-translate");
  const copyBtn = replyPanel.querySelector(".lt-reply-copy");
  const polishBtn = replyPanel.querySelector(".lt-reply-polish");
  if (title) title.textContent = pageT.replyTitle;
  if (resultLabel) resultLabel.textContent = pageT.replyResultLabel;
  if (polishedSourceLabel) polishedSourceLabel.textContent = pageT.replyPolishedSource;
  if (input) input.placeholder = pageT.replyPlaceholder;
  if (translateBtn && !translateBtn.disabled) translateBtn.textContent = pageT.replyTranslate;
  if (copyBtn) copyBtn.textContent = pageT.replyCopy;
  if (polishBtn && !polishBtn.disabled) polishBtn.textContent = pageT.replyPolish;
  refreshReplyLangSelects();
}

// Persist the chosen pair so both the popup and the on-page panel stay in sync.
function saveReplyLangs() {
  try {
    chrome.storage.local.set({ replySourceLang: replySourceLang, replyTargetLang: replyTargetLang });
  } catch (e) { /* storage unavailable: keep in-memory only */ }
}

// Keep source and target distinct. When a pick would make them equal, swap the
// other side to the previous value so the two always differ.
function onReplyLangPick(which, value) {
  invalidateReply();
  if (which === "src") {
    if (value === replyTargetLang) {
      replyTargetLang = replySourceLang;
      const dst = replyPanel && replyPanel.querySelector(".lt-reply-dst");
      if (dst) dst.value = replyTargetLang;
    }
    replySourceLang = value;
  } else {
    if (value === replySourceLang) {
      replySourceLang = replyTargetLang;
      const src = replyPanel && replyPanel.querySelector(".lt-reply-src");
      if (src) src.value = replySourceLang;
    }
    replyTargetLang = value;
  }
  saveReplyLangs();
}

function swapReplyLangs() {
  invalidateReply();
  const t = replySourceLang;
  replySourceLang = replyTargetLang;
  replyTargetLang = t;
  const src = replyPanel && replyPanel.querySelector(".lt-reply-src");
  const dst = replyPanel && replyPanel.querySelector(".lt-reply-dst");
  if (src) src.value = replySourceLang;
  if (dst) dst.value = replyTargetLang;
  saveReplyLangs();
}

// Load a pair coming from the popup (storage change) into the live selects.
function applyReplyLangs(src, dst) {
  const s = src && REPLY_LANGS.some((l) => l.v === src) ? src : "简体中文";
  const d = dst && REPLY_LANGS.some((l) => l.v === dst) ? dst : "English";
  if (s === d) return; // ignore an invalid/identical pair from storage
  if (s === replySourceLang && d === replyTargetLang) return; // no real change
  invalidateReply();
  replySourceLang = s;
  replyTargetLang = d;
  refreshReplyLangSelects();
}

// Wipe the panel back to a fresh state: empty input, no result, no copy row.
// Bumping the token cancels any translation still in flight so a late reply
// can't repopulate the panel the user just cleared.
function resetReplyPanel() {
  invalidateReply();
  const input = replyPanel?.querySelector('.lt-reply-input');
  if (input) input.value = '';
}

function invalidateReply() {
  replyToken++;
  if (!replyPanel) return;
  const result = replyPanel.querySelector(".lt-reply-result");
  const resultWrap = replyPanel.querySelector(".lt-reply-result-wrap");
  const polishedSource = replyPanel.querySelector(".lt-reply-polished-source");
  const polishedSourceWrap = replyPanel.querySelector(".lt-reply-polished-source-wrap");
  const copyRow = replyPanel.querySelector(".lt-reply-result-actions");
  const copyBtn = replyPanel.querySelector(".lt-reply-copy");
  const polishBtn = replyPanel.querySelector(".lt-reply-polish");
  const translateBtn = replyPanel.querySelector(".lt-reply-translate");
  replyLastSource = "";
  if (result) result.textContent = "";
  if (resultWrap) resultWrap.classList.remove("lt-has-result");
  if (polishedSource) polishedSource.textContent = "";
  if (polishedSourceWrap) polishedSourceWrap.classList.add("lt-hide");
  if (copyRow) copyRow.classList.add("lt-hide");
  if (copyBtn) copyBtn.textContent = pageT.replyCopy;
  if (polishBtn) {
    polishBtn.disabled = false;
    polishBtn.textContent = pageT.replyPolish;
  }
  if (translateBtn) {
    translateBtn.disabled = false;
    translateBtn.textContent = pageT.replyTranslate;
  }
}

function createReplyUi() {
  if (replyFab) return;

  replyFab = document.createElement("div");
  replyFab.className = "lt-reply-fab";
  replyFab.setAttribute("data-lt-skip", "1");
  replyFab.title = pageT.replyFabTitle;
  replyFab.textContent = pageT.replyIcon;
  replyFab.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!replyPanel) return;
    const opening = !replyPanel.classList.contains("lt-on");
    replyPanel.classList.toggle("lt-on", opening);
    if (opening) {
      resetReplyPanel();
      // Re-read the persisted UI language before drawing. The storage
      // onChanged event can be missed (panel built before the switch,
      // background tab, or no page reload), leaving pageT stale. Reading here
      // makes opening the panel authoritative for language. Never clear the
      // draft after awaiting storage: the user may already be typing.
      (async () => {
        try {
          const r = await new Promise((res) => chrome.storage.local.get({ uiLang: "zh" }, res));
          applyPageLang(r.uiLang);
        } catch (e) { /* keep whatever language we have */ }
      })();
    }
  });
  (document.body || document.documentElement).appendChild(replyFab);

  replyPanel = document.createElement("div");
  replyPanel.className = "lt-reply-panel";
  replyPanel.setAttribute("data-lt-skip", "1");
  replyPanel.innerHTML =
    '<div class="lt-reply-head">' +
        '<div class="lt-reply-brand">' +
          '<span class="lt-reply-icon"></span>' +
          '<div class="lt-reply-titles">' +
            '<span class="lt-reply-title"></span>' +
          '</div>' +
        '</div>' +
        '<span class="lt-reply-close" title="×">×</span>' +
      '</div>' +
      '<div class="lt-reply-body">' +
        '<div class="lt-reply-langs">' +
          '<select class="lt-reply-src" data-lt-skip></select>' +
          '<button type="button" class="lt-reply-swap" data-lt-skip>⇄</button>' +
          '<select class="lt-reply-dst" data-lt-skip></select>' +
        '</div>' +
        '<textarea class="lt-reply-input" data-lt-skip></textarea>' +
      '<div class="lt-reply-actions">' +
        '<button type="button" class="lt-reply-translate" data-lt-skip></button>' +
      '</div>' +
      '<div class="lt-reply-result-wrap">' +
        '<div class="lt-reply-polished-source-wrap lt-hide">' +
          '<div class="lt-reply-polished-source-label"></div>' +
          '<div class="lt-reply-polished-source" data-lt-skip></div>' +
        '</div>' +
        '<div class="lt-reply-result-label"></div>' +
        '<div class="lt-reply-result" data-lt-skip></div>' +
      '</div>' +
      '<div class="lt-reply-actions lt-reply-result-actions lt-hide">' +
        '<button type="button" class="lt-reply-polish" data-lt-skip></button>' +
        '<button type="button" class="lt-reply-copy" data-lt-skip></button>' +
      '</div>' +
    '</div>';
  (document.body || document.documentElement).appendChild(replyPanel);
  refreshReplyUiLang();

  replyPanel.querySelector(".lt-reply-close").addEventListener("click", (e) => {
    e.stopPropagation();
    replyPanel.classList.remove("lt-on");
    resetReplyPanel();
  });

  const translateBtn = replyPanel.querySelector(".lt-reply-translate");
  const input = replyPanel.querySelector(".lt-reply-input");
  const result = replyPanel.querySelector(".lt-reply-result");
  const resultWrap = replyPanel.querySelector(".lt-reply-result-wrap");
  const polishedSource = replyPanel.querySelector(".lt-reply-polished-source");
  const polishedSourceWrap = replyPanel.querySelector(".lt-reply-polished-source-wrap");
  const copyRow = replyPanel.querySelector(".lt-reply-result-actions");
  const copyBtn = replyPanel.querySelector(".lt-reply-copy");
  const polishBtn = replyPanel.querySelector(".lt-reply-polish");
  const srcSel = replyPanel.querySelector(".lt-reply-src");
  const dstSel = replyPanel.querySelector(".lt-reply-dst");
  const swapBtn = replyPanel.querySelector(".lt-reply-swap");

  input.addEventListener('input', invalidateReply);
  srcSel.addEventListener("change", () => onReplyLangPick("src", srcSel.value));
  dstSel.addEventListener("change", () => onReplyLangPick("dst", dstSel.value));
  swapBtn.addEventListener("click", (e) => { e.stopPropagation(); swapReplyLangs(); });

  translateBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    const text = input.value.trim();
    invalidateReply();
    if (!text) { result.textContent = pageT.replyEmpty; return; }
    const token = ++replyToken;
    translateBtn.disabled = true;
    translateBtn.textContent = pageT.replyTranslating;
    result.textContent = "";
    resultWrap.classList.remove("lt-has-result");
    if (polishedSource) polishedSource.textContent = "";
    if (polishedSourceWrap) polishedSourceWrap.classList.add("lt-hide");
    copyRow.classList.add("lt-hide");
    polishBtn.disabled = false;
    polishBtn.textContent = pageT.replyPolish;
    try {
      const res = await chrome.runtime.sendMessage({
        type: "translate-reply", text,
        sourceLang: replySourceLang, targetLang: replyTargetLang
      });
      if (token !== replyToken) return; // panel was closed/reset while waiting
      if (res && res.ok && res.result) {
        result.textContent = res.result;
        resultWrap.classList.add("lt-has-result");
        replyLastSource = text;
        copyRow.classList.remove("lt-hide");
      } else {
        result.textContent = pageT.fail + (res && res.error ? res.error : pageT.unknown);
      }
    } catch (err) {
      if (token !== replyToken) return;
      result.textContent = pageT.fail + String(err);
    } finally {
      if (token === replyToken) {
        translateBtn.disabled = false;
        translateBtn.textContent = pageT.replyTranslate;
      }
    }
  });

  copyBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    if (!replyLastSource || replyLastSource !== input.value.trim()) return;
    const text = result.textContent || "";
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      copyBtn.textContent = pageT.replyCopied;
    } catch (err) {
      // Clipboard API may be blocked (insecure context / permissions). Fallback.
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        copyBtn.textContent = ok ? pageT.replyCopied : pageT.replyCopyFail;
      } catch (e2) {
        copyBtn.textContent = pageT.replyCopyFail;
      }
    }
    setTimeout(() => { copyBtn.textContent = pageT.replyCopy; }, 1600);
  });

  polishBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    const translated = result.textContent || "";
    if (!translated || !replyLastSource || replyLastSource !== input.value.trim()) return;
    const source = polishedSource.textContent || replyLastSource;
    const token = ++replyToken;
    polishBtn.disabled = true;
    polishBtn.textContent = pageT.replyPolishing;
    try {
      const res = await chrome.runtime.sendMessage({
        type: "polish-reply", text: translated, sourceText: source,
        sourceLang: replySourceLang, targetLang: replyTargetLang
      });
      if (token !== replyToken) return; // panel was closed/reset while waiting
      if (res && res.ok && res.result && res.source) {
        result.textContent = res.result;
        // Show the polished original beside the polished translation so the
        // user can see exactly what changed on both sides.
        polishedSource.textContent = res.source;
        polishedSourceWrap.classList.remove("lt-hide");
        polishBtn.textContent = pageT.replyPolished;
      } else {
        polishBtn.textContent = pageT.replyPolishFail;
      }
    } catch (err) {
      if (token !== replyToken) return;
      polishBtn.textContent = pageT.replyPolishFail;
    } finally {
      if (token === replyToken) {
        polishBtn.disabled = false;
        setTimeout(() => { if (token === replyToken) polishBtn.textContent = pageT.replyPolish; }, 1600);
      }
    }
  });

  // Don't let clicks inside the panel reach page handlers.
  replyPanel.addEventListener("click", (e) => e.stopPropagation());
  replyPanel.addEventListener("mousedown", (e) => e.stopPropagation());
}

let replyBallWanted = false; // remembers the toggle even if it arrives before the ball exists
function applyReplyBallEnabled(enabled) {
  replyBallWanted = !!enabled;
  if (replyBallWanted) createReplyUi();
  if (replyFab) replyFab.classList.toggle("lt-on", replyBallWanted);
  if (!replyBallWanted && replyPanel) {
    replyPanel.classList.remove("lt-on");
    resetReplyPanel();
  }
}

function initReplyUi() {
  // Create hidden, then let the remembered storage value decide. Storage may
  // resolve before or after the DOM is ready; either order ends consistent.
  createReplyUi();
  applyReplyBallEnabled(replyBallWanted);
}
if (document.body) initReplyUi();
else document.addEventListener("DOMContentLoaded", initReplyUi, { once: true });

// --- stop translating when the page changes ------------------------------
function onPageChange(allowAuto = true) {
  hideBubble();
  if (busy || hasTranslations()) {
    cancelTranslation(false, false);
  }
  if (allowAuto) scheduleAutoTranslate();
}

let lastHref = location.href;
const origPush = history.pushState.bind(history);
const origReplace = history.replaceState.bind(history);
history.pushState = function (...args) {
  origPush(...args);
  setTimeout(() => onPageChange(true), 0);
};
history.replaceState = function (...args) {
  const before = location.href;
  origReplace(...args);
  if (location.href !== before) setTimeout(() => onPageChange(true), 0);
};
window.addEventListener("popstate", () => onPageChange(true));
window.addEventListener("pagehide", () => onPageChange(false));
setInterval(() => {
  if (location.href !== lastHref) {
    lastHref = location.href;
    onPageChange(true);
  }
}, 600);

scheduleAutoTranslate(1000);
startReapplyObserver();

// --- selection bubble ----------------------------------------------------
let bubble = null;
let selectionText = "";
let selectionVersion = 0;

function ensureBubble() {
  if (bubble) return bubble;
  bubble = document.createElement("div");
  bubble.className = "lt-bubble";
  bubble.innerHTML =
    '<button class="lt-bubble-btn" data-lt-skip></button>' +
    '<div class="lt-bubble-result" data-lt-skip></div>';
  bubble.querySelector(".lt-bubble-btn").textContent = pageT.bubble;
  document.body.appendChild(bubble);
  bubble.querySelector(".lt-bubble-btn").addEventListener("click", async (e) => {
    e.stopPropagation();
    if (!selectionText) return;
    const version = ++selectionVersion;
    const btn = bubble.querySelector(".lt-bubble-btn");
    const result = bubble.querySelector(".lt-bubble-result");
    btn.textContent = "...";
    result.textContent = "";
    try {
      const res = await chrome.runtime.sendMessage({ type: "translate-single", text: selectionText });
      if (version !== selectionVersion) return;
      if (res && res.ok) {
        result.textContent = res.result;
        btn.textContent = pageT.bubbleDone;
      } else {
        result.textContent = pageT.fail + (res && res.error ? res.error : pageT.unknown);
        btn.textContent = pageT.bubbleRetry;
      }
    } catch (err) {
      if (version !== selectionVersion) return;
      result.textContent = pageT.fail + String(err);
      btn.textContent = pageT.bubbleRetry;
    }
  });
  return bubble;
}

function positionBubble(x, y) {
  selectionVersion++;
  ensureBubble();
  bubble.querySelector(".lt-bubble-result").textContent = "";
  bubble.querySelector(".lt-bubble-btn").textContent = pageT.bubble;
  bubble.style.left = Math.min(x + 8, window.scrollX + window.innerWidth - 180) + "px";
  bubble.style.top = Math.max(window.scrollY + 4, y - 34) + "px";
  bubble.style.display = "flex";
}

function hideBubble() {
  selectionVersion++;
  selectionText = '';
  if (bubble) bubble.style.display = "none";
}

document.addEventListener("mouseup", (e) => {
  if (e.target.closest && e.target.closest(".lt-bubble")) return;
  setTimeout(() => {
    const sel = window.getSelection();
    const text = sel ? sel.toString().trim() : "";
    if (text.length >= 1 && text.length <= 2000) {
      selectionText = text;
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      positionBubble(rect.left + window.scrollX, rect.top + window.scrollY);
    } else {
      hideBubble();
    }
  }, 0);
});

document.addEventListener("mousedown", (e) => {
  if (bubble && !e.target.closest(".lt-bubble")) hideBubble();
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "toggle-page") {
    togglePage();
    sendResponse({ ok: true });
  } else if (msg.type === "show-selection-result") {
    selectionText = msg.text;
    const sel = window.getSelection();
    let x = window.scrollX + window.innerWidth / 2 - 90;
    let y = window.scrollY + 100;
    if (sel && sel.rangeCount > 0) {
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      x = rect.left + window.scrollX;
      y = rect.top + window.scrollY;
    }
    positionBubble(x, y);
    const version = selectionVersion;
    setTimeout(() => {
      if (version !== selectionVersion) return;
      const btn = bubble && bubble.querySelector(".lt-bubble-btn");
      if (btn) btn.click();
    }, 30);
    sendResponse({ ok: true });
  }
  return true;
});

// --- toast ---------------------------------------------------------------
let toastEl = null;
let toastTimer = null;
function showToast(msg, ms) {
  if (!toastEl) {
    toastEl = document.createElement("div");
    toastEl.className = "lt-toast";
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = "Local Translator: " + msg;
  toastEl.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.style.display = "none"; }, ms || 2200);
}

// --- follow the popup's language switch + custom skip rules --------------
// Selectors are stored as one string, one CSS selector per line. We validate
// each with querySelector so an invalid selector can't throw inside closest()
// and break collection for the whole page. Off => no extra skips at all.
function applySkipRules(enabled, raw) {
  if (!enabled || !raw || typeof raw !== "string") { USER_SKIP_SEL = ""; return; }
  const good = [];
  for (const line of raw.split(/\r?\n/)) {
    const s = line.trim();
    if (!s) continue;
    try { document.querySelector(s); good.push(s); } catch (e) { /* ignore invalid selector */ }
  }
  USER_SKIP_SEL = good.join(",");
}

try {
  chrome.storage.local.get(
    {
      uiLang: "zh", skipRulesEnabled: false, skipRules: "",
      replyBallEnabled: false, replySourceLang: "简体中文", replyTargetLang: "English"
    },
    (r) => {
      applyPageLang(r.uiLang);
      applySkipRules(!!r.skipRulesEnabled, r.skipRules);
      applyReplyLangs(r.replySourceLang, r.replyTargetLang);
      applyReplyBallEnabled(!!r.replyBallEnabled);
    }
  );
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.uiLang) applyPageLang(changes.uiLang.newValue);
    if (changes.skipRulesEnabled || changes.skipRules) {
      chrome.storage.local.get(
        { skipRulesEnabled: false, skipRules: "" },
        (r) => applySkipRules(!!r.skipRulesEnabled, r.skipRules)
      );
    }
    if (changes.replyBallEnabled) applyReplyBallEnabled(!!changes.replyBallEnabled.newValue);
    if (changes.replySourceLang || changes.replyTargetLang) {
      chrome.storage.local.get(
        { replySourceLang: "简体中文", replyTargetLang: "English" },
        (r) => applyReplyLangs(r.replySourceLang, r.replyTargetLang)
      );
    }
  });
} catch (e) { /* storage unavailable: stay zh, no custom skips */ }
