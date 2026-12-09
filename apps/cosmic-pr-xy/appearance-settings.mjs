const STORAGE_KEY = "cosmicPrxyAppearanceV1";
const DEFAULTS = Object.freeze({
  accent: "#ffffff",
  background: "#080f1b",
  shape: "pill",
  effect: "none",
  reduceMotion: false,
  animateBackground: true,
  loadingScreen: true
});
const SHAPES = new Set(["boxed", "pill", "circle"]);
const EFFECTS = new Set(["none", "gradient", "flow", "meteors", "aurora", "plasma", "waves", "starfall"]);
const HEX = /^#[0-9a-fA-F]{6}$/;

function normalizeHex(value, fallback) {
  let text = String(value ?? "").trim();
  if (/^#[0-9a-fA-F]{3}$/.test(text)) {
    text = "#" + [...text.slice(1)].map(ch => ch + ch).join("");
  }
  return HEX.test(text) ? text.toLowerCase() : fallback;
}

function readSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return { ...DEFAULTS };
    return {
      accent: normalizeHex(stored.accent, DEFAULTS.accent),
      background: normalizeHex(stored.background, DEFAULTS.background),
      shape: SHAPES.has(stored.shape) ? stored.shape : DEFAULTS.shape,
      effect: EFFECTS.has(stored.effect) ? stored.effect : DEFAULTS.effect,
      reduceMotion: stored.reduceMotion === true,
      animateBackground: stored.animateBackground !== false,
      loadingScreen: stored.loadingScreen !== false
    };
  } catch (_) {
    return { ...DEFAULTS };
  }
}

const preferences = readSettings();
const root = document.documentElement;
const appRoot = document.getElementById("cn-root");
let canvas = null;
let context = null;
let animationFrame = 0;
let lastFrameAt = 0;
let particles = [];
let splash = null;
let activeLoadingLabel = "";

function rgb(hex) {
  const value = normalizeHex(hex, DEFAULTS.accent).slice(1);
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16)
  };
}

function rgba(hex, alpha) {
  const color = rgb(hex);
  return "rgba(" + color.r + "," + color.g + "," + color.b + "," + alpha + ")";
}

function contrastColour(hex) {
  const { r, g, b } = rgb(hex);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance > 0.62 ? "#091321" : "#ffffff";
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch (_) {
    const status = document.getElementById("cn-settings-status");
    if (status) status.textContent = "Could not save appearance settings in this browser.";
  }
}

function syncControls() {
  document.querySelectorAll("[data-accent-preset]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.accentPreset === preferences.accent));
  });
  document.querySelectorAll("[data-background-preset]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.backgroundPreset === preferences.background));
  });
  document.querySelectorAll("[data-interface-shape]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.interfaceShape === preferences.shape));
  });
  document.querySelectorAll("[data-background-effect]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.backgroundEffect === preferences.effect));
  });

  const accentPicker = document.getElementById("cn-accent-picker");
  const accentHex = document.getElementById("cn-accent-hex");
  const backgroundPicker = document.getElementById("cn-background-picker");
  const backgroundHex = document.getElementById("cn-background-hex");
  if (accentPicker) accentPicker.value = preferences.accent;
  if (accentHex) accentHex.value = preferences.accent;
  if (backgroundPicker) backgroundPicker.value = preferences.background;
  if (backgroundHex) backgroundHex.value = preferences.background;

  for (const [id, key] of [
    ["cn-reduced-motion", "reduceMotion"],
    ["cn-animate-background", "animateBackground"],
    ["cn-loading-screen", "loadingScreen"]
  ]) {
    const input = document.getElementById(id);
    if (input) input.checked = !!preferences[key];
  }
}

function applySettings() {
  root.style.setProperty("--accent", preferences.accent);
  root.style.setProperty("--accent-rgb", (() => {
    const color = rgb(preferences.accent);
    return color.r + "," + color.g + "," + color.b;
  })());
  root.style.setProperty("--accent-contrast", contrastColour(preferences.accent));
  root.style.setProperty("--app-bg", preferences.background);
  root.dataset.interfaceShape = preferences.shape;
  root.dataset.reduceMotion = String(preferences.reduceMotion);
  root.dataset.backgroundEffect = preferences.effect;
  syncControls();
  ensureCanvas();
  restartBackground();
  updateSplash();
}

