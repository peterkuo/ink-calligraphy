'use strict';

const el = id => document.getElementById(id);
const langStorageKey = 'ink-calligraphy.language';
const stateStorageKey = 'ink-calligraphy.state.v1';
const SCHEMA_VERSION = 1;
const MAX_STROKES = 220;
const MAX_POINTS_PER_STROKE = 900;

const languageSelect = el('language');
const helpDialog = el('helpDialog');
const sheetBackdrop = el('sheetBackdrop');
const toastEl = el('toast');
const toastMsg = el('toastMsg');
const toastUndoBtn = el('toastUndo');

const bgCanvas = el('bgCanvas');
const inkCanvas = el('inkCanvas');
const paperFrame = el('paperFrame');
const bgCtx = bgCanvas.getContext('2d');
const inkCtx = inkCanvas.getContext('2d');
const savedLayer = document.createElement('canvas');
const savedCtx = savedLayer.getContext('2d');

// App state (single source of truth; vector strokes are normalized [0..1])
let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(langStorageKey)); } catch {}

let strokes = [];
let redoStack = [];
let activeStroke = null;
let activePointerId = null;
let liveRafId = 0;
let demoRafId = 0;
let lastClearedSnapshot = null;
let toastTimer = 0;
let activeSheet = null;
let lastTrigger = null;
let canvasPxSize = 600;
let persistTimer = 0;

let settings = {
  charList: [...InkEngine.CLASSIC_CHARS],
  charIndex: 0,
  grid: 'mi',
  traceOpacity: 0.28,
  ink: 'black',
  size: 26,
  bleed: 0.45,
  dry: 0.55,
  exportGrid: false,
  exportSeal: true,
  sealText: '墨'
};

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function t(key) {
  const dict = messages[currentLang()] || messages.en;
  return dict[key] ?? messages.en[key] ?? key;
}

let baseRaw = null;
function safeLoadState() {
  try {
    const raw = localStorage.getItem(stateStorageKey);
    baseRaw = raw;
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || data.schemaVersion !== SCHEMA_VERSION) return;
    if (data.settings && typeof data.settings === 'object') {
      const s = data.settings;
      if (Array.isArray(s.charList) && s.charList.length > 0 && s.charList.every(c => typeof c === 'string' && c.length > 0)) {
        settings.charList = s.charList.slice(0, 12);
      }
      if (Number.isInteger(s.charIndex) && s.charIndex >= 0 && s.charIndex < settings.charList.length) {
        settings.charIndex = s.charIndex;
      }
      if (InkEngine.GRID_MODES.includes(s.grid)) settings.grid = s.grid;
      if (typeof s.traceOpacity === 'number' && Number.isFinite(s.traceOpacity)) {
        settings.traceOpacity = Math.max(0, Math.min(0.7, s.traceOpacity));
      }
      if (InkEngine.INK_TONES.some(i => i.id === s.ink)) settings.ink = s.ink;
      if (typeof s.size === 'number' && Number.isFinite(s.size)) {
        settings.size = Math.max(8, Math.min(52, Math.round(s.size)));
      }
      if (typeof s.bleed === 'number' && Number.isFinite(s.bleed)) {
        settings.bleed = Math.max(0, Math.min(1, s.bleed));
      }
      if (typeof s.dry === 'number' && Number.isFinite(s.dry)) {
        settings.dry = Math.max(0, Math.min(1, s.dry));
      }
      if (typeof s.exportGrid === 'boolean') settings.exportGrid = s.exportGrid;
      if (typeof s.exportSeal === 'boolean') settings.exportSeal = s.exportSeal;
      if (typeof s.sealText === 'string') settings.sealText = s.sealText.slice(0, 2);
    }
    if (Array.isArray(data.strokes)) {
      strokes = sanitizeStrokes(data.strokes);
      strokes.forEach((s, i) => strokeKeys.set(s, savedId(data, i)));
    }
  } catch {
    // Ignore corrupted storage and proceed with clean defaults.
  }
}

