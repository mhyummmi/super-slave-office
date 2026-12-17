// Canvas-drawn textures: signage, rugs, monitors, floor inlays.
import * as THREE from 'three';
import { makeCanvas, canvasTexture, roundRect, hexToRgba, TAU } from './three-utils.js';
import { FLOOR, ROOM_DEFS, superellipsePoint } from './config.js';

const DISPLAY_FONT = '"Chiron GoRound TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
const BODY_FONT = '"Noto Sans TC", "Microsoft JhengHei", sans-serif';
const LATIN_FONT = '"Space Grotesk", "Chiron GoRound TC", sans-serif';

function setSpacing(ctx, px) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
}

function fitText(ctx, text, maxWidth, startSize, fontBuilder) {
  let size = startSize;
  while (size > 24) {
    ctx.font = fontBuilder(size);
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 4;
  }
  return size;
}

export function drawCompanySign(ctx, w, h, text) {
  ctx.clearRect(0, 0, w, h);
  const pad = 30;
  const bw = w - pad * 2;
  const bh = h - pad * 2;

  // glass plate
  const plate = ctx.createLinearGradient(0, pad, 0, h - pad);
  plate.addColorStop(0, 'rgba(24, 16, 54, 0.82)');
  plate.addColorStop(1, 'rgba(11, 8, 28, 0.70)');
  roundRect(ctx, pad, pad, bw, bh, 86);
  ctx.fillStyle = plate;
  ctx.fill();

  const edge = ctx.createLinearGradient(pad, 0, w - pad, 0);
  edge.addColorStop(0, '#ff8fc8');
  edge.addColorStop(0.5, '#b7a6ff');
  edge.addColorStop(1, '#8fe9ff');
  ctx.save();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 5;
  ctx.shadowColor = 'rgba(255, 143, 200, 0.9)';
  ctx.shadowBlur = 26;
  roundRect(ctx, pad, pad, bw, bh, 86);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  roundRect(ctx, pad + 16, pad + 16, bw - 32, bh - 32, 72);
  ctx.stroke();
  ctx.restore();

  // top kicker
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setSpacing(ctx, 7);
  ctx.font = `600 25px ${LATIN_FONT}`;
  ctx.fillStyle = 'rgba(255, 214, 238, 0.92)';
  ctx.fillText('NIGHT SHIFT  ·  35F  ·  SKY OFFICE', w / 2, 112);
  setSpacing(ctx, 0);
  // stars either side of kicker
  ctx.fillStyle = '#ffd7ee';
  for (const sx of [w / 2 - 330, w / 2 + 330]) {
    ctx.save();
    ctx.translate(sx, 112);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
  }
  ctx.restore();

  // main company name
  const safe = (text || '').trim() || '超級奴役所';
  const size = Math.min(178, fitText(ctx, safe, bw - 180, 178, (s) => `900 ${s}px ${DISPLAY_FONT}`));
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setSpacing(ctx, size * 0.06);
  ctx.font = `900 ${size}px ${DISPLAY_FONT}`;
  const grad = ctx.createLinearGradient(w * 0.18, 0, w * 0.82, 0);
  grad.addColorStop(0, '#fff4fb');
  grad.addColorStop(0.36, '#ffc4e4');
  grad.addColorStop(0.68, '#c9c2ff');
  grad.addColorStop(1, '#a6ecff');
  ctx.shadowColor = 'rgba(255, 132, 200, 0.75)';
  ctx.shadowBlur = 34;
  ctx.fillStyle = grad;
  ctx.fillText(safe, w / 2 + size * 0.03, 244);
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.strokeText(safe, w / 2 + size * 0.03, 244);
  ctx.restore();

  // bottom latin line
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setSpacing(ctx, 9);
  ctx.font = `600 25px ${LATIN_FONT}`;
  ctx.fillStyle = 'rgba(213, 205, 255, 0.9)';
  ctx.fillText('S U P E R   S L A V E   O F F I C E', w / 2, 366);
  setSpacing(ctx, 0);
  const tw = ctx.measureText('S U P E R   S L A V E   O F F I C E').width;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - tw / 2 - 120, 366);
  ctx.lineTo(w / 2 - tw / 2 - 36, 366);
  ctx.moveTo(w / 2 + tw / 2 + 36, 366);
  ctx.lineTo(w / 2 + tw / 2 + 120, 366);
  ctx.stroke();
  ctx.restore();
}