function updatePreference(key, value) {
  if (!(key in DEFAULTS)) return;
  if (key === "accent" || key === "background") {
    const colour = normalizeHex(value, preferences[key]);
    preferences[key] = colour;
  } else if (key === "shape" && SHAPES.has(value)) {
    preferences.shape = value;
  } else if (key === "effect" && EFFECTS.has(value)) {
    preferences.effect = value;
  } else if (["reduceMotion", "animateBackground", "loadingScreen"].includes(key)) {
    preferences[key] = value === true;
  } else {
    return;
  }
  saveSettings();
  applySettings();
}

function ensureCanvas() {
  if (!appRoot || canvas) return;
  canvas = document.createElement("canvas");
  canvas.className = "cn-background-canvas";
  canvas.setAttribute("aria-hidden", "true");
  appRoot.insertBefore(canvas, appRoot.firstChild);
  context = canvas.getContext("2d", { alpha: true });
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas, { passive: true });
}

function resizeCanvas() {
  if (!canvas || !context || !appRoot) return;
  const rect = appRoot.getBoundingClientRect();
  const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const width = Math.max(1, Math.round(rect.width * ratio));
  const height = Math.max(1, Math.round(rect.height * ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawBackground(0);
}

function resetParticles() {
  const rect = appRoot?.getBoundingClientRect();
  const width = Math.max(1, rect?.width || window.innerWidth || 1);
  const height = Math.max(1, rect?.height || window.innerHeight || 1);
  const count = preferences.effect === "meteors" ? 24 :
    preferences.effect === "starfall" ? 75 : 64;
  particles = Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    speed: 0.12 + Math.random() * (preferences.effect === "meteors" ? 1.1 : 0.42),
    length: 10 + Math.random() * 38,
    radius: 0.6 + Math.random() * 1.5,
    phase: Math.random() * Math.PI * 2,
    drift: (Math.random() - 0.5) * 0.55
  }));
}

function drawGradient(width, height) {
  const glow = context.createRadialGradient(width * 0.5, height * 0.35, 0, width * 0.5, height * 0.35, Math.max(width, height) * 0.78);
  glow.addColorStop(0, rgba(preferences.accent, 0.22));
  glow.addColorStop(0.42, rgba(preferences.accent, 0.075));
  glow.addColorStop(1, rgba(preferences.accent, 0));
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);
}

function drawAurora(width, height, time) {
  for (let band = 0; band < 4; band++) {
    const baseY = height * (0.22 + band * 0.16);
    const phase = time * 0.00022 + band * 1.7;
    context.beginPath();
    context.moveTo(0, baseY);
    for (let x = 0; x <= width + 12; x += 12) {
      const wave = Math.sin(x * 0.0032 + phase) * height * 0.055 +
        Math.sin(x * 0.0013 - phase * 0.7) * height * 0.035;
      context.lineTo(x, baseY + wave);
    }
    context.lineTo(width, baseY + height * 0.17);
    context.lineTo(0, baseY + height * 0.17);
    context.closePath();
    const gradient = context.createLinearGradient(0, baseY - 30, 0, baseY + height * 0.2);
    gradient.addColorStop(0, rgba(preferences.accent, 0.012));
    gradient.addColorStop(0.5, rgba(preferences.accent, 0.085 - band * 0.012));
    gradient.addColorStop(1, rgba(preferences.accent, 0));
    context.fillStyle = gradient;
    context.fill();
  }
}