function sanitizeStroke(st) {
  if (!st || typeof st !== 'object' || !Array.isArray(st.pts) || st.pts.length === 0) return null;
  const pts = [];
  for (let i = 0; i < Math.min(st.pts.length, MAX_POINTS_PER_STROKE); i++) {
    const p = st.pts[i];
    if (!p || typeof p.x !== 'number' || typeof p.y !== 'number' ||
        !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    pts.push({
      x: Math.max(-0.05, Math.min(1.05, Math.round(p.x * 10000) / 10000)),
      y: Math.max(-0.05, Math.min(1.05, Math.round(p.y * 10000) / 10000)),
      t: typeof p.t === 'number' && Number.isFinite(p.t) ? Math.round(p.t) : i * 12,
      p: typeof p.p === 'number' && Number.isFinite(p.p) ? Math.max(0, Math.min(1, Math.round(p.p * 1000) / 1000)) : 0.5,
      hw: p.hw === true
    });
  }
  if (!pts.length) return null;
  return {
    pts,
    size: typeof st.size === 'number' && Number.isFinite(st.size) ? Math.max(8, Math.min(52, st.size)) : 24,
    ink: InkEngine.INK_TONES.some(i => i.id === st.ink) ? st.ink : 'black',
    bleed: typeof st.bleed === 'number' && Number.isFinite(st.bleed) ? Math.max(0, Math.min(1, st.bleed)) : 0.45,
    dry: typeof st.dry === 'number' && Number.isFinite(st.dry) ? Math.max(0, Math.min(1, st.dry)) : 0.55,
    seed: Number.isInteger(st.seed) ? st.seed : 4201
  };
}

function sanitizeStrokes(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (let i = 0; i < Math.min(list.length, MAX_STROKES); i++) {
    const clean = sanitizeStroke(list[i]);
    if (clean) out.push(clean);
  }
  return out;
}

// Preserve stroke identity separately from the portable JSON drawing format.
const strokeKeys = new WeakMap();
let known = new Set();
let savedSettings = {};
let lastWrite = null;
let removed = false;
let pending = false;
let saving = false;
const settle = () => new Promise(resolve => setTimeout(resolve, 15));

function strokeId(s) {
  if (!strokeKeys.has(s)) strokeKeys.set(s, crypto.randomUUID());
  return strokeKeys.get(s);
}

function savedId(data, index) {
  return typeof data.strokeIds?.[index] === 'string' ? data.strokeIds[index] : 'legacy-' + index;
}

function writeInk() {
  const raw = localStorage.getItem(stateStorageKey);
  if (removed || (!raw && baseRaw)) throw Error('Drawing removed');
  let disk;
  try { disk = raw && JSON.parse(raw); }
  catch (error) { if (raw !== baseRaw) throw error; }
  if (raw !== baseRaw && (!Array.isArray(disk?.strokes) || disk.schemaVersion !== SCHEMA_VERSION)) {
    throw Error('Unrecognized drawing');
  }
  const previous = Array.isArray(disk?.strokes) ? disk.strokes : [];
  const merged = new Map(previous.map((stroke, i) => [savedId(disk, i), stroke]));
  if (merged.size !== previous.length) throw Error('Duplicate stroke');
  const local = new Map(strokes.slice(-MAX_STROKES).map(s => [strokeId(s), s]));
  // Undo or clear removes only visible strokes, never another tab's additions.
  for (const id of known) if (!local.has(id)) merged.delete(id);
  for (const [id, s] of local) if (!known.has(id)) merged.set(id, s);
  if (merged.size > MAX_STROKES) throw Error('Drawing full');
  const prefs = { ...disk?.settings };
  for (const key of Object.keys(settings)) {
    if (!(key in prefs) || JSON.stringify(savedSettings[key]) !== JSON.stringify(settings[key])) prefs[key] = settings[key];
  }
  const parent = disk?.revision || '';
  const revision = crypto.randomUUID();
  const payload = JSON.stringify({
    schemaVersion: SCHEMA_VERSION, settings: prefs, strokes: [...merged.values()],
    strokeIds: [...merged.keys()], parent, revision
  });
  localStorage.setItem(stateStorageKey, payload);
  lastWrite = { revision, parent, known, savedSettings, baseRaw };
  baseRaw = payload;
  known = new Set(local.keys());
  savedSettings = structuredClone(settings);
}

async function saveStateNow() {
  clearTimeout(persistTimer);
  persistTimer = 0;
  pending = true;
  if (saving) return;
  saving = true;
  try {
    while (pending && !persistTimer) {
      await navigator.locks.request(stateStorageKey, async () => {
        await settle();
        writeInk();
        pending = false;
        await settle();
      });
    }
  } catch {
    showToast(t('inkUnsaved') + ' · ' + t('backupJson'), { durationMs: 4800 });
  } finally { saving = false; }
}

function scheduleSave() {
  pending = true;
  clearTimeout(persistTimer);
  persistTimer = setTimeout(saveStateNow, 180);
}

window.addEventListener('storage', event => {
  if (event.key !== stateStorageKey && event.key !== null) return;
  try {
    if (event.newValue !== localStorage.getItem(stateStorageKey) || event.newValue === baseRaw) return;
    const own = lastWrite;
    lastWrite = null;
    if (!event.newValue) {
      removed = true;
      return;
    }
    const peer = JSON.parse(event.newValue);
    if (own && peer.revision && peer.revision !== own.revision && peer.parent === own.parent) {
      known = own.known;
      savedSettings = own.savedSettings;
      baseRaw = own.baseRaw;
      scheduleSave();
    }
  } catch { /* Recheck the current bytes on the next save. */ }
});

window.addEventListener('beforeunload', event => {
  if (!pending) return;
  event.preventDefault();
  event.returnValue = true;
});

// Top-layer Toast with optional Undo button (R098 + R099)
function showToast(message, options = {}) {
  if (!toastEl || !toastMsg) return;
  clearTimeout(toastTimer);
  toastMsg.textContent = String(message ?? '');
  if (toastUndoBtn) {
    if (typeof options.onUndo === 'function') {
      toastUndoBtn.hidden = false;
      toastUndoBtn.onclick = () => {
        const fn = options.onUndo;
        hideToast();
        fn();
      };
    } else {
      toastUndoBtn.hidden = true;
      toastUndoBtn.onclick = null;
    }
  }
  if (typeof toastEl.showPopover === 'function') {
    try { if (toastEl.matches(':popover-open')) toastEl.hidePopover(); } catch {}
    try { toastEl.showPopover(); } catch {}
  }
  toastEl.classList.add('show');
  const duration = options.durationMs ?? (options.onUndo ? 4500 : 1900);
  toastTimer = setTimeout(hideToast, duration);
}

function hideToast() {
  clearTimeout(toastTimer);
  if (!toastEl) return;
  toastEl.classList.remove('show');
  if (typeof toastEl.hidePopover === 'function') {
    try { if (toastEl.matches(':popover-open')) toastEl.hidePopover(); } catch {}
  }
}

// Global error guard (never leave a silent white screen)
window.addEventListener('error', () => {
  showToast(t('invalidJsonToast'), { durationMs: 2800 });
});
window.addEventListener('unhandledrejection', () => {
  showToast(t('updateFailed'), { durationMs: 2800 });
});

// Canvas layout & rendering
function updateGridIcon(grid) {
  const icon = el('gridIcon');
  if (!icon) return;
  icon.replaceChildren();
  const ns = 'http://www.w3.org/2000/svg';
  const rect = document.createElementNS(ns, 'rect');
  rect.setAttribute('x', '3.5');
  rect.setAttribute('y', '3.5');
  rect.setAttribute('width', '17');
  rect.setAttribute('height', '17');
  rect.setAttribute('rx', '1.5');
  icon.append(rect);
  const addLine = (x1, y1, x2, y2, dashed = true) => {
    const l = document.createElementNS(ns, 'line');
    l.setAttribute('x1', String(x1));
    l.setAttribute('y1', String(y1));
    l.setAttribute('x2', String(x2));
    l.setAttribute('y2', String(y2));
    if (dashed) l.setAttribute('stroke-dasharray', '2 2');
    l.setAttribute('opacity', '0.7');
    icon.append(l);
  };
  if (grid === 'mi' || grid === 'tian') {
    addLine(12, 3.5, 12, 20.5);
    addLine(3.5, 12, 20.5, 12);
  }
  if (grid === 'mi') {
    addLine(3.5, 3.5, 20.5, 20.5);
    addLine(20.5, 3.5, 3.5, 20.5);
  }
  if (grid === 'jiu') {
    addLine(9.1, 3.5, 9.1, 20.5);
    addLine(14.9, 3.5, 14.9, 20.5);
    addLine(3.5, 9.1, 20.5, 9.1);
    addLine(3.5, 14.9, 20.5, 14.9);
  }
}

function resizeCanvases() {
  const rect = paperFrame.getBoundingClientRect();
  const cssSize = Math.max(240, Math.round(rect.width || 360));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const nextPx = Math.min(2048, Math.max(240, Math.round(cssSize * dpr)));
  canvasPxSize = nextPx;

  bgCanvas.width = nextPx;
  bgCanvas.height = nextPx;
  inkCanvas.width = nextPx;
  inkCanvas.height = nextPx;
  savedLayer.width = nextPx;
  savedLayer.height = nextPx;

  renderBackground();
  rebuildSavedLayer();
  blitInk();
}

function renderBackground() {
  const char = settings.charList[settings.charIndex] || '';
  InkEngine.drawBackground(bgCtx, canvasPxSize, {
    grid: settings.grid,
    char,
    traceOpacity: settings.traceOpacity
  });
}

function rebuildSavedLayer() {
  InkEngine.renderAllStrokes(savedCtx, canvasPxSize, strokes);
}

function blitInk() {
  inkCtx.clearRect(0, 0, canvasPxSize, canvasPxSize);
  inkCtx.drawImage(savedLayer, 0, 0);
  if (activeStroke) {
    InkEngine.renderStroke(inkCtx, canvasPxSize, activeStroke);
  }
}

function syncToolbarUI() {
  const currentChar = settings.charList[settings.charIndex] || '永';
  el('templateChar').textContent = settings.traceOpacity > 0 ? currentChar : '字';
  el('templateBtn').setAttribute('aria-label', `${t('copybook')}: ${currentChar}`);
  el('undoBtn').disabled = strokes.length === 0;
  el('redoBtn').disabled = redoStack.length === 0;
  updateGridIcon(settings.grid);
  const ink = InkEngine.getInk(settings.ink);
  const swatch = el('brushSwatch');
  swatch.style.background = ink.hex;
  const dotSize = Math.round(10 + ((settings.size - 8) / 44) * 14);
  swatch.style.width = dotSize + 'px';
  swatch.style.height = dotSize + 'px';
  syncSheetActiveStates();
}

function syncSheetActiveStates() {
  const curChar = settings.charList[settings.charIndex] || '';
  for (const btn of el('charPresets').querySelectorAll('button')) {
    btn.classList.toggle('active', btn.dataset.char === curChar);
    btn.setAttribute('aria-pressed', String(btn.dataset.char === curChar));
  }
  for (const btn of el('opacityBtns').querySelectorAll('button')) {
    const active = Math.abs(Number(btn.dataset.val) - settings.traceOpacity) < 0.02;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  for (const btn of el('gridBtns').querySelectorAll('button')) {
    const active = btn.dataset.grid === settings.grid;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  for (const btn of el('inkBtns').querySelectorAll('button')) {
    const active = btn.dataset.ink === settings.ink;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  el('sizeRange').value = String(settings.size);
  el('sizeVal').textContent = String(settings.size);
  el('bleedRange').value = String(Math.round(settings.bleed * 100));
  el('bleedVal').textContent = Math.round(settings.bleed * 100) + '%';
  el('dryRange').value = String(Math.round(settings.dry * 100));
  el('dryVal').textContent = Math.round(settings.dry * 100) + '%';
  el('exportGrid').checked = settings.exportGrid;
  el('exportSeal').checked = settings.exportSeal;
  el('sealText').value = settings.sealText;
  el('sealText').disabled = !settings.exportSeal;
  if (activeSheet === 'brushSheet') {
    InkEngine.renderBrushPreview(el('brushPreview'), settings);
  }
}

// Sheet management (accessible modal overlays without conflicting with Help <dialog>)
function openSheet(id, triggerEl) {
  closeSheet();
  const sheet = el(id);
  if (!sheet) return;
  activeSheet = id;
  lastTrigger = triggerEl || document.activeElement;
  sheetBackdrop.hidden = false;
  sheet.hidden = false;
  if (triggerEl?.hasAttribute('aria-expanded')) triggerEl.setAttribute('aria-expanded', 'true');
  if (id === 'brushSheet') {
    requestAnimationFrame(() => InkEngine.renderBrushPreview(el('brushPreview'), settings));
  }
  sheet.querySelector('button, input')?.focus({ preventScroll: true });
}

function closeSheet() {
  if (!activeSheet) return;
  const sheet = el(activeSheet);
  if (sheet) sheet.hidden = true;
  sheetBackdrop.hidden = true;
  if (lastTrigger?.hasAttribute('aria-expanded')) lastTrigger.setAttribute('aria-expanded', 'false');
  activeSheet = null;
  if (lastTrigger && typeof lastTrigger.focus === 'function') {
    lastTrigger.focus({ preventScroll: true });
  }
  lastTrigger = null;
}

// Demo animation (Eight Principles of Yong 永字八法)
function cancelDemo() {
  if (demoRafId) {
    cancelAnimationFrame(demoRafId);
    demoRafId = 0;
  }
}

function playDemoYong() {
  cancelDemo();
  closeSheet();
  if (strokes.length > 0) {
    lastClearedSnapshot = strokes.slice();
    strokes = [];
    redoStack = [];
  }
  // Ensure tracing guide shows 永 for educational clarity
  const yongIdx = settings.charList.indexOf('永');
  if (yongIdx === -1) {
    settings.charList = ['永', ...settings.charList.slice(0, 9)];
    settings.charIndex = 0;
    buildCharPresetButtons();
  } else {
    settings.charIndex = yongIdx;
  }
  if (settings.traceOpacity === 0) settings.traceOpacity = 0.22;
  renderBackground();
  rebuildSavedLayer();
  blitInk();
  syncToolbarUI();

  const demoStrokes = InkEngine.createDemoYongStrokes(settings.ink);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    strokes = demoStrokes;
    rebuildSavedLayer();
    blitInk();
    syncToolbarUI();
    scheduleSave();
    return;
  }

  let sIdx = 0;
  let ptIdx = 0;
  let lastTick = performance.now();

  function step(now) {
    const dt = now - lastTick;
    if (dt >= 16) {
      lastTick = now;
      const cur = demoStrokes[sIdx];
      ptIdx += 2;
      if (ptIdx >= cur.pts.length) {
        strokes.push(cur);
        InkEngine.renderStroke(savedCtx, canvasPxSize, cur);
        sIdx++;
        ptIdx = 0;
        activeStroke = null;
        blitInk();
        syncToolbarUI();
        if (sIdx >= demoStrokes.length) {
          demoRafId = 0;
          scheduleSave();
          return;
        }
      } else {
        activeStroke = { ...cur, pts: cur.pts.slice(0, ptIdx) };
        blitInk();
      }
    }
    demoRafId = requestAnimationFrame(step);
  }
  demoRafId = requestAnimationFrame(step);
}

// Pointer event brush input
function pointerToNorm(e) {
  const rect = inkCanvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / Math.max(1, rect.width);
  const y = (e.clientY - rect.top) / Math.max(1, rect.height);
  const isPen = e.pointerType === 'pen';
  const hw = isPen && typeof e.pressure === 'number' && e.pressure > 0;
  return {
    x: Math.max(-0.04, Math.min(1.04, x)),
    y: Math.max(-0.04, Math.min(1.04, y)),
    t: e.timeStamp || performance.now(),
    p: hw ? e.pressure : 0.5,
    hw
  };
}

function scheduleLiveDraw() {
  if (liveRafId) return;
  liveRafId = requestAnimationFrame(() => {
    liveRafId = 0;
    blitInk();
  });
}

inkCanvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  if (activePointerId !== null) return;
  cancelDemo();
  e.preventDefault();
  try { inkCanvas.setPointerCapture(e.pointerId); } catch {}
  activePointerId = e.pointerId;
  const pt = pointerToNorm(e);
  activeStroke = {
    pts: [pt],
    size: settings.size,
    ink: settings.ink,
    bleed: settings.bleed,
    dry: settings.dry,
    seed: (Date.now() & 0xfffffff) ^ (strokes.length * 131)
  };
  scheduleLiveDraw();
});

inkCanvas.addEventListener('pointermove', e => {
  if (e.pointerId !== activePointerId || !activeStroke) return;
  e.preventDefault();
  const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
  let added = false;
  for (const ev of events) {
    if (activeStroke.pts.length >= MAX_POINTS_PER_STROKE) break;
    const pt = pointerToNorm(ev);
    const prev = activeStroke.pts[activeStroke.pts.length - 1];
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    if (dist < 0.0012 && (pt.t - prev.t) < 16) continue;
    activeStroke.pts.push(pt);
    added = true;
  }
  if (added) scheduleLiveDraw();
});

function finishStroke(e) {
  if (e && e.pointerId !== activePointerId) return;
  if (activePointerId !== null) {
    try { inkCanvas.releasePointerCapture(activePointerId); } catch {}
  }
  activePointerId = null;
  if (!activeStroke) return;
  const committed = activeStroke;
  activeStroke = null;
  if (strokes.length >= MAX_STROKES) strokes.shift();
  strokes.push(committed);
  redoStack = [];
  InkEngine.renderStroke(savedCtx, canvasPxSize, committed);
  blitInk();
  syncToolbarUI();
  scheduleSave();
}

inkCanvas.addEventListener('pointerup', finishStroke);
inkCanvas.addEventListener('pointercancel', finishStroke);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelDemo();
    if (liveRafId) {
      cancelAnimationFrame(liveRafId);
      liveRafId = 0;
    }
    if (pending) saveStateNow();
  }
});