export function drawRoomSign(ctx, w, h, { code, roomName, dept, deptEn, accent, accent2 }) {
  ctx.clearRect(0, 0, w, h);
  const x = 26;
  const y = 40;
  const bw = w - 52;
  const bh = h - 80;

  ctx.save();
  ctx.shadowColor = hexToRgba(accent, 0.7);
  ctx.shadowBlur = 24;
  roundRect(ctx, x, y, bw, bh, 66);
  const g = ctx.createLinearGradient(0, y, 0, y + bh);
  g.addColorStop(0, 'rgba(26, 18, 58, 0.92)');
  g.addColorStop(1, 'rgba(12, 9, 30, 0.86)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 20;
  roundRect(ctx, x, y, bw, bh, 66);
  ctx.stroke();
  ctx.restore();

  // badge
  const cx = x + 112;
  const cy = h / 2;
  const bg = ctx.createLinearGradient(cx - 62, cy - 62, cx + 62, cy + 62);
  bg.addColorStop(0, accent);
  bg.addColorStop(1, accent2);
  ctx.save();
  ctx.shadowColor = accent;
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, TAU);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 52px ${LATIN_FONT}`;
  ctx.fillStyle = '#1b1030';
  ctx.fillText(code, cx, cy + 3);
  ctx.restore();

  // text block
  const tx = x + 206;
  const maxW = w - tx - 54;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  setSpacing(ctx, 4);
  ctx.font = `600 25px ${LATIN_FONT}, ${BODY_FONT}`;
  ctx.fillStyle = accent2;
  ctx.fillText(`ROOM ${code}  ·  ${dept}  /  ${deptEn}`, tx, y + 58);
  setSpacing(ctx, 0);
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  setSpacing(ctx, 4);
  const size = Math.min(88, fitText(ctx, roomName, maxW, 88, (s) => `900 ${s}px ${DISPLAY_FONT}`));
  ctx.font = `900 ${size}px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#fff5fc';
  ctx.shadowColor = hexToRgba(accent, 0.85);
  ctx.shadowBlur = 22;
  ctx.fillText(roomName, tx, y + 132);
  ctx.restore();

  // accent tick
  ctx.save();
  ctx.fillStyle = accent;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 14;
  roundRect(ctx, tx - 22, y + 92, 7, 80, 3.5);
  ctx.fill();
  ctx.restore();
}

export function drawWorkKeyboard(accent) {
  const { canvas, ctx } = makeCanvas(512, 168);
  ctx.clearRect(0, 0, 512, 168);
  const rows = 3;
  const cols = 12;
  const pad = 14;
  const gap = 7;
  const kw = (512 - pad * 2 - gap * (cols - 1)) / cols;
  const kh = (168 - pad * 2 - gap * (rows - 1)) / rows;
  ctx.save();
  ctx.shadowColor = accent;
  ctx.shadowBlur = 10;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 2 && c >= 4 && c <= 7) {
        if (c !== 4) continue;
        const w = kw * 4 + gap * 3;
        roundRect(ctx, pad + c * (kw + gap), pad + r * (kh + gap), w, kh, 6);
        ctx.fillStyle = hexToRgba(accent, 0.55);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        continue;
      }
      const bright = 0.18 + 0.28 * Math.abs(Math.sin(c * 1.7 + r * 2.3));
      roundRect(ctx, pad + c * (kw + gap), pad + r * (kh + gap), kw, kh, 6);
      ctx.fillStyle = hexToRgba(accent, bright);
      ctx.fill();
      ctx.strokeStyle = hexToRgba('#ffffff', 0.38);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }
  ctx.restore();
  return canvas;
}

