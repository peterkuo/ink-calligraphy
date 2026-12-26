'use strict';

// Pure Canvas 2D calligraphy brush physics, Xuan paper generator, grids, copybook demo & chop seal.
// All stroke coordinates are normalized [0..1] relative to the square rice paper for lossless resize & export.

const InkEngine = (() => {
  const INK_TONES = Object.freeze([
    { id: 'black', hex: '#141311', rgb: [20, 19, 17] },
    { id: 'sumi', hex: '#2e2c28', rgb: [46, 44, 40] },
    { id: 'light', hex: '#5d5b54', rgb: [93, 91, 84] },
    { id: 'vermilion', hex: '#9f2c22', rgb: [159, 44, 34] }
  ]);

  const CLASSIC_CHARS = Object.freeze(['永', '水', '心', '靜', '墨', '和', '春', '福', '龍', '竹']);
  const GRID_MODES = Object.freeze(['mi', 'jiu', 'tian', 'blank']);
  const TRACE_LEVELS = Object.freeze([0, 0.16, 0.28, 0.44]);

  function getInk(id) {
    return INK_TONES.find(t => t.id === id) || INK_TONES[0];
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function hashSeed(n) {
    let x = (n | 0) ^ 0x9e3779b9;
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    return (x ^ (x >>> 16)) >>> 0;
  }

  // Generate warm aged Xuan rice paper texture with organic mulberry fibers and tiny warm flecks.
  let cachedPaper = null;
  let cachedPaperSize = 0;

  function getPaperCanvas(pxSize) {
    const target = clamp(Math.round(pxSize), 256, 1280);
    if (cachedPaper && Math.abs(cachedPaperSize - target) <= 64) return cachedPaper;

    const c = document.createElement('canvas');
    c.width = target;
    c.height = target;
    const ctx = c.getContext('2d');
    const rand = mulberry32(2026042);

    // Warm ivory base gradient simulating sunlit Xuan paper
    const grad = ctx.createRadialGradient(
      target * 0.46, target * 0.42, target * 0.08,
      target * 0.5, target * 0.5, target * 0.78
    );
    grad.addColorStop(0, '#faf6ee');
    grad.addColorStop(0.68, '#f5efe2');
    grad.addColorStop(1, '#ebe2d0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, target, target);

    // Soft cloudy paper tooth patches
    for (let i = 0; i < 60; i++) {
      const x = rand() * target;
      const y = rand() * target;
      const r = target * (0.04 + rand() * 0.11);
      ctx.fillStyle = rand() > 0.5
        ? `rgba(210, 198, 174, ${(0.015 + rand() * 0.025).toFixed(4)})`
        : `rgba(255, 252, 245, ${(0.02 + rand() * 0.03).toFixed(4)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle mulberry fibers
    ctx.lineCap = 'round';
    const fiberCount = Math.round(target * 0.65);
    for (let i = 0; i < fiberCount; i++) {
      const x = rand() * target;
      const y = rand() * target;
      const len = target * (0.008 + rand() * 0.032);
      const ang = rand() * Math.PI * 2;
      const cx = x + Math.cos(ang + (rand() - 0.5) * 0.8) * len * 0.55;
      const cy = y + Math.sin(ang + (rand() - 0.5) * 0.8) * len * 0.55;
      const ex = x + Math.cos(ang) * len;
      const ey = y + Math.sin(ang) * len;
      ctx.strokeStyle = rand() > 0.42
        ? `rgba(182, 168, 142, ${(0.08 + rand() * 0.11).toFixed(3)})`
        : `rgba(255, 253, 248, ${(0.18 + rand() * 0.18).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.5, target * (0.0005 + rand() * 0.0009));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.stroke();
    }

    // Tiny natural bark specks
    for (let i = 0; i < Math.round(target * 0.35); i++) {
      const x = rand() * target;
      const y = rand() * target;
      const r = Math.max(0.4, target * (0.0004 + rand() * 0.001));
      ctx.fillStyle = `rgba(148, 130, 102, ${(0.06 + rand() * 0.12).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    cachedPaper = c;
    cachedPaperSize = target;
    return c;
  }

  function drawGrid(ctx, size, mode) {
    if (!mode || mode === 'blank') return;
    const pad = size * 0.065;
    const inner = size - pad * 2;
    const lineColor = 'rgba(165, 58, 48, 0.30)';
    const dashColor = 'rgba(165, 58, 48, 0.22)';

    ctx.save();
    // Outer double border frame for authentic practice sheet feel
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = Math.max(1, size * 0.0032);
    ctx.strokeRect(pad, pad, inner, inner);

    const outerGap = Math.max(3, size * 0.0085);
    ctx.strokeStyle = 'rgba(165, 58, 48, 0.16)';
    ctx.lineWidth = Math.max(0.75, size * 0.0018);
    ctx.strokeRect(pad - outerGap, pad - outerGap, inner + outerGap * 2, inner + outerGap * 2);

    ctx.strokeStyle = dashColor;
    ctx.lineWidth = Math.max(0.9, size * 0.0022);
    ctx.setLineDash([Math.max(4, size * 0.012), Math.max(3, size * 0.009)]);

    const mid = pad + inner / 2;
    ctx.beginPath();
    if (mode === 'mi' || mode === 'tian') {
      ctx.moveTo(mid, pad);
      ctx.lineTo(mid, pad + inner);
      ctx.moveTo(pad, mid);
      ctx.lineTo(pad + inner, mid);
    }
    if (mode === 'mi') {
      ctx.moveTo(pad, pad);
      ctx.lineTo(pad + inner, pad + inner);
      ctx.moveTo(pad + inner, pad);
      ctx.lineTo(pad, pad + inner);
    }
    if (mode === 'jiu') {
      const t1 = pad + inner / 3;
      const t2 = pad + (inner * 2) / 3;
      ctx.moveTo(t1, pad);
      ctx.lineTo(t1, pad + inner);
      ctx.moveTo(t2, pad);
      ctx.lineTo(t2, pad + inner);
      ctx.moveTo(pad, t1);
      ctx.lineTo(pad + inner, t1);
      ctx.moveTo(pad, t2);
      ctx.lineTo(pad + inner, t2);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawBackground(ctx, size, options = {}) {
    const paper = getPaperCanvas(size);
    ctx.drawImage(paper, 0, 0, size, size);

    if (options.grid && options.grid !== 'blank') {
      drawGrid(ctx, size, options.grid);
    }

    const ch = options.char;
    const opacity = options.traceOpacity || 0;
    if (ch && opacity > 0) {
      ctx.save();
      const fontSize = size * 0.66;
      ctx.font = `400 ${fontSize}px "Kaiti TC", "DFKai-SB", "BiauKai", "STKaiti", "Songti TC", "Noto Serif TC", "Hiragino Mincho ProN", "Yu Mincho", "Georgia", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = `rgba(148, 48, 38, ${clamp(opacity, 0, 0.7).toFixed(3)})`;
      // Tiny optical vertical nudge keeps CJK glyphs optically balanced inside 米字格
      ctx.fillText(ch, size / 2, size / 2 + size * 0.018);
      ctx.restore();
    }
  }

  // Build deterministic bristle offsets across [-1..1] for authentic multi-filament strokes.
  function makeBristles(seed) {
    const rand = mulberry32(hashSeed(seed));
    const list = [];
    const count = 9;
    for (let i = 0; i < count; i++) {
      const base = (i / (count - 1)) * 2 - 1;
      const offset = clamp(base + (rand() - 0.5) * 0.14, -1, 1);
      list.push({
        offset,
        weight: 0.22 + rand() * 0.28,
        // Inner core stays inked longer; outer edges break first into flying-white streaks
        dryThreshold: 0.12 + (1 - Math.abs(offset)) * 0.55 + rand() * 0.18,
        jitter: rand() * 100
      });
    }
    return list;
  }

  // Render a single calligraphic stroke or prefix [0..endIdx] onto ctx.
  // stroke = { pts: [{x,y,t,p}], size: px-at-600, ink: 'black'|..., bleed: 0..1, dry: 0..1, seed: int }
  function renderStroke(ctx, size, stroke, upToIndex = null) {
    const pts = stroke.pts;
    if (!pts || pts.length === 0) return;
    const limit = upToIndex === null ? pts.length : Math.min(pts.length, upToIndex);
    if (limit <= 0) return;

    const scale = size / 600;
    const baseRadius = Math.max(1.5, (stroke.size || 24) * 0.5 * scale);
    const ink = getInk(stroke.ink);
    const [r, g, b] = ink.rgb;
    const bleed = clamp(stroke.bleed ?? 0.45, 0, 1);
    const dry = clamp(stroke.dry ?? 0.55, 0, 1);
    const bristles = makeBristles(stroke.seed || (pts.length * 97 + Math.round(pts[0].x * 1000)));

    ctx.save();

    // Single tap dot (點 / 起筆停頓)
    if (limit === 1) {
      const pt = pts[0];
      const cx = pt.x * size;
      const cy = pt.y * size;
      const rad = baseRadius * (0.72 + (pt.p ?? 0.5) * 0.58);
      if (bleed > 0.05) {
        const haloR = rad * (1 + bleed * 0.58);
        const gr = ctx.createRadialGradient(cx, cy, rad * 0.35, cx, cy, haloR);
        gr.addColorStop(0, `rgba(${r},${g},${b},${(bleed * 0.14).toFixed(3)})`);
        gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = `rgba(${r},${g},${b},0.92)`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rad * 1.06, rad * 0.88, 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    let smoothVel = 0.08;
    let smoothRad = baseRadius * 0.72;
    let inkLoad = 1.0;
    let totalDist = 0;

    for (let i = 1; i < limit; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const x0 = p0.x * size;
      const y0 = p0.y * size;
      const x1 = p1.x * size;
      const y1 = p1.y * size;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.01) continue;

      const dt = Math.max(4, (p1.t ?? 0) - (p0.t ?? 0));
      const rawVel = (dist / scale) / dt; // normalized speed in 600px-units per ms
      smoothVel = smoothVel * 0.68 + rawVel * 0.32;

      // Velocity -> simulated brush pressure: slow pause pools rich ink; fast flick tapers thin
      const velPressure = clamp(1.12 - Math.pow(smoothVel * 0.55, 0.68), 0.18, 1.15);
      const hasHwPressure = p1.hw === true && p1.p > 0;
      const pressure = hasHwPressure ? (p1.p * 0.74 + velPressure * 0.26) : velPressure;

      // Entry press bloom & slight natural exit taper
      const startFactor = totalDist < baseRadius * 1.2
        ? 0.72 + 0.34 * Math.min(1, (totalDist + dist) / (baseRadius * 1.2))
        : 1.0;
      const tailFactor = (limit === pts.length && pts.length > 4 && i >= limit - 3)
        ? 0.86 - ((i - (limit - 3)) / 3) * 0.45
        : 1.0;

      const targetRad = clamp(baseRadius * pressure * startFactor * tailFactor, Math.max(1.0, baseRadius * 0.14), baseRadius * 1.38);
      const nx = -dy / dist;
      const ny = dx / dist;

      // Deplete ink load gently as stroke travels faster & longer when dry brush is active
      const drain = (dist / (size * 0.95)) * dry * (0.28 + smoothVel * 0.72);
      inkLoad = clamp(inkLoad - drain, 0.16, 1.0);

      // How strongly flying-white bristles separate on this segment
      const splitStrength = clamp((dry * 0.85) * (smoothVel * 0.78 + (1 - inkLoad) * 0.95) - 0.18, 0, 1);

      // Number of stamp steps along segment so curves feel velvety smooth
      const stepLen = Math.max(0.8, Math.min(smoothRad, targetRad) * 0.18);
      const steps = Math.max(1, Math.min(36, Math.ceil(dist / stepLen)));

      for (let s = 1; s <= steps; s++) {
        const u = s / steps;
        const cx = x0 + dx * u;
        const cy = y0 + dy * u;
        const rad = smoothRad + (targetRad - smoothRad) * u;
        const localDist = totalDist + dist * u;

        // 1) Soft Xuan paper ink bleed halo (stronger when dwelling slow / high wetness)
        if (bleed > 0.06 && (s === 1 || s === steps || s % 3 === 0)) {
          const dwell = clamp(1.1 - smoothVel * 0.75, 0.25, 1.0);
          const haloR = rad * (1.06 + bleed * 0.56 * dwell);
          const haloA = bleed * dwell * (0.042 + 0.032 * inkLoad);
          const gr = ctx.createRadialGradient(cx, cy, rad * 0.45, cx, cy, haloR);
          gr.addColorStop(0, `rgba(${r},${g},${b},${haloA.toFixed(4)})`);
          gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
          ctx.fill();
        }

        // 2) Core ink deposit (slightly reduced alpha when flying-white splits strongly)
        const coreAlpha = clamp((0.82 - splitStrength * 0.52) * (0.68 + 0.32 * inkLoad), 0.18, 0.90);
        if (splitStrength < 0.72) {
          ctx.fillStyle = `rgba(${r},${g},${b},${(coreAlpha * (1 - splitStrength * 0.42)).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rad * 0.96, rad * 0.74, Math.atan2(dy, dx), 0, Math.PI * 2);
          ctx.fill();
        }

        // 3) Individual bristle filaments creating realistic flying-white streaks (飛白)
        if (splitStrength > 0.08 || rad > 4 * scale) {
          const fAlphaBase = clamp(0.32 + (1 - splitStrength) * 0.36, 0.20, 0.72);
          for (let k = 0; k < bristles.length; k++) {
            const br = bristles[k];
            const tooth = 0.5 + 0.5 * Math.sin(localDist * 0.11 + br.jitter + Math.sin(localDist * 0.023 + k) * 2.2);
            const drySkip = splitStrength * (1 - tooth * 0.55) > br.dryThreshold;
            if (drySkip) continue;

            const bx = cx + nx * br.offset * rad * 0.88;
            const by = cy + ny * br.offset * rad * 0.88;
            const brRad = Math.max(0.75, rad * br.weight * (splitStrength > 0.35 ? 0.82 : 1.05));
            ctx.fillStyle = `rgba(${r},${g},${b},${(fAlphaBase * (0.65 + 0.35 * tooth)).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(bx, by, brRad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      smoothRad = targetRad;
      totalDist += dist;
    }

    ctx.restore();
  }

  function renderAllStrokes(ctx, size, strokes) {
    ctx.clearRect(0, 0, size, size);
    for (let i = 0; i < strokes.length; i++) {
      renderStroke(ctx, size, strokes[i]);
    }
  }

  // Draw a small tapered preview swoosh inside the Brush panel.
  function renderBrushPreview(canvas, settings) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 72;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const paper = getPaperCanvas(360);
    ctx.drawImage(paper, 0, 0, w, h);

    // Build synthetic calligraphy swoosh points in canvas coordinates
    const pts = [];
    const steps = 42;
    let t = 0;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = 0.08 + u * 0.84;
      const y = 0.54 - Math.sin(u * Math.PI * 1.15) * 0.14 + Math.sin(u * Math.PI * 2) * 0.04;
      // Start firm/slow, speed up mid-sweep for flying-white, slight pause before flick tail
      const speedFactor = u < 0.18 ? 22 : u < 0.72 ? 6.5 : u < 0.85 ? 16 : 5;
      t += speedFactor;
      pts.push({ x, y, t, p: 0.5, hw: false });
    }
    ctx.save();
    // Scale y cleanly to preview box using renderStroke mapped via square transform
    const fakeSize = w;
    ctx.scale(1, h / (w * 0.55));
    renderStroke(ctx, fakeSize, {
      pts: pts.map(pt => ({ ...pt, y: (pt.y * 0.55) })),
      size: Math.min(44, Math.max(10, settings.size * 0.92)),
      ink: settings.ink,
      bleed: settings.bleed,
      dry: settings.dry,
      seed: 88042
    });
    ctx.restore();
  }

  // Draw traditional vermilion chop seal stamp on exported rice-paper artwork.
  function drawSealStamp(ctx, size, text) {
    const clean = (text || '墨').trim().slice(0, 2) || '墨';
    const stampSize = Math.round(size * 0.088);
    const x = Math.round(size * 0.835);
    const y = Math.round(size * 0.835);

    ctx.save();
    ctx.fillStyle = '#a12b22';
    // Slightly rounded hand-carved square chop
    const r = Math.max(2, stampSize * 0.09);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + stampSize, y, x + stampSize, y + stampSize, r);
    ctx.arcTo(x + stampSize, y + stampSize, x, y + stampSize, r);
    ctx.arcTo(x, y + stampSize, x, y, r);
    ctx.arcTo(x, y, x + stampSize, y, r);
    ctx.closePath();
    ctx.fill();

    // Inner delicate border
    ctx.strokeStyle = 'rgba(250, 245, 236, 0.82)';
    ctx.lineWidth = Math.max(1.2, stampSize * 0.04);
    const inset = stampSize * 0.1;
    ctx.strokeRect(x + inset, y + inset, stampSize - inset * 2, stampSize - inset * 2);

    // Carved seal characters
    ctx.fillStyle = '#fbf5ea';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chars = [...clean];
    if (chars.length === 1) {
      ctx.font = `700 ${Math.round(stampSize * 0.56)}px "Kaiti TC", "Songti TC", "Noto Serif TC", "Hiragino Mincho ProN", serif`;
      ctx.fillText(chars[0], x + stampSize / 2, y + stampSize / 2 + stampSize * 0.02);
    } else {
      ctx.font = `700 ${Math.round(stampSize * 0.34)}px "Kaiti TC", "Songti TC", "Noto Serif TC", "Hiragino Mincho ProN", serif`;
      ctx.fillText(chars[0], x + stampSize / 2, y + stampSize * 0.34);
      ctx.fillText(chars[1], x + stampSize / 2, y + stampSize * 0.69);
    }

    // Subtle distressed ink grain so it feels pressed onto porous paper
    const rand = mulberry32(hashSeed(clean.charCodeAt(0)));
    ctx.fillStyle = 'rgba(248, 244, 234, 0.24)';
    for (let i = 0; i < 42; i++) {
      ctx.beginPath();
      ctx.arc(x + rand() * stampSize, y + rand() * stampSize, Math.max(0.5, stampSize * (0.008 + rand() * 0.02)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Build authentic Eight Principles of Yong (永字八法) demo strokes with natural tempo & pressure.
  function makeSegmentPts(knots, baseSeed) {
    const out = [];
    let t = 0;
    for (let i = 0; i < knots.length - 1; i++) {
      const a = knots[i];
      const b = knots[i + 1];
      const n = b.steps || 10;
      for (let s = (i === 0 ? 0 : 1); s <= n; s++) {
        const u = s / n;
        const x = a.x + (b.x - a.x) * u;
        const y = a.y + (b.y - a.y) * u;
        const dt = a.dt + (b.dt - a.dt) * u;
        const p = a.p + (b.p - a.p) * u;
        if (s > 0 || i > 0) t += dt;
        out.push({ x, y, t, p, hw: true });
      }
    }
    return { pts: out, seed: baseSeed };
  }

  function createDemoYongStrokes(ink = 'black') {
    const specs = [
      // 1. 側 (Top dot)
      [
        { x: 0.435, y: 0.205, p: 0.36, dt: 14 },
        { x: 0.488, y: 0.248, p: 0.96, dt: 22, steps: 9 },
        { x: 0.512, y: 0.270, p: 0.68, dt: 24, steps: 5 }
      ],
      // 2. 勒 (Short horizontal) + 3. 努 (Vertical spine) + 4. 趯 (Upward hook)
      [
        { x: 0.382, y: 0.352, p: 0.60, dt: 18 },
        { x: 0.448, y: 0.336, p: 0.64, dt: 11, steps: 7 },
        { x: 0.506, y: 0.318, p: 0.96, dt: 28, steps: 6 },
        { x: 0.502, y: 0.515, p: 0.80, dt: 12, steps: 14 },
        { x: 0.496, y: 0.728, p: 0.88, dt: 16, steps: 14 },
        { x: 0.490, y: 0.768, p: 0.98, dt: 28, steps: 5 },
        { x: 0.415, y: 0.706, p: 0.16, dt: 6, steps: 8 }
      ],
      // 3. 策 + 掠 (Left horizontal sweep and diagonal downward sweep)
      [
        { x: 0.252, y: 0.495, p: 0.68, dt: 22 },
        { x: 0.338, y: 0.468, p: 0.62, dt: 11, steps: 8 },
        { x: 0.398, y: 0.452, p: 0.94, dt: 26, steps: 6 },
        { x: 0.312, y: 0.585, p: 0.62, dt: 9, steps: 12 },
        { x: 0.188, y: 0.700, p: 0.16, dt: 5, steps: 12 }
      ],
      // 4. 啄 (Short upper-right diagonal flick)
      [
        { x: 0.682, y: 0.382, p: 0.90, dt: 22 },
        { x: 0.608, y: 0.448, p: 0.58, dt: 10, steps: 7 },
        { x: 0.525, y: 0.496, p: 0.18, dt: 5, steps: 7 }
      ],
      // 5. 磔 (Long sweeping right leg with pause and foot)
      [
        { x: 0.512, y: 0.478, p: 0.32, dt: 10 },
        { x: 0.608, y: 0.588, p: 0.70, dt: 12, steps: 11 },
        { x: 0.722, y: 0.678, p: 1.04, dt: 22, steps: 11 },
        { x: 0.818, y: 0.708, p: 0.22, dt: 6, steps: 9 }
      ]
    ];

    return specs.map((knots, idx) => {
      const { pts, seed } = makeSegmentPts(knots, 4201 + idx * 137);
      return { pts, size: 30, ink, bleed: 0.48, dry: 0.58, seed };
    });
  }

  return Object.freeze({
    INK_TONES,
    CLASSIC_CHARS,
    GRID_MODES,
    TRACE_LEVELS,
    getInk,
    getPaperCanvas,
    drawGrid,
    drawBackground,
    renderStroke,
    renderAllStrokes,
    renderBrushPreview,
    drawSealStamp,
    createDemoYongStrokes
  });
})();