// Actions: undo, redo, clear (with 4.5s Undo Toast per R099)
function undo() {
  cancelDemo();
  if (!strokes.length) return;
  redoStack.push(strokes.pop());
  rebuildSavedLayer();
  blitInk();
  syncToolbarUI();
  scheduleSave();
}

function redo() {
  cancelDemo();
  if (!redoStack.length) return;
  strokes.push(redoStack.pop());
  rebuildSavedLayer();
  blitInk();
  syncToolbarUI();
  scheduleSave();
}

function clearPaper() {
  cancelDemo();
  if (!strokes.length) {
    showToast(t('nothingToShareToast'), { durationMs: 1400 });
    return;
  }
  lastClearedSnapshot = strokes.slice();
  strokes = [];
  redoStack = [];
  rebuildSavedLayer();
  blitInk();
  syncToolbarUI();
  scheduleSave();
  showToast(t('clearedToast'), {
    durationMs: 4500,
    onUndo: () => {
      if (!lastClearedSnapshot) return;
      strokes = lastClearedSnapshot;
      lastClearedSnapshot = null;
      rebuildSavedLayer();
      blitInk();
      syncToolbarUI();
      scheduleSave();
    }
  });
}

function stepChar(delta) {
  const n = settings.charList.length;
  if (!n) return;
  settings.charIndex = (settings.charIndex + delta + n) % n;
  renderBackground();
  syncToolbarUI();
  scheduleSave();
}

