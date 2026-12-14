"use strict";

const LT_VERSION = "2026-12-14d-i18n"; // i18n UI + language dropdowns, no fallback tier
console.info("[Local Translator] content.js build " + LT_VERSION + " loaded");

// Runs in every page. Collects translatable TEXT NODES, asks the background
// worker to translate them, and writes each translation back into that exact
// node. NO element is ever removed or rebuilt, so the page's DOM, CSS, form
// controls, numbers and links keep their original structure and styling.

const BATCH_SIZE = 24;        // node-level units are smaller, so batch a few more
const MIN_LEN = 2;            // per-node: allow short words like "Edit"
const MAX_LEN = 1200;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// node -> { original:string, mode:"replace"|"bilingual", span?:HTMLElement }
let translatedNodes = new Map();
let busy = false;
let runId = 0; // increments on navigation to cancel in-flight translation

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
  return /\S/.test(s) && !/[A-Za-z\u4e00-\u9fff]/.test(s);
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

function nodeOK(node) {
  if (!node.nodeValue || !node.nodeValue.trim()) return false;
  if (translatedNodes.has(node)) return false;
  const p = node.parentElement;
  if (!p) return false;
  if (p.closest(SKIP_SEL)) return false;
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
  const letters = (stripNonWords(text).match(/[A-Za-z\u4e00-\u9fff]/g) || []).length;
  if (letters < 1) return false;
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
    node.nodeValue = text;
    translatedNodes.set(node, { original, mode: "replace" });
  } else {
    const span = document.createElement("span");
    span.className = "lt-inline-translation";
    span.setAttribute("data-lt-skip", "1");
    span.textContent = text;
    // Insert after the text node without touching the node itself or its parent
    // element's layout beyond adding an inline translation marker.
    if (node.parentNode) {
      node.parentNode.insertBefore(span, node.nextSibling);
      translatedNodes.set(node, { original, mode: "bilingual", span });
    }
  }
}

