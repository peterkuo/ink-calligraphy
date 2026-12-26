// Original anti-aliased Ensō ink brush circle and vermilion chop seal on warm Xuan rice paper.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Evaluate color at normalized icon coordinate [0, 1] x [0, 1]
function samplePixel(nx, ny) {
  // Warm aged Xuan rice paper base with subtle edge darkening
  const cx = nx - 0.5;
  const cy = ny - 0.5;
  const vignette = clamp01((Math.hypot(cx, cy) - 0.35) * 0.9);
  let r = mix(246, 232, vignette);
  let g = mix(241, 224, vignette);
  let b = mix(230, 208, vignette);

  // Subtle vermilion border frame like a classic practice sheet
  const frameDist = Math.max(Math.abs(cx), Math.abs(cy));
  if (frameDist > 0.435 && frameDist < 0.448) {
    const a = 0.22;
    r = mix(r, 159, a);
    g = mix(g, 50, a);
    b = mix(b, 40, a);
  }

  // Ensō calligraphic arc: tapered radius along angle starting bottom-left, ending bottom-right with crisp opening
  const dx = nx - 0.49;
  const dy = ny - 0.48;
  const rad = Math.hypot(dx, dy);
  let ang = Math.atan2(dy, dx); // -PI..PI
  // Shift angle so arc runs from 2.35 rad (bottom-left) clockwise nearly full circle to 1.68 rad
  let t = (ang - 2.35) / (Math.PI * 2);
  if (t < 0) t += 1;
  // Open gap roughly between t=0.86..1.0
  const inArc = t <= 0.87;
  if (inArc) {
    const u = t / 0.87;
    // Brush width swells firmly near entry, holds rich body, then tapers smoothly at tail
    const targetR = 0.295 + 0.012 * Math.sin(u * Math.PI * 1.4);
    const halfW = 0.012 + 0.052 * Math.sin(Math.pow(u, 0.72) * Math.PI * 0.92) * (1 - 0.35 * Math.pow(u, 2.2));
    const d = Math.abs(rad - targetR);
    // Subtle flying-white bristle striations near the tail
    const bristle = u > 0.58 ? Math.sin((rad - targetR) * 240 + u * 25) * 0.5 + 0.5 : 1;
    const dryFade = u > 0.62 ? mix(1, bristle, clamp01((u - 0.62) / 0.25) * 0.62) : 1;
    // Soft ink bleed edge
    const alpha = (1 - smoothstep(halfW * 0.68, halfW * 1.12, d)) * dryFade;
    // Entry rounded cap polish
    const headFade = smoothstep(0.0, 0.03, u);
    const tailFade = 1 - smoothstep(0.86, 1.0, u);
    const inkA = clamp01(alpha * Math.max(headFade, 0.4) * tailFade * 0.94);
    if (inkA > 0) {
      r = mix(r, 24, inkA);
      g = mix(g, 22, inkA);
      b = mix(b, 20, inkA);
    }
  }

  // Crisp vermilion square chop seal dot tucked inside lower-right near opening
  const sx = Math.abs(nx - 0.635);
  const sy = Math.abs(ny - 0.695);
  const sd = Math.max(sx, sy);
  const sealA = 1 - smoothstep(0.068, 0.075, sd);
  if (sealA > 0) {
    // Inner delicate border + abstract calligraphic seal mark (no cross shape)
    const inner = Math.max(Math.abs(nx - 0.635), Math.abs(ny - 0.695));
    const dxS = nx - 0.635;
    const dyS = ny - 0.695;
    const sealTop = Math.abs(dyS + 0.022) < 0.008 && Math.abs(dxS) < 0.032;
    const sealMid = Math.abs(dyS) < 0.007 && Math.abs(dxS) < 0.022;
    const sealBot = Math.abs(dyS - 0.024) < 0.008 && Math.abs(dxS) < 0.032;
    const sealVert = Math.abs(dxS) < 0.008 && dyS > -0.026 && dyS < 0.026;
    const carve = (inner < 0.056 && inner > 0.049) || sealTop || sealMid || sealBot || sealVert;
    if (carve) {
      r = mix(r, 246, sealA * 0.88);
      g = mix(g, 239, sealA * 0.88);
      b = mix(b, 226, sealA * 0.88);
    } else {
      r = mix(r, 159, sealA);
      g = mix(g, 50, sealA);
      b = mix(b, 40, sealA);
    }
  }

  return [Math.round(clamp01(r / 255) * 255), Math.round(clamp01(g / 255) * 255), Math.round(clamp01(b / 255) * 255)];
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    const row = y * (n * 3 + 1);
    data[row] = 0;
    for (let x = 0; x < n; x++) {
      // 2x2 supersampling for silky anti-aliased edges
      let rs = 0, gs = 0, bs = 0;
      for (const oy of [0.25, 0.75]) {
        for (const ox of [0.25, 0.75]) {
          const [pr, pg, pb] = samplePixel((x + ox) / n, (y + oy) / n);
          rs += pr;
          gs += pg;
          bs += pb;
        }
      }
      const off = row + 1 + x * 3;
      data[off] = rs >> 2;
      data[off + 1] = gs >> 2;
      data[off + 2] = bs >> 2;
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated calligraphy icons (180, 192, 512)');