function cycleGrid() {
  const idx = InkEngine.GRID_MODES.indexOf(settings.grid);
  settings.grid = InkEngine.GRID_MODES[(idx + 1) % InkEngine.GRID_MODES.length];
  renderBackground();
  syncToolbarUI();
  scheduleSave();
  const keyMap = { mi: 'gridMi', jiu: 'gridJiu', tian: 'gridTian', blank: 'gridBlank' };
  showToast(`${t('gridChangedToast')} ${t(keyMap[settings.grid])}`, { durationMs: 1200 });
}

// High-resolution PNG export & R053 sharing
function renderArtworkCanvas() {
  const outSize = 1200;
  const c = document.createElement('canvas');
  c.width = outSize;
  c.height = outSize;
  const ctx = c.getContext('2d');
  InkEngine.drawBackground(ctx, outSize, {
    grid: settings.exportGrid ? settings.grid : 'blank',
    char: '',
    traceOpacity: 0
  });
  for (let i = 0; i < strokes.length; i++) {
    InkEngine.renderStroke(ctx, outSize, strokes[i]);
  }
  if (settings.exportSeal) {
    InkEngine.drawSealStamp(ctx, outSize, settings.sealText || '墨');
  }
  return c;
}

function exportPngBlob() {
  const c = renderArtworkCanvas();
  return new Promise(resolve => c.toBlob(blob => resolve(blob), 'image/png'));
}