function drawPlasma(width, height, time) {
  for (let band = 0; band < 7; band++) {
    const phase = time * 0.00035 + band * 0.74;
    context.beginPath();
    for (let x = 0; x <= width + 10; x += 10) {
      const y = height * (0.24 + band * 0.085) +
        Math.sin(x * 0.004 + phase) * height * 0.07 +
        Math.sin(x * 0.0018 - phase * 1.4) * height * 0.04;
      if (x === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.strokeStyle = rgba(preferences.accent, 0.08);
    context.lineWidth = 2 + band * 0.25;
    context.shadowColor = rgba(preferences.accent, 0.22);
    context.shadowBlur = 12;
    context.stroke();
  }
  context.shadowBlur = 0;
}

function drawWaves(width, height, time) {
  for (let layer = 0; layer < 9; layer++) {
    const phase = time * 0.00018 + layer * 0.32;
    context.beginPath();
    for (let x = 0; x <= width + 8; x += 8) {
      const y = height * (0.40 + layer * 0.045) +
        Math.sin(x * 0.004 + phase) * (height * 0.035) +
        Math.sin(x * 0.0017 - phase) * (height * 0.045);
      if (x === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.strokeStyle = rgba(preferences.accent, 0.055 + (layer % 3) * 0.012);
    context.lineWidth = 1;
    context.stroke();
  }
}

function drawParticles(width, height, time) {
  if (!particles.length) resetParticles();
  for (const particle of particles) {
    if (preferences.effect === "flow") {
      const dx = Math.sin(particle.y * 0.005 + time * 0.00025 + particle.phase) * 0.55 + particle.drift;
      particle.x += dx;
      particle.y -= particle.speed * 0.12;
      if (particle.y < -4) particle.y = height + 4;
      if (particle.x < -4) particle.x = width + 4;
      if (particle.x > width + 4) particle.x = -4;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      context.fillStyle = rgba(preferences.accent, 0.20);
      context.fill();
    } else if (preferences.effect === "meteors") {
      particle.x -= particle.speed * 1.25;
      particle.y += particle.speed * 0.95;
      if (particle.x < -particle.length || particle.y > height + particle.length) {
        particle.x = Math.random() * width + width * 0.18;
        particle.y = -Math.random() * height * 0.3;
      }
      context.beginPath();
      context.moveTo(particle.x, particle.y);
      context.lineTo(particle.x + particle.length, particle.y - particle.length * 0.7);
      context.strokeStyle = rgba(preferences.accent, 0.28);
      context.lineWidth = 1.1;
      context.stroke();
    } else {
      particle.y += particle.speed * 0.42;
      particle.x += Math.sin(time * 0.00025 + particle.phase) * 0.16;
      if (particle.y > height + 3) {
        particle.y = -3;
        particle.x = Math.random() * width;
      }
      context.beginPath();
      context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      context.fillStyle = rgba(preferences.accent, 0.24);
      context.fill();
    }
  }
}

function drawBackground(time) {
  if (!context || !canvas || preferences.effect === "none") {
    if (context && canvas) context.clearRect(0, 0, canvas.width, canvas.height);
    return;
  }
  const rect = appRoot.getBoundingClientRect();
  const width = rect.width || window.innerWidth;
  const height = rect.height || window.innerHeight;
  context.clearRect(0, 0, width, height);
  if (preferences.effect === "gradient") drawGradient(width, height);
  else if (preferences.effect === "flow" || preferences.effect === "meteors" || preferences.effect === "starfall") drawParticles(width, height, time);
  else if (preferences.effect === "aurora") drawAurora(width, height, time);
  else if (preferences.effect === "plasma") drawPlasma(width, height, time);
  else if (preferences.effect === "waves") drawWaves(width, height, time);
}

function stopBackground() {
  if (animationFrame) cancelAnimationFrame(animationFrame);
  animationFrame = 0;
  lastFrameAt = 0;
}

function backgroundShouldAnimate() {
  return !["none", "gradient"].includes(preferences.effect) &&
    preferences.animateBackground &&
    !preferences.reduceMotion &&
    document.visibilityState !== "hidden";
}

function animate(time) {
  if (!backgroundShouldAnimate()) {
    animationFrame = 0;
    drawBackground(0);
    return;
  }
  // Cap decorative canvas drawing at about 30fps to keep laptop fan and
  // battery use reasonable while leaving tab/page navigation untouched.
  if (time - lastFrameAt < 33) {
    animationFrame = requestAnimationFrame(animate);
    return;
  }
  lastFrameAt = time;
  drawBackground(time);
  animationFrame = requestAnimationFrame(animate);
}

function restartBackground() {
  stopBackground();
  resetParticles();
  drawBackground(0);
  if (backgroundShouldAnimate()) animationFrame = requestAnimationFrame(animate);
}

function ensureSplash() {
  if (splash) return;
  if (!appRoot) return;
  splash = document.createElement("div");
  splash.className = "cn-page-splash";
  splash.hidden = true;
  splash.setAttribute("role", "status");
  splash.setAttribute("aria-live", "polite");
  const mark = document.createElement("div");
  mark.className = "cn-page-splash-mark";
  mark.textContent = "C";
  const title = document.createElement("strong");
  title.textContent = "Opening page";
  const detail = document.createElement("span");
  detail.className = "cn-page-splash-detail";
  detail.textContent = "Connecting to the selected route…";
  const spinner = document.createElement("i");
  spinner.className = "cn-page-splash-spinner";
  spinner.setAttribute("aria-hidden", "true");
  splash.append(mark, title, detail, spinner);
  (document.getElementById("cn-view") || appRoot).appendChild(splash);
}

function updateSplash() {
  ensureSplash();
  if (!splash) return;
  const visible = preferences.loadingScreen && !!activeLoadingLabel;
  splash.hidden = !visible;
  if (visible) {
    const detail = splash.querySelector(".cn-page-splash-detail");
    if (detail) detail.textContent = "Loading " + activeLoadingLabel + "…";
  }
}

function finishLoadingSplash() {
  activeLoadingLabel = "";
  updateSplash();
}

function bindColourInput(pickerId, hexId, preferenceKey) {
  const picker = document.getElementById(pickerId);
  const hex = document.getElementById(hexId);
  if (picker) {
    picker.addEventListener("input", () => updatePreference(preferenceKey, picker.value));
  }
  if (hex) {
    hex.addEventListener("input", () => {
      const value = String(hex.value || "").trim();
      if (HEX.test(value) || /^#[0-9a-fA-F]{3}$/.test(value)) {
        updatePreference(preferenceKey, value);
      }
    });
    hex.addEventListener("change", () => {
      if (!HEX.test(hex.value) && !/^#[0-9a-fA-F]{3}$/.test(hex.value)) syncControls();
    });
  }
}

function bindControls() {
  document.querySelectorAll("[data-accent-preset]").forEach(button => {
    button.addEventListener("click", () => updatePreference("accent", button.dataset.accentPreset));
  });
  document.querySelectorAll("[data-background-preset]").forEach(button => {
    button.addEventListener("click", () => updatePreference("background", button.dataset.backgroundPreset));
  });
  document.querySelectorAll("[data-interface-shape]").forEach(button => {
    button.addEventListener("click", () => updatePreference("shape", button.dataset.interfaceShape));
  });
  document.querySelectorAll("[data-background-effect]").forEach(button => {
    button.addEventListener("click", () => updatePreference("effect", button.dataset.backgroundEffect));
  });

  bindColourInput("cn-accent-picker", "cn-accent-hex", "accent");
  bindColourInput("cn-background-picker", "cn-background-hex", "background");
  document.getElementById("cn-accent-reset")?.addEventListener("click", () => updatePreference("accent", DEFAULTS.accent));
  document.getElementById("cn-background-reset")?.addEventListener("click", () => updatePreference("background", DEFAULTS.background));

  for (const [id, key] of [
    ["cn-reduced-motion", "reduceMotion"],
    ["cn-animate-background", "animateBackground"],
    ["cn-loading-screen", "loadingScreen"]
  ]) {
    document.getElementById(id)?.addEventListener("change", event => updatePreference(key, event.currentTarget.checked));
  }

  window.addEventListener("cosmic-prxy-loading-start", event => {
    activeLoadingLabel = String(event?.detail?.label || "your page").slice(0, 120);
    updateSplash();
  });
  window.addEventListener("cosmic-prxy-loading-end", finishLoadingSplash);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") stopBackground();
    else restartBackground();
  });
}

ensureCanvas();
ensureSplash();
bindControls();
applySettings();

window.COSMIC_PRXY_APPEARANCE = Object.freeze({
  get settings() { return { ...preferences }; },
  reset() {
    Object.assign(preferences, DEFAULTS);
    saveSettings();
    applySettings();
  }
});