export function drawMonitor(variant, accent) {
  const { canvas, ctx } = makeCanvas(512, 320);
  const bg = ctx.createLinearGradient(0, 0, 512, 320);
  bg.addColorStop(0, '#0c0b26');
  bg.addColorStop(1, '#171238');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = 'rgba(140, 160, 255, 0.13)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 320);
    ctx.stroke();
  }
  for (let y = 0; y <= 320; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  setSpacing(ctx, 2);
  ctx.font = `600 20px ${LATIN_FONT}`;
  ctx.fillStyle = accent;
  const titles = ['INTEL // LIVE FEED', 'SIGNAL // NODE 07', 'ARCHIVE // SECTOR 3'];
  ctx.fillText(titles[variant % 3], 26, 30);
  setSpacing(ctx, 0);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = `500 14px ${LATIN_FONT}`;
  ctx.fillText(variant === 1 ? 'UPLINK 98%' : variant === 2 ? 'INDEXED 4,812' : 'TOKENS / MIN', 350, 30);

  if (variant % 3 === 0) {
    // waveform
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    for (let x = 0; x <= 460; x += 6) {
      const t = x / 460;
      const y =
        190 +
        Math.sin(t * 21) * 26 * Math.sin(t * 5.2 + 1) +
        Math.sin(t * 47 + 0.7) * 12 * Math.sin(t * Math.PI);
      if (x === 0) ctx.moveTo(26 + x, y);
      else ctx.lineTo(26 + x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `500 15px ${LATIN_FONT}`;
    ctx.fillText('CH 01   CH 02   CH 03   CH 04', 28, 292);
  } else if (variant % 3 === 1) {
    // radar rings + dots
    const cx = 160;
    const cy = 180;
    ctx.strokeStyle = hexToRgba(accent, 0.55);
    ctx.lineWidth = 2;
    for (const r of [28, 56, 84, 112]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - 118, cy);
    ctx.lineTo(cx + 118, cy);
    ctx.moveTo(cx, cy - 118);
    ctx.lineTo(cx, cy + 118);
    ctx.stroke();
    ctx.fillStyle = accent;
    for (const [dx, dy, rr] of [[36, -30, 5], [-52, 34, 4], [70, 48, 3.5], [-22, -66, 4], [12, 82, 3]]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, rr, 0, TAU);
      ctx.fill();
    }
    // bars on right
    const vals = [0.42, 0.78, 0.56, 0.92, 0.64, 0.86];
    vals.forEach((v, i) => {
      const bh = v * 150;
      ctx.fillStyle = i % 2 ? hexToRgba(accent, 0.9) : 'rgba(160, 232, 255, 0.75)';
      roundRect(ctx, 320 + i * 28, 280 - bh, 16, bh, 4);
      ctx.fill();
    });
  } else {
    // bar chart + table lines
    ctx.strokeStyle = hexToRgba(accent, 0.85);
    ctx.lineWidth = 3;
    ctx.beginPath();
    const pts = [0.2, 0.36, 0.3, 0.55, 0.48, 0.72, 0.62, 0.84];
    pts.forEach((v, i) => {
      const x = 40 + i * 56;
      const y = 270 - v * 170;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = 'rgba(160, 232, 255, 0.8)';
    pts.forEach((v, i) => {
      ctx.beginPath();
      ctx.arc(40 + i * 56, 270 - v * 170, 5, 0, TAU);
      ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    for (let i = 0; i < 4; i++) ctx.fillRect(40, 56 + i * 14, 180 + (i % 2) * 80, 5);
  }

  // scanline
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let y = 0; y < 320; y += 4) ctx.fillRect(0, y, 512, 1);

  return canvas;
}

export function drawRug(glyph, accent, accent2) {
  const { canvas, ctx } = makeCanvas(512, 512);
  const c = 256;
  ctx.clearRect(0, 0, 512, 512);
  const g = ctx.createRadialGradient(c, c, 20, c, c, 256);
  g.addColorStop(0, hexToRgba(accent, 0.42));
  g.addColorStop(0.55, hexToRgba(accent, 0.2));
  g.addColorStop(0.9, hexToRgba(accent2, 0.08));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, 252, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.translate(c, c);
  for (const [r, alpha, width] of [[236, 0.9, 5], [216, 0.45, 2], [150, 0.25, 2]]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.strokeStyle = hexToRgba(accent2, alpha);
    ctx.lineWidth = width;
    ctx.setLineDash(r === 216 ? [4, 12] : []);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // radial ticks
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 220, Math.sin(a) * 220);
    ctx.lineTo(Math.cos(a) * (i % 3 === 0 ? 234 : 226), Math.sin(a) * (i % 3 === 0 ? 234 : 226));
    ctx.strokeStyle = hexToRgba(accent2, 0.5);
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // watermark glyph
  ctx.save();
  ctx.rotate(-0.08);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 210px ${DISPLAY_FONT}`;
  ctx.fillStyle = hexToRgba(accent2, 0.17);
  ctx.fillText(glyph, 0, 8);
  ctx.strokeStyle = hexToRgba(accent2, 0.28);
  ctx.lineWidth = 2;
  ctx.strokeText(glyph, 0, 8);
  ctx.restore();
  // sparkles
  for (let i = 0; i < 18; i++) {
    const a = (i * 2.399) % TAU;
    const rr = 60 + ((i * 53) % 150);
    ctx.fillStyle = hexToRgba('#ffffff', 0.2 + (i % 3) * 0.14);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, 1.5 + (i % 2), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  return canvas;
}

export function drawWelcomeMat() {
  const { canvas, ctx } = makeCanvas(1024, 192);
  ctx.clearRect(0, 0, 1024, 192);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setSpacing(ctx, 26);
  ctx.font = `700 84px ${LATIN_FONT}`;
  ctx.shadowColor = 'rgba(255, 143, 200, 0.95)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#ffd7ee';
  ctx.fillText('WELCOME', 512, 86);
  ctx.shadowBlur = 0;
  setSpacing(ctx, 7);
  ctx.font = `600 22px ${LATIN_FONT}`;
  ctx.fillStyle = 'rgba(210, 202, 255, 0.9)';
  ctx.fillText('NIGHT SHIFT  ·  35F  ·  SUPER SLAVE OFFICE', 512, 154);
  setSpacing(ctx, 0);
  // chevrons
  ctx.strokeStyle = 'rgba(255, 190, 228, 0.8)';
  ctx.lineWidth = 5;
  for (const cx of [86, 938]) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(cx - 22 + i * 16, 58);
      ctx.lineTo(cx - 4 + i * 16, 86);
      ctx.lineTo(cx - 22 + i * 16, 114);
      ctx.stroke();
    }
  }
  ctx.restore();
  return canvas;
}

export function drawFloorTexture() {
  const { canvas, ctx } = makeCanvas(1024, 1024);
  const { rx, rz, cz } = FLOOR;
  const W = 1024;
  const px = (x) => ((x + rx) / (2 * rx)) * W;
  const py = (z) => ((cz + rz - z) / (2 * rz)) * W;

  const bg = ctx.createLinearGradient(0, 0, 0, W);
  bg.addColorStop(0, '#100d28');
  bg.addColorStop(0.42, '#1a153d');
  bg.addColorStop(0.72, '#151132');
  bg.addColorStop(1, '#0c0a20');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, W);

  // soft pastel pools under each room doorway and lobby
  const glowAt = (x, z, r, color, alpha) => {
    const g = ctx.createRadialGradient(px(x), py(z), 0, px(x), py(z), r);
    g.addColorStop(0, hexToRgba(color, alpha));
    g.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(px(x) - r, py(z) - r, r * 2, r * 2);
  };
  glowAt(0, 2, 240, '#ff8fc8', 0.12);
  ROOM_DEFS.forEach((d) => {
    glowAt(Math.cos(d.angle) * 11.5, Math.sin(d.angle) * 11.5, 150, d.accent, 0.16);
  });
  glowAt(0, 19.5, 190, '#ffa4d6', 0.15);
  glowAt(0, 0, 190, '#8fe6ff', 0.14);

  // tile grid (2 m)
  const gridPx = (2 / (2 * rx)) * W;
  ctx.lineWidth = 1;
  for (let x = px(-rx); x <= W; x += gridPx) {
    ctx.strokeStyle = 'rgba(255,255,255,0.038)';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, W);
    ctx.stroke();
  }
  for (let y = 0; y <= W; y += gridPx) {
    ctx.strokeStyle = 'rgba(255,255,255,0.038)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // concentric inlay around the fountain
  const cx = px(0);
  const cy = py(0);
  const scale = W / (2 * rx);
  const ring = (r, width, color, dash = []) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r * scale, 0, TAU);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.restore();
  };
  ring(5.55, 5, 'rgba(255, 170, 220, 0.75)');
  ring(5.9, 1.6, 'rgba(255,255,255,0.38)', [3, 9]);
  ring(6.55, 1.6, 'rgba(160, 225, 255, 0.32)');
  ring(3.75, 3, 'rgba(170, 235, 255, 0.5)');
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 5.55 * scale, cy + Math.sin(a) * 5.55 * scale);
    ctx.lineTo(cx + Math.cos(a) * (i % 2 ? 5.9 : 6.15) * scale, cy + Math.sin(a) * (i % 2 ? 5.9 : 6.15) * scale);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // lobby arc inlay (around reception centre 0,16.6)
  ctx.save();
  ctx.beginPath();
  ctx.arc(px(0), py(16.6), 6.0 * scale, -0.72, Math.PI + 0.72, true);
  ctx.strokeStyle = 'rgba(255, 180, 225, 0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.stroke();
  ctx.restore();

  // terrazzo-like pastel flecks
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const flecks = ['#ff9fd2', '#9fdcff', '#c7b8ff', '#ffe19a', '#ffffff'];
  for (let i = 0; i < 520; i++) {
    const x = rnd() * W;
    const y = rnd() * W;
    const s = 1 + rnd() * 2.6;
    ctx.globalAlpha = 0.06 + rnd() * 0.14;
    ctx.fillStyle = flecks[i % flecks.length];
    ctx.beginPath();
    ctx.ellipse(x, y, s * 1.6, s, rnd() * 3, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // vignette edge
  const vg = ctx.createRadialGradient(cx, cy, 200, cx, cy, 620);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(4,3,14,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, W);

  return canvas;
}

export function makeSignTexture(canvas) {
  return canvasTexture(canvas, { anisotropy: 8 });
}

export function makeFloorTexture() {
  return canvasTexture(drawFloorTexture(), { anisotropy: 16 });
}