function todayStamp() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function copyShareText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallback below */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

async function handleDownloadPng() {
  const blob = await exportPngBlob();
  if (!blob) return;
  triggerDownload(blob, `ink-calligraphy-${todayStamp()}.png`);
  showToast(t('savedPngToast'));
}

async function handleShareArtwork() {
  if (!strokes.length) {
    showToast(t('nothingToShareToast'), { durationMs: 1600 });
    return;
  }
  const shareUrl = location.protocol.startsWith('http')
    ? location.origin + location.pathname
    : 'https://peterkuo.github.io/ink-calligraphy/';
  const curChar = settings.charList[settings.charIndex] || '';
  const summary = `${t('shareText')}${curChar ? ' · ' + curChar : ''}\n${shareUrl}`;
  const blob = await exportPngBlob();
  if (blob && typeof navigator.share === 'function') {
    const file = new File([blob], `ink-calligraphy-${todayStamp()}.png`, { type: 'image/png' });
    const payload = (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }))
      ? { title: t('appName'), text: summary, files: [file] }
      : { title: t('appName'), text: summary, url: shareUrl };
    try {
      await navigator.share(payload);
      showToast(t('sharedToast'));
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  if (blob) triggerDownload(blob, `ink-calligraphy-${todayStamp()}.png`);
  await copyShareText(summary);
  showToast(t('copiedShareToast'));
}

