import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../apps/cosmic-pr-xy/appearance-settings.mjs", import.meta.url), "utf8");
const stored = new Map([["cosmicPrxyAppearanceV1", JSON.stringify({
  accent: "#55c9f2",
  background: "#111827",
  shape: "circle",
  effect: "flow",
  reduceMotion: false,
  animateBackground: true,
  loadingScreen: true
})]]);
const localStorage = {
  getItem: key => stored.has(key) ? stored.get(key) : null,
  setItem: (key, value) => stored.set(key, String(value)),
  removeItem: key => stored.delete(key)
};
const cssValues = new Map();
const makeContext = () => ({
  setTransform() {},
  clearRect() {},
  beginPath() {},
  arc() {},
  fill() {},
  stroke() {},
  moveTo() {},
  lineTo() {},
  closePath() {},
  fillRect() {},
  createRadialGradient() { return { addColorStop() {} }; },
  createLinearGradient() { return { addColorStop() {} }; },
  set fillStyle(value) {},
  set strokeStyle(value) {},
  set lineWidth(value) {},
  set shadowColor(value) {},
  set shadowBlur(value) {}
});
const context = makeContext();
const createElement = tag => {
  const element = {
    tagName: String(tag).toUpperCase(),
    className: "",
    hidden: false,
    checked: false,
    value: "",
    dataset: {},
    style: {},
    attributes: {},
    children: [],
    listeners: Object.create(null),
    setAttribute(name, value) { this.attributes[name] = String(value); },
    append(...nodes) { this.children.push(...nodes); },
    appendChild(node) { this.children.push(node); return node; },
    insertBefore(node) { this.children.unshift(node); return node; },
    addEventListener(name, callback) { this.listeners[name] = callback; },
    querySelector(selector) {
      return this.children.find(node => selector === ".cn-page-splash-detail" && node.className === "cn-page-splash-detail") || null;
    },
    getBoundingClientRect() { return { width: 1280, height: 800 }; },
    getContext() { return context; }
  };
  return element;
};
const appRoot = createElement("main");
const root = createElement("html");
root.style = { setProperty(name, value) { cssValues.set(name, value); } };
root.dataset = {};
const controls = new Map();
for (const id of [
  "cn-accent-picker", "cn-accent-hex", "cn-background-picker", "cn-background-hex",
  "cn-accent-reset", "cn-background-reset", "cn-reduced-motion",
  "cn-animate-background", "cn-loading-screen"
]) controls.set(id, createElement("input"));
const swatches = [
  { selector: "[data-accent-preset]", dataset: { accentPreset: "#ff9900" } },
  { selector: "[data-background-preset]", dataset: { backgroundPreset: "#05070d" } },
  { selector: "[data-interface-shape]", dataset: { interfaceShape: "boxed" } },
  { selector: "[data-background-effect]", dataset: { backgroundEffect: "aurora" } }
].map(item => {
  const button = createElement("button");
  Object.assign(button.dataset, item.dataset);
  button.selector = item.selector;
  return button;
});
const documentListeners = Object.create(null);
const document = {
  documentElement: root,
  visibilityState: "visible",
  getElementById(id) { return id === "cn-root" ? appRoot : controls.get(id) || null; },
  querySelectorAll(selector) { return swatches.filter(button => button.selector === selector); },
  createElement,
  addEventListener(name, callback) { documentListeners[name] = callback; }
};
const windowListeners = Object.create(null);
const cancelledFrames = [];
let nextFrame = 1;
const window = {
  devicePixelRatio: 1,
  innerWidth: 1280,
  innerHeight: 800,
  addEventListener(name, callback) { windowListeners[name] = callback; },
  dispatchEvent(event) {
    windowListeners[event.type]?.(event);
    return true;
  }
};
class CustomEvent {
  constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
}
const sandbox = {
  window, document, localStorage, CustomEvent,
  requestAnimationFrame: () => nextFrame++,
  cancelAnimationFrame: id => cancelledFrames.push(id),
  console, Math, JSON, String, Number, Object, Array, Set, Map
};

vm.runInNewContext(source, sandbox, { filename: "appearance-settings.mjs" });
const appearance = window.COSMIC_PRXY_APPEARANCE;
assert.ok(appearance, "Appearance preferences API should be installed");
assert.equal(appearance.settings.accent, "#55c9f2", "Saved accent should load on startup");
assert.equal(appearance.settings.background, "#111827", "Saved background should load on startup");
assert.equal(appearance.settings.shape, "circle", "Saved interface shape should load on startup");
assert.equal(appearance.settings.effect, "flow", "Saved background effect should load on startup");
assert.equal(cssValues.get("--accent"), "#55c9f2", "Accent should apply to the app immediately");
assert.equal(cssValues.get("--app-bg"), "#111827", "Background colour should apply immediately");

swatches.find(button => button.selector === "[data-accent-preset]").listeners.click();
assert.equal(appearance.settings.accent, "#ff9900", "Accent preset should update the active preference");
assert.equal(cssValues.get("--accent"), "#ff9900", "Accent preset should update app CSS variables");
assert.equal(JSON.parse(stored.get("cosmicPrxyAppearanceV1")).accent, "#ff9900",
  "Accent preset should persist to local storage");

swatches.find(button => button.selector === "[data-background-preset]").listeners.click();
assert.equal(appearance.settings.background, "#05070d", "Background preset should apply");
assert.equal(JSON.parse(stored.get("cosmicPrxyAppearanceV1")).background, "#05070d",
  "Background preset should persist");

swatches.find(button => button.selector === "[data-interface-shape]").listeners.click();
assert.equal(appearance.settings.shape, "boxed", "Interface shape selection should apply");
assert.equal(root.dataset.interfaceShape, "boxed", "Interface shape should update the root document");

swatches.find(button => button.selector === "[data-background-effect]").listeners.click();
assert.equal(appearance.settings.effect, "aurora", "Background effect selection should apply");
assert.equal(root.dataset.backgroundEffect, "aurora", "Background effect should be reflected in document styling");

const reducedMotion = controls.get("cn-reduced-motion");
reducedMotion.checked = true;
reducedMotion.listeners.change({ currentTarget: reducedMotion });
assert.equal(appearance.settings.reduceMotion, true, "Reduced-motion toggle should apply");
assert.ok(cancelledFrames.length > 0, "Reduced motion should cancel the animated background frame");

const splash = appRoot.children.find(node => node.className === "cn-page-splash");
assert.ok(splash, "A full-app loading splash should be created");
windowListeners["cosmic-prxy-loading-start"]({ detail: { label: "example.com" } });
assert.equal(splash.hidden, false, "Loading-start event should show the splash");
assert.equal(splash.querySelector(".cn-page-splash-detail").textContent, "Loading example.com…",
  "Loading splash should show the active page");
windowListeners["cosmic-prxy-loading-end"]();
assert.equal(splash.hidden, true, "Loading-end event should hide the splash");

appearance.reset();
assert.equal(appearance.settings.accent, "#ffffff", "Reset should restore white accent");
assert.equal(appearance.settings.background, "#080f1b", "Reset should restore default background");
assert.equal(appearance.settings.shape, "pill", "Reset should restore pill layout");
assert.equal(appearance.settings.effect, "none", "Reset should disable background effects");
console.log("Cosmic Pr-xy appearance persistence, live controls, motion and loading-screen tests passed.");