function restoreAll() {
  for (const [node, rec] of translatedNodes.entries()) {
    if (rec.mode === "replace") {
      node.nodeValue = rec.original;
    } else if (rec.span && rec.span.parentNode) {
      rec.span.parentNode.removeChild(rec.span);
    }
  }
  translatedNodes.clear();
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
    if (busy || translatedNodes.size > 0) return;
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
  const cfg = await readConfig();
  if (!cfg) {
    if (!auto) showToast("扩展刚更新，请刷新页面后再翻译", 3500);
    return "no-config";
  }
  const mode = cfg.replaceMode ? "replace" : "bilingual";
  const nodes = collectNodes();
  if (nodes.length === 0) {
    if (!auto) showToast("没有找到可翻译的段落");
    return "no-blocks";
  }
  const myRun = ++runId;
  busy = true;
  setFabState("busy");
  showToast(`[${LT_VERSION}] 从当前位置开始翻译 ${nodes.length} 处...`, 2000);

  let done = 0;
  let failed = 0;
  let cacheHits = 0;
  let deviceHits = 0;
  let cancelled = false;
  let rateLimited = false;
  let limitMessage = "";
  // Run a few batches at once. Node-level translation creates many small
  // batches; doing them strictly one-by-one (plus a 200ms gap) was the main
  // speed cost. Capped parallelism keeps it fast without hammering the relay.
  const batches = [];
  for (let i = 0; i < nodes.length; i += BATCH_SIZE) {
    batches.push(nodes.slice(i, i + BATCH_SIZE));
  }
  let cursor = 0;
  const parallel = clampParallel(cfg.parallelBatches);
  const runners = new Array(Math.min(parallel, batches.length)).fill(0).map(async () => {
    while (true) {
      if (myRun !== runId) { cancelled = true; return; }
      if (rateLimited) return; // a sibling hit the account limit; stop taking work
      const idx = cursor++;
      if (idx >= batches.length) return;
      const batch = batches[idx];
      const texts = batch.map((n) => n.nodeValue.trim());
      // 1 = UI chrome (prefer free on-device engine), 0 = body prose (model).
      const uiHints = batch.map((n) => (isUiChrome(n) ? 1 : 0));
      try {
        const res = await chrome.runtime.sendMessage({ type: "translate-batch", texts, uiHints });
        if (myRun !== runId) { cancelled = true; return; }
        if (res && res.rateLimited) {
          rateLimited = true;
          limitMessage = res.error || "中转站限流";
          return;
        } else if (res && res.ok && Array.isArray(res.results)) {
          batch.forEach((node, j) => {
            const t = res.results[j];
            if (t && t !== texts[j]) renderNodeTranslation(node, t, mode);
          });
          done += batch.length;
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
  busy = false;
  setFabState(translatedNodes.size > 0 ? "translated" : "idle");
  const hitNote = `${cacheHits ? `，${cacheHits} 处走缓存` : ""}${deviceHits ? `，${deviceHits} 处本地翻译` : ""}`;
  if (rateLimited) showToast(`${limitMessage}，已暂停（已翻 ${done} 处${hitNote}）`, 6000);
  else if (failed > 0) showToast(`完成 ${done} 处，${failed} 处失败${hitNote}`, 4000);
  else showToast(`翻译完成：${done} 处${hitNote}`, 2500);
  return "done";
}

function cancelTranslation(notify, keepTranslations) {
  runId++;
  busy = false;
  if (!keepTranslations) restoreAll();
  setFabState(translatedNodes.size > 0 ? "translated" : "idle");
  if (notify) showToast("已停止，保留已翻译部分", 1500);
}

function togglePage() {
  if (busy) {
    cancelTranslation(true, true);
    return;
  }
  if (translatedNodes.size > 0) {
    restoreAll();
    setFabState("idle");
    showToast("已还原原文", 1500);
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
    label.textContent = "原";
    fab.title = "已翻译 · 点击还原原文";
  } else {
    label.textContent = "译";
    fab.title = "点击翻译整个网页";
  }
}

function createFab() {
  if (fab) return;
  fab = document.createElement("div");
  fab.className = "lt-fab";
  fab.setAttribute("data-lt-skip", "1");
  fab.title = "点击翻译整个网页";
  fab.innerHTML = '<span class="lt-fab-label">译</span>';
  fab.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePage();
  });
  (document.body || document.documentElement).appendChild(fab);
  setFabState("idle");
}

if (document.body) createFab();
else document.addEventListener("DOMContentLoaded", createFab, { once: true });

// --- stop translating when the page changes ------------------------------
function onPageChange(allowAuto = true) {
  if (busy || translatedNodes.size > 0) {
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

// --- selection bubble ----------------------------------------------------
let bubble = null;
let selectionText = "";

function ensureBubble() {
  if (bubble) return bubble;
  bubble = document.createElement("div");
  bubble.className = "lt-bubble";
  bubble.innerHTML =
    '<button class="lt-bubble-btn" data-lt-skip>翻译</button>' +
    '<div class="lt-bubble-result" data-lt-skip></div>';
  document.body.appendChild(bubble);
  bubble.querySelector(".lt-bubble-btn").addEventListener("click", async (e) => {
    e.stopPropagation();
    if (!selectionText) return;
    const btn = bubble.querySelector(".lt-bubble-btn");
    const result = bubble.querySelector(".lt-bubble-result");
    btn.textContent = "...";
    result.textContent = "";
    try {
      const res = await chrome.runtime.sendMessage({ type: "translate-single", text: selectionText });
      if (res && res.ok) {
        result.textContent = res.result;
        btn.textContent = "已翻译";
      } else {
        result.textContent = "失败：" + (res && res.error ? res.error : "未知错误");
        btn.textContent = "重试";
      }
    } catch (err) {
      result.textContent = "失败：" + String(err);
      btn.textContent = "重试";
    }
  });
  return bubble;
}

function positionBubble(x, y) {
  ensureBubble();
  bubble.querySelector(".lt-bubble-result").textContent = "";
  bubble.querySelector(".lt-bubble-btn").textContent = "翻译";
  bubble.style.left = Math.min(x + 8, window.scrollX + window.innerWidth - 180) + "px";
  bubble.style.top = Math.max(window.scrollY + 4, y - 34) + "px";
  bubble.style.display = "flex";
}

function hideBubble() {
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
    setTimeout(() => {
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