async function handleShareApp() {
  const shareUrl = location.protocol.startsWith('http')
    ? location.origin + location.pathname
    : 'https://peterkuo.github.io/ink-calligraphy/';
  const summary = `${t('shareText')}\n${shareUrl}`;
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: t('appName'), text: summary, url: shareUrl });
      showToast(t('sharedToast'));
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  await copyShareText(summary);
  showToast(t('copiedShareToast'));
}

// JSON practice backup & restore
function handleExportJson() {
  const data = {
    app: 'ink-calligraphy',
    schemaVersion: SCHEMA_VERSION,
    version: RELEASE,
    exportedAt: new Date().toISOString(),
    settings,
    strokes
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `ink-calligraphy-backup-${todayStamp()}.json`);
  showToast(t('savedJsonToast'));
}

function handleImportJsonFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ''));
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.strokes)) {
        throw Error('Invalid schema');
      }
      const clean = sanitizeStrokes(parsed.strokes);
      if (parsed.settings && typeof parsed.settings === 'object') {
        const s = parsed.settings;
        if (Array.isArray(s.charList) && s.charList.length > 0 && s.charList.every(c => typeof c === 'string' && c.length > 0)) {
          settings.charList = s.charList.slice(0, 12);
          settings.charIndex = Math.max(0, Math.min(settings.charList.length - 1, Number(s.charIndex) || 0));
        }
        if (InkEngine.GRID_MODES.includes(s.grid)) settings.grid = s.grid;
        if (typeof s.traceOpacity === 'number' && Number.isFinite(s.traceOpacity)) {
          settings.traceOpacity = Math.max(0, Math.min(0.7, s.traceOpacity));
        }
        if (InkEngine.INK_TONES.some(i => i.id === s.ink)) settings.ink = s.ink;
        if (typeof s.size === 'number' && Number.isFinite(s.size)) settings.size = Math.max(8, Math.min(52, Math.round(s.size)));
        if (typeof s.bleed === 'number' && Number.isFinite(s.bleed)) settings.bleed = Math.max(0, Math.min(1, s.bleed));
        if (typeof s.dry === 'number' && Number.isFinite(s.dry)) settings.dry = Math.max(0, Math.min(1, s.dry));
      }
      strokes = clean;
      redoStack = [];
      buildCharPresetButtons();
      renderBackground();
      rebuildSavedLayer();
      blitInk();
      syncToolbarUI();
      saveStateNow();
      closeSheet();
      showToast(t('restoredToast'));
    } catch {
      showToast(t('invalidJsonToast'), { durationMs: 2600 });
    }
  };
  reader.onerror = () => showToast(t('invalidJsonToast'), { durationMs: 2600 });
  reader.readAsText(file);
}

