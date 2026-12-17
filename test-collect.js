#!/usr/bin/env node
"use strict";

// Regression test for the text-node collector in content.js.
//
// It does NOT copy the skip logic. It slices the REAL source of MIN_LEN/MAX_LEN,
// nodeOK(), SKIP_SEL, collectNodes() and orderFromViewport() out of content.js
// and runs it against a tiny mock DOM. That way, if someone removes `textarea`
// from SKIP_SEL or drops the `isContentEditable` guard, this test fails.
//
// Run:  node test-collect.js
// Override the source file (used to prove the test catches regressions):
//       LT_CONTENT_JS=./broken.js node test-collect.js

const fs = require("fs");
const path = require("path");
const assert = require("assert");

const sourcePath = process.env.LT_CONTENT_JS || path.join(__dirname, "content.js");
const src = fs.readFileSync(sourcePath, "utf8");

function grab(from, to) {
  const a = src.indexOf(from);
  const b = to == null ? src.length : src.indexOf(to, a);
  if (a < 0 || b < 0 || b <= a) {
    throw new Error(`Could not locate source between "${from}" and "${to}"`);
  }
  return src.slice(a, b);
}

// Real source, extracted by stable markers. Keep these markers in content.js.
const realConstants = grab("const MIN_LEN = 2;", "const sleep =");
const realHelpers = grab("function stripNonWords", "// --- which text nodes to translate");
const realSkipAndNodeOK = grab("const SKIP_SEL =", "// UI chrome =");
const realCollectNodes = grab("function collectNodes()", "// --- attribute units");
const realOrderFromViewport = grab("function orderFromViewport", "// --- rendering");

const harness = new Function(
  "document, NodeFilter, window, getComputedStyle, translatedNodes",
  [
    realConstants,
    realHelpers,
    realSkipAndNodeOK,
    realOrderFromViewport,
    realCollectNodes,
    "return { collectNodes, nodeOK, SKIP_SEL, setSkipRules: (s) => { USER_SKIP_SEL = s; } };"
  ].join("\n")
);

// --- tiny mock DOM -------------------------------------------------------
const NodeFilter = { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 };

function makeElement(tag, opts = {}) {
  return {
    tagName: tag.toUpperCase(),
    isContentEditable: !!opts.contentEditable,
    _attrs: Object.assign({}, opts.attrs || {}),
    _class: opts.className || "",
    children: [],
    parentElement: null,
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this._attrs, name) ? this._attrs[name] : null;
    },
    hasAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this._attrs, name);
    },
    getBoundingClientRect() {
      return { top: 10, bottom: 30, width: 120, height: 20 };
    },
    closest(sel) {
      let cur = this;
      while (cur) {
        if (matchesSelector(cur, sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
  };
}

function makeText(value, parent) {
  return { nodeValue: value, parentElement: parent || null };
}

function append(parent, child) {
  child.parentElement = parent;
  parent.children.push(child);
  return child;
}

function matchesSelector(el, sel) {
  for (const raw of sel.split(",")) {
    const s = raw.trim();
    if (!s) continue;
    if (/^[a-z][a-z0-9-]*$/i.test(s)) {
      if (el.tagName === s.toUpperCase()) return true;
    } else if (s[0] === ".") {
      const cls = s.slice(1);
      if ((el._class || "").split(/\s+/).includes(cls)) return true;
    } else if (s[0] === "[") {
      const m = s.match(/^\[([^\]=]+)(?:=['"]?([^\]'"]*)['"]?)?\]$/);
      if (m) {
        const attr = m[1], val = m[2];
        if (val === undefined && el.hasAttribute(attr)) return true;
        if (val !== undefined && el.getAttribute(attr) === val) return true;
      }
    }
  }
  return false;
}

function visit(node, out) {
  if (Array.isArray(node.children)) {
    for (const c of node.children) visit(c, out);
  } else if (typeof node.nodeValue === "string") {
    out.push(node);
  }
}

function makeDocument(body) {
  return {
    body,
    documentElement: body,
    createTreeWalker(root, whatToShow, filter) {
      const nodes = [];
      visit(root, nodes);
      let idx = -1;
      let current = null;
      return {
        nextNode() {
          idx++;
          while (idx < nodes.length) {
            const n = nodes[idx];
            if (filter.acceptNode(n) === NodeFilter.FILTER_ACCEPT) {
              current = n;
              return n;
            }
            idx++;
          }
          return null;
        },
        get currentNode() { return current; }
      };
    }
  };
}

const getComputedStyle = () => ({ visibility: "visible", display: "block", opacity: "1" });
const win = { scrollY: 0 };
const translatedNodes = new Map();

const { collectNodes, SKIP_SEL } = harness(
  makeDocument(makeElement("body")), // replaced per case below
  NodeFilter,
  win,
  getComputedStyle,
  translatedNodes
);

// collectNodes closes over the `document` passed to the harness. Rebuild the
// harness per case so each fixture gets its own document.
function collectWith(body, skipRules) {
  const api = harness(makeDocument(body), NodeFilter, win, getComputedStyle, new Map());
  if (skipRules) api.setSkipRules(skipRules);
  return api.collectNodes().map((n) => n.nodeValue);
}

// --- cases ---------------------------------------------------------------
let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log("PASS  " + name);
  } catch (e) {
    failed++;
    console.log("FAIL  " + name + "\n      " + e.message);
  }
}