// Dynamic option builders
function buildCharPresetButtons() {
  const wrap = el('charPresets');
  wrap.replaceChildren();
  const seen = [...new Set([...InkEngine.CLASSIC_CHARS, ...settings.charList])].slice(0, 15);
  for (const ch of seen) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'char-chip';
    btn.dataset.char = ch;
    btn.lang = 'zh-Hant';
    btn.textContent = ch;
    btn.onclick = () => {
      let idx = settings.charList.indexOf(ch);
      if (idx === -1) {
        settings.charList.push(ch);
        idx = settings.charList.length - 1;
      }
      settings.charIndex = idx;
      if (settings.traceOpacity === 0) settings.traceOpacity = 0.28;
      renderBackground();
      syncToolbarUI();
      scheduleSave();
    };
    wrap.append(btn);
  }
}

function buildOpacityButtons() {
  const wrap = el('opacityBtns');
  wrap.replaceChildren();
  const labels = ['traceOff', 'traceLight', 'traceMed', 'traceStrong'];
  InkEngine.TRACE_LEVELS.forEach((val, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'seg-btn';
    btn.dataset.val = String(val);
    btn.dataset.text = labels[idx];
    btn.textContent = t(labels[idx]);
    btn.onclick = () => {
      settings.traceOpacity = val;
      renderBackground();
      syncToolbarUI();
      scheduleSave();
    };
    wrap.append(btn);
  });
}

function buildGridButtons() {
  const wrap = el('gridBtns');
  wrap.replaceChildren();
  const labels = { mi: 'gridMi', jiu: 'gridJiu', tian: 'gridTian', blank: 'gridBlank' };
  for (const mode of InkEngine.GRID_MODES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'seg-btn';
    btn.dataset.grid = mode;
    btn.dataset.text = labels[mode];
    btn.textContent = t(labels[mode]);
    btn.onclick = () => {
      settings.grid = mode;
      renderBackground();
      syncToolbarUI();
      scheduleSave();
    };
    wrap.append(btn);
  }
}

function buildInkButtons() {
  const wrap = el('inkBtns');
  wrap.replaceChildren();
  const labels = { black: 'inkBlack', sumi: 'inkSumi', light: 'inkLight', vermilion: 'inkVermilion' };
  for (const tone of InkEngine.INK_TONES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ink-chip';
    btn.dataset.ink = tone.id;
    const dot = document.createElement('span');
    dot.className = 'ink-dot';
    dot.style.background = tone.hex;
    const cap = document.createElement('span');
    cap.dataset.text = labels[tone.id];
    cap.textContent = t(labels[tone.id]);
    btn.append(dot, cap);
    btn.onclick = () => {
      settings.ink = tone.id;
      syncToolbarUI();
      scheduleSave();
    };
    wrap.append(btn);
  }
}

// Render Help paragraphs with R034 bold lead keyword safely via DOM nodes
function formatGuideLine(node, raw) {
  node.replaceChildren();
  const sepIdx = raw.search(/[:：]/);
  if (sepIdx > 0 && sepIdx < 36) {
    const strong = document.createElement('strong');
    strong.textContent = raw.slice(0, sepIdx + 1);
    node.append(strong, document.createTextNode(raw.slice(sepIdx + 1)));
  } else {
    node.textContent = raw;
  }
}

function translate() {
  const code = currentLang();
  const dict = messages[code] || messages.en;
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = dict.appName;
  languageSelect.options[0].textContent = dict.auto;
  languageSelect.value = choice || 'auto';

  const ariaMap = {
    language: 'language',
    help: 'help',
    close: 'close',
    prevChar: 'prevChar',
    nextChar: 'nextChar',
    gridBtn: 'cycleGrid',
    brushBtn: 'brushSettings',
    undoBtn: 'undo',
    redoBtn: 'redo',
    clearBtn: 'clear',
    inkCanvas: 'canvasLabel',
    copybookClose: 'close',
    brushClose: 'close',
    exportClose: 'close'
  };
  for (const [id, key] of Object.entries(ariaMap)) {
    const node = el(id);
    if (node) node.setAttribute('aria-label', dict[key]);
  }

  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (!dict[key]) continue;
    if (key.startsWith('guide')) formatGuideLine(node, dict[key]);
    else node.textContent = dict[key];
  }

  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'ink-calligraphy', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  syncToolbarUI();
}

// Wire controls
el('version').textContent = RELEASE;
languageSelect.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) {
  languageSelect.add(new Option(text.name, code));
}

languageSelect.onchange = () => {
  choice = matchLanguage(languageSelect.value);
  try {
    if (choice) localStorage.setItem(langStorageKey, choice);
    else localStorage.removeItem(langStorageKey);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};

window.addEventListener('languagechange', () => {
  if (!choice) translate();
});

el('help').onclick = () => {
  closeSheet();
  helpDialog.showModal();
};

el('prevChar').onclick = () => stepChar(-1);
el('nextChar').onclick = () => stepChar(1);
el('templateBtn').onclick = e => openSheet('copybookSheet', e.currentTarget);
el('gridBtn').onclick = cycleGrid;
el('brushBtn').onclick = e => openSheet('brushSheet', e.currentTarget);
el('undoBtn').onclick = undo;
el('redoBtn').onclick = redo;
el('clearBtn').onclick = clearPaper;
el('exportBtn').onclick = e => openSheet('exportSheet', e.currentTarget);

el('copybookClose').onclick = closeSheet;
el('brushClose').onclick = closeSheet;
el('exportClose').onclick = closeSheet;
sheetBackdrop.onclick = closeSheet;

el('applyCustomChar').onclick = () => {
  const raw = el('customCharInput').value.trim();
  const chars = [...raw].filter(c => !/\s/.test(c)).slice(0, 4);
  if (!chars.length) return;
  settings.charList = chars;
  settings.charIndex = 0;
  if (settings.traceOpacity === 0) settings.traceOpacity = 0.28;
  buildCharPresetButtons();
  renderBackground();
  syncToolbarUI();
  scheduleSave();
  el('customCharInput').value = '';
  showToast(t('customAppliedToast'), { durationMs: 1600 });
};

el('customCharInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    el('applyCustomChar').click();
  }
});

el('demoBtn').onclick = playDemoYong;

el('sizeRange').addEventListener('input', e => {
  settings.size = Number(e.target.value);
  syncToolbarUI();
  scheduleSave();
});

el('bleedRange').addEventListener('input', e => {
  settings.bleed = Number(e.target.value) / 100;
  syncToolbarUI();
  scheduleSave();
});

el('dryRange').addEventListener('input', e => {
  settings.dry = Number(e.target.value) / 100;
  syncToolbarUI();
  scheduleSave();
});

el('exportGrid').addEventListener('change', e => {
  settings.exportGrid = Boolean(e.target.checked);
  scheduleSave();
});

el('exportSeal').addEventListener('change', e => {
  settings.exportSeal = Boolean(e.target.checked);
  el('sealText').disabled = !settings.exportSeal;
  scheduleSave();
});

el('sealText').addEventListener('input', e => {
  settings.sealText = String(e.target.value || '').slice(0, 2);
  scheduleSave();
});

el('downloadPngBtn').onclick = handleDownloadPng;
el('shareBtn').onclick = handleShareArtwork;
el('shareAppBtn').onclick = handleShareApp;
el('exportJsonBtn').onclick = handleExportJson;
el('importJsonBtn').onclick = () => el('importJsonFile').click();
el('importJsonFile').addEventListener('change', e => {
  const file = e.target.files?.[0];
  handleImportJsonFile(file);
  e.target.value = '';
});

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  const tag = document.activeElement?.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (e.key === 'Escape' && activeSheet) {
    e.preventDefault();
    closeSheet();
    return;
  }
  if (typing) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) redo();
    else undo();
    return;
  }
  if (e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    redo();
    return;
  }
  if (!mod && e.key === '?') {
    e.preventDefault();
    if (!helpDialog.open) {
      closeSheet();
      helpDialog.showModal();
    }
    return;
  }
  if (!mod && e.key === '[') {
    settings.size = Math.max(8, settings.size - 2);
    syncToolbarUI();
    scheduleSave();
    return;
  }
  if (!mod && e.key === ']') {
    settings.size = Math.min(52, settings.size + 2);
    syncToolbarUI();
    scheduleSave();
  }
});

// Initial boot
safeLoadState();
known = new Set(strokes.map(strokeId));
savedSettings = structuredClone(settings);
buildCharPresetButtons();
buildOpacityButtons();
buildGridButtons();
buildInkButtons();
translate();
resizeCanvases();

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(resizeCanvases, 80);
});