const PROSE = "This is ordinary prose that should be translated normally";

check("SKIP_SEL covers textarea and contenteditable", () => {
  assert(/textarea/.test(SKIP_SEL), "SKIP_SEL lost `textarea`");
  assert(/isContentEditable/.test(grab("function nodeOK", "// UI chrome =")),
    "nodeOK lost the isContentEditable guard");
});

check("same fixture: plain <p> collects, textarea + contenteditable skip (exactly ['secret'])", () => {
  // All three nodes hold the SAME string, so one assertion proves three things:
  // a dead walker yields [], a skip regression yields two or three "secret"s.
  // Only a live walker that skips correctly yields exactly one.
  const body = makeElement("body");
  const p = append(body, makeElement("p"));
  append(p, makeText("secret"));
  const ta = append(body, makeElement("textarea"));
  append(ta, makeText("secret"));
  const span = append(body, makeElement("span", { contentEditable: true }));
  append(span, makeText("secret"));
  const got = collectWith(body);
  assert.deepStrictEqual(got, ["secret"], `expected ['secret'], got ${JSON.stringify(got)}`);
});

check("custom skip rules: .stat-card skipped when on, collected when off", () => {
  const body = makeElement("body");
  const card = append(body, makeElement("div", { className: "stat-card" }));
  append(card, makeText("stat card label"));
  const plain = append(body, makeElement("p"));
  append(plain, makeText(PROSE));

  // Rules off (default): both nodes collected.
  assert.deepStrictEqual(collectWith(body), ["stat card label", PROSE]);
  // Rules on with ".stat-card": card skipped, prose still collected.
  assert.deepStrictEqual(collectWith(body, ".stat-card"), [PROSE]);
});

check("control: normal prose IS collected, secret still excluded", () => {
  const body = makeElement("body");
  const p = append(body, makeElement("p"));
  append(p, makeText(PROSE));
  const ta = append(body, makeElement("textarea"));
  append(ta, makeText("secret"));
  const span = append(body, makeElement("span", { contentEditable: true }));
  append(span, makeText("secret"));
  const got = collectWith(body);
  assert.deepStrictEqual(got, [PROSE], `expected [${JSON.stringify(PROSE)}], got ${JSON.stringify(got)}`);
});

console.log("");
if (failed) {
  console.log(failed + " test(s) failed");
  process.exit(1);
} else {
  console.log("all tests passed");
}
