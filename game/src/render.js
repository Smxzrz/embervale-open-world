// Embervale renderer.
// All art is drawn live on canvas: layered terrain, 2.5D houses and trees,
// a rotating lighthouse beam, day/night light, rain, fireflies and embers.
// Nothing is loaded from disk or network, so every frame is procedural and
// the whole vale ships as plain source.
import {
  W, H, clamp, lerp, dist, hash2, biomeAt, isWater, ROADS, LANDMARKS,
  FINAL_BEACON, TOWN, trees, rocks, cacti, flowers, houses, stalls, peaks,
} from './world.js';
import { questMarker } from './quests.js';

// Viewport size; must match the canvas element in index.html.
export const VW = 1280, VH = 800;
const TAU = Math.PI * 2;
// Sun elevation: tod 0.25 sunrise, 0.5 noon, 0.75 sunset, 0/1 midnight.
export const sunElev = tod => Math.sin(((tod - 0.25) / 0.5) * Math.PI);
// Cap night darkness a touch below full black so paths and rooftops stay
// readable at midnight instead of collapsing into silhouette.
export const darkness = tod => clamp(0.55 - sunElev(tod) * 1.1, 0, 0.76);
const sunsetGlow = tod => clamp(1 - Math.abs(sunElev(tod)) * 2.6, 0, 1) * (sunElev(tod) > -0.25 ? 1 : 0);

const PAL = {
  grass: ['#a8c256', '#9db84e', '#b3c964', '#93ad47'],
  forest: ['#6f9a4e', '#659145', '#7aa457', '#5d8740'],
  desert: ['#e8c98a', '#e2bf7c', '#eed49c', '#dcb672'],
  snow: ['#eef2f5', '#e4ebf2', '#f6f9fb', '#dbe5ee'],
  beach: ['#ecd9a8', '#e6d096', '#f2e2b4', '#e0c888'],
  town: ['#c9b18c', '#c2a87f', '#d1ba95', '#bda37c'],
  volcano: ['#5a4a48', '#4e403e', '#66534e', '#453836'],
  ocean: ['#3585ad', '#3280a8', '#3889b1', '#307ca6'],
  lake: ['#53aacd', '#50a6c9', '#56aed0', '#4da2c6'],
  river: ['#50a4c5', '#4b9fc0', '#55a9ca', '#489abc'],
  oasis: ['#57b8c9', '#4dafc2', '#63c2d2', '#45a5b8'],
};

// Soft ground shadow shared by trees, houses and characters; kept subtle
// (alpha ~0.2) so stacked shadows in the town do not turn muddy.
function shadow(ctx, x, y, rx, ry, a = 0.2) {
  ctx.fillStyle = `rgba(30,40,30,${a})`;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawTerrain(ctx, G, vx, vy) {
  const T = 32, x0 = Math.floor(vx / T), y0 = Math.floor(vy / T);
  for (let ty = y0; ty < y0 + VH / T + 2; ty++) for (let tx = x0; tx < x0 + VW / T + 2; tx++) {
    const wx = tx * T, wy = ty * T, cx = wx + 16, cy = wy + 16;
    const b = biomeAt(cx, cy), pal = PAL[b] || PAL.grass;
    const isW = b === 'ocean' || b === 'lake' || b === 'river' || b === 'oasis';
    ctx.fillStyle = isW ? (hash2(tx >> 2, ty >> 2) > 0.82 ? pal[1] : pal[0])
      : pal[(hash2(tx >> 2, ty >> 2) * pal.length) | 0];
    ctx.fillRect(wx - vx, wy - vy, T + 1, T + 1);
    const h1 = hash2(tx * 3 + 1, ty * 5 + 2), h2 = hash2(tx * 7 + 4, ty * 3 + 9);
    const sx = wx - vx, sy = wy - vy;
    if (b === 'ocean' || b === 'lake' || b === 'river' || b === 'oasis') {
      // Shoreline foam where water meets land.
      ctx.fillStyle = 'rgba(255,252,240,0.55)';
      if (!isWater(cx, cy - 34)) ctx.fillRect(sx, sy, T + 1, 4);
      if (!isWater(cx, cy + 34)) ctx.fillRect(sx, sy + T - 3, T + 1, 4);
      if (!isWater(cx - 34, cy)) ctx.fillRect(sx, sy, 4, T + 1);
      if (!isWater(cx + 34, cy)) ctx.fillRect(sx + T - 3, sy, 4, T + 1);
      // Animated wavelets + sun sparkle.
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
      const ph = Math.sin(G.t * 1.6 + h1 * 9) * 4;
      ctx.beginPath(); ctx.arc(sx + 7 + h1 * 18, sy + 9 + h2 * 16 + ph * 0.3, 5 + h2 * 4, Math.PI * 1.08, Math.PI * 1.85); ctx.stroke();
      if (h2 > 0.72) { ctx.fillStyle = `rgba(255,240,200,${0.25 + 0.3 * Math.abs(Math.sin(G.t * 2.4 + h1 * 20))})`; ctx.fillRect(sx + 5 + h2 * 20, sy + 6 + h1 * 20, 6, 2); }
    } else if (b === 'grass' || b === 'forest') {
      ctx.strokeStyle = b === 'grass' ? 'rgba(90,120,40,0.55)' : 'rgba(50,90,40,0.6)'; ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const gx = sx + 4 + hash2(tx + i * 13, ty) * 24, gy = sy + 7 + hash2(tx, ty + i * 17) * 22;
        const sway = Math.sin(G.t * 2 + gx * 0.05) * 2;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + sway, gy - 6, gx + sway * 1.6, gy - 11); ctx.stroke();
      }
      if (b === 'grass' && h1 > 0.86) { ctx.fillStyle = 'rgba(255,209,102,0.8)'; ctx.beginPath(); ctx.arc(sx + h2 * 28, sy + h1 * 28, 2.2, 0, TAU); ctx.fill(); }
    } else if (b === 'desert' || b === 'beach') {
      ctx.strokeStyle = 'rgba(180,140,80,0.4)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx + 16, sy + 10 + h1 * 14, 11 + h2 * 8, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    } else if (b === 'snow') {
      if (h1 > 0.6) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(sx + h2 * 28, sy + h1 * 28, 3, 3); }
    } else if (b === 'volcano') {
      if (h1 > 0.78) { ctx.fillStyle = `rgba(255,${110 + (h2 * 60) | 0},40,${0.5 + 0.4 * Math.sin(G.t * 3 + h1 * 30)})`; ctx.beginPath(); ctx.arc(sx + h2 * 27, sy + h1 * 27, 3, 0, TAU); ctx.fill(); }
    } else if (b === 'town') {
      ctx.strokeStyle = 'rgba(150,125,90,0.35)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(sx + 3, sy + 3, T - 6, T - 6);
    }
  }
  // Roads: packed-earth ribbons with a pale centre line.
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [wdt, col] of [[52, 'rgba(146,116,78,0.85)'], [42, '#d9bd8f'], [4, 'rgba(255,244,214,0.5)']]) {
    ctx.strokeStyle = col; ctx.lineWidth = wdt;
    if (wdt === 4) ctx.setLineDash([16, 22]); else ctx.setLineDash([]);
    for (const road of ROADS) {
      ctx.beginPath();
      road.forEach(([x, y], i) => i ? ctx.lineTo(x - vx, y - vy) : ctx.moveTo(x - vx, y - vy));
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  // Town streets first, then the plaza disc over them (no hard seams).
  ctx.fillStyle = 'rgba(211,185,141,0.75)';
  ctx.fillRect(1446 - vx, TOWN.y0 - vy, 108, TOWN.y1 - TOWN.y0);
  ctx.fillRect(TOWN.x0 - vx, 2046 - vy, TOWN.x1 - TOWN.x0, 108);
  ctx.fillStyle = 'rgba(216,192,150,0.92)';
  ctx.beginPath(); ctx.ellipse(TOWN.x - vx, 2050 - vy, 250, 205, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(160,130,90,0.6)'; ctx.lineWidth = 3;
  for (const r of [70, 130, 195]) { ctx.beginPath(); ctx.ellipse(TOWN.x - vx, 2050 - vy, r * 1.22, r, 0, 0, TAU); ctx.stroke(); }
}

function drawTree(ctx, t, sx, sy, time, dark) {
  const s = t.s;
  shadow(ctx, sx + 12 * s, sy + 6, 26 * s, 10 * s, 0.2);
  if (t.kind === 'pine') {
    ctx.fillStyle = '#6b4a2f'; ctx.fillRect(sx - 4 * s, sy - 16 * s, 8 * s, 18 * s);
    const greens = ['#2f6b3e', '#37794a', '#42875a'];
    for (let i = 0; i < 3; i++) {
      const wdt = (46 - i * 11) * s, top = sy - (34 + i * 26) * s, bot = sy - (6 + i * 24) * s;
      ctx.fillStyle = greens[i];
      ctx.beginPath(); ctx.moveTo(sx - wdt / 2, bot); ctx.lineTo(sx, top); ctx.lineTo(sx + wdt / 2, bot);
      ctx.quadraticCurveTo(sx, bot - 8 * s, sx - wdt / 2, bot); ctx.fill();
    }
    if (dark > 0.35) { ctx.fillStyle = 'rgba(240,246,255,0.5)'; ctx.beginPath(); ctx.moveTo(sx - 7 * s, sy - 78 * s); ctx.lineTo(sx, sy - 88 * s); ctx.lineTo(sx + 7 * s, sy - 78 * s); ctx.fill(); }
  } else if (t.kind === 'palm') {
    ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 7 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + 8 * s, sy - 34 * s, sx + 20 * s, sy - 52 * s); ctx.stroke();
    ctx.strokeStyle = '#3f9e57'; ctx.lineWidth = 5 * s;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.sin(time * 1.4 + t.x) * 0.05;
      ctx.beginPath(); ctx.moveTo(sx + 20 * s, sy - 52 * s);
      ctx.quadraticCurveTo(sx + 20 * s + Math.cos(a) * 30 * s, sy - 52 * s + Math.sin(a) * 16 * s - 12 * s,
        sx + 20 * s + Math.cos(a) * 46 * s, sy - 52 * s + Math.sin(a) * 26 * s + 6 * s);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#7a5636'; ctx.fillRect(sx - 5 * s, sy - 24 * s, 10 * s, 26 * s);
    const cols = ['#5d9a48', '#6cab52', '#7cbc5e'];
    const blobs = [[0, -52, 30], [-24, -38, 22], [24, -38, 22], [-10, -66, 20], [14, -64, 19]];
    blobs.forEach(([bx, by, br], i) => {
      ctx.fillStyle = cols[i % 3];
      ctx.beginPath(); ctx.arc(sx + bx * s, sy + by * s, br * s, 0, TAU); ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,230,160,0.35)';
    ctx.beginPath(); ctx.arc(sx - 10 * s, sy - 62 * s, 13 * s, 0, TAU); ctx.fill();
    if (t.hue > 0.8) { ctx.fillStyle = '#e4572e'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(sx + (hash2(t.x | 0, i) - 0.5) * 56 * s, sy - (36 + hash2(i, t.y | 0) * 34) * s, 3.4, 0, TAU); ctx.fill(); } }
  }
}

function drawHouse(ctx, hs, sx, sy, dark) {
  const { w, h } = hs;
  shadow(ctx, sx + 14, sy + h / 2 + 8, w * 0.58, 14, 0.24);
  ctx.fillStyle = hs.wall; rr(ctx, sx - w / 2, sy - h / 2, w, h, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,60,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // Roof prism with ridge + tile stripes.
  const rh = h * 0.78;
  ctx.fillStyle = hs.roof;
  ctx.beginPath();
  ctx.moveTo(sx - w / 2 - 8, sy - h / 2 + 6); ctx.lineTo(sx - w * 0.28, sy - h / 2 - rh);
  ctx.lineTo(sx + w * 0.28, sy - h / 2 - rh); ctx.lineTo(sx + w / 2 + 8, sy - h / 2 + 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.moveTo(sx - w * 0.28, sy - h / 2 - rh); ctx.lineTo(sx, sy - h / 2 - rh); ctx.lineTo(sx, sy - h / 2 + 6); ctx.lineTo(sx - w / 2 - 8, sy - h / 2 + 6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    const yy = sy - h / 2 + 6 - (rh + 6) * (i / 4), inset = (w / 2 + 8) - (w * 0.22 + 8) * (i / 4);
    ctx.beginPath(); ctx.moveTo(sx - inset, yy); ctx.lineTo(sx + inset, yy); ctx.stroke();
  }
  if (hs.chimney) { ctx.fillStyle = '#9a8a7d'; ctx.fillRect(sx + w * 0.2, sy - h / 2 - rh - 12, 13, 22); }
  // Door + windows (warm at night).
  ctx.fillStyle = '#6b4a2f'; rr(ctx, sx - 10, sy + h / 2 - 30, 20, 30, 8); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(sx + 5, sy + h / 2 - 15, 2.2, 0, TAU); ctx.fill();
  for (const wx of [-w * 0.32, w * 0.32]) {
    ctx.fillStyle = dark > 0.25 ? '#ffca6a' : '#bfe3ef';
    rr(ctx, sx + wx - 9, sy - 6, 18, 20, 3); ctx.fill();
    ctx.strokeStyle = '#7a5c3d'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx + wx, sy - 6); ctx.lineTo(sx + wx, sy + 14); ctx.stroke();
  }
  ctx.fillStyle = '#c94f4f';
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(sx - w / 2 + 8 + i * 9, sy + h / 2 + 3, 3.4, 0, TAU); ctx.fill(); }
}

function drawStall(ctx, s, sx, sy) {
  shadow(ctx, sx + 8, sy + 22, 40, 11, 0.22);
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(sx - 32, sy - 2, 64, 24);
  ctx.fillStyle = '#a37c50'; ctx.fillRect(sx - 32, sy - 2, 64, 6);
  const goods = ['#e4572e', '#ffd166', '#7cbc5e', '#c77dff', '#ef476f'];
  for (let i = 0; i < 5; i++) { ctx.fillStyle = goods[(i + (s.seed | 0)) % 5]; ctx.beginPath(); ctx.arc(sx - 22 + i * 11, sy + 4 + (i % 2) * 7, 5.5, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#6b4a2f'; ctx.fillRect(sx - 34, sy - 34, 5, 36); ctx.fillRect(sx + 29, sy - 34, 5, 36);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#f8f4ec' : s.awning;
    ctx.beginPath();
    ctx.moveTo(sx - 40 + i * 13.4, sy - 30); ctx.lineTo(sx - 33 + i * 13.4, sy - 46);
    ctx.lineTo(sx - 20 + i * 13.4, sy - 46); ctx.lineTo(sx - 27 + i * 13.4, sy - 30); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = s.awning;
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(sx - 33 + i * 13.4, sy - 29, 6.7, 0, Math.PI); ctx.fill(); }
}

function drawPeak(ctx, p, sx, sy, time) {
  const r = p.r;
  shadow(ctx, sx + r * 0.24, sy + r * 0.3, r * 0.85, r * 0.3, 0.18);
  if (p.volcano) {
    const g = ctx.createLinearGradient(sx, sy - r, sx, sy + r * 0.55);
    g.addColorStop(0, '#6e5a55'); g.addColorStop(1, '#453836');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(sx - r, sy + r * 0.55); ctx.lineTo(sx - r * 0.2, sy - r * 0.78);
    ctx.lineTo(sx + r * 0.2, sy - r * 0.78); ctx.lineTo(sx + r, sy + r * 0.55);
    ctx.quadraticCurveTo(sx, sy + r * 0.78, sx - r, sy + r * 0.55); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath(); ctx.moveTo(sx - r, sy + r * 0.55); ctx.lineTo(sx - r * 0.2, sy - r * 0.78); ctx.lineTo(sx, sy - r * 0.78); ctx.lineTo(sx - r * 0.25, sy + r * 0.62); ctx.closePath(); ctx.fill();
    // Lava crater + glowing cracks.
    const pulse = 0.75 + 0.25 * Math.sin(time * 2.2);
    ctx.fillStyle = '#3a2c28'; ctx.beginPath(); ctx.ellipse(sx, sy - r * 0.78, r * 0.21, r * 0.075, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(255,${120 + (pulse * 60) | 0},40,${pulse})`;
    ctx.beginPath(); ctx.ellipse(sx, sy - r * 0.78, r * 0.16, r * 0.052, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(255,140,50,${0.55 * pulse})`; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const [ox, len] of [[-0.12, 0.62], [0.05, 0.8], [0.16, 0.5]]) {
      ctx.beginPath(); ctx.moveTo(sx + ox * r, sy - r * 0.74);
      ctx.quadraticCurveTo(sx + (ox + 0.06) * r, sy - r * 0.3, sx + ox * r * 1.7, sy + r * (len - 0.35)); ctx.stroke();
    }
  } else {
    const g = ctx.createLinearGradient(sx, sy - r, sx, sy + r * 0.5);
    g.addColorStop(0, '#aebfd0'); g.addColorStop(0.45, '#8ba3ba'); g.addColorStop(1, '#6d869e');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(sx - r, sy + r * 0.5); ctx.lineTo(sx - r * 0.18, sy - r * 0.92);
    ctx.lineTo(sx + r * 0.1, sy - r); ctx.lineTo(sx + r, sy + r * 0.5);
    ctx.quadraticCurveTo(sx, sy + r * 0.72, sx - r, sy + r * 0.5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath(); ctx.moveTo(sx - r, sy + r * 0.5); ctx.lineTo(sx - r * 0.18, sy - r * 0.92); ctx.lineTo(sx - r * 0.02, sy - r * 0.95); ctx.lineTo(sx - r * 0.3, sy + r * 0.55); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f7fafc';
    ctx.beginPath(); ctx.moveTo(sx - r * 0.34, sy - r * 0.58); ctx.lineTo(sx - r * 0.18, sy - r * 0.92);
    ctx.lineTo(sx + r * 0.1, sy - r); ctx.lineTo(sx + r * 0.3, sy - r * 0.55);
    ctx.lineTo(sx + r * 0.12, sy - r * 0.66); ctx.lineTo(sx - r * 0.05, sy - r * 0.52); ctx.lineTo(sx - r * 0.2, sy - r * 0.68);
    ctx.closePath(); ctx.fill();
  }
}

export function drawPerson(ctx, x, y, face, walk, cloak, hat, opts = {}) {
  const s = opts.scale || 1, bob = Math.abs(Math.sin(walk)) * 2.4 * s;
  const flip = Math.cos(face) < -0.15 ? -1 : 1;
  shadow(ctx, x, y + 4 * s, 15 * s, 6 * s, 0.26);
  ctx.save(); ctx.translate(x, y - bob); ctx.scale(flip * s, s);
  const legSwing = Math.sin(walk) * 7;
  ctx.fillStyle = '#4a3b2e';
  rr(ctx, -8 + legSwing * 0.5, -8, 7, 12, 3); ctx.fill();
  rr(ctx, 2 - legSwing * 0.5, -8, 7, 12, 3); ctx.fill();
  // Cloak body.
  ctx.fillStyle = opts.hurt ? '#e4572e' : cloak;
  ctx.beginPath();
  ctx.moveTo(-13, 2); ctx.quadraticCurveTo(-15, -26, -7, -34); ctx.lineTo(8, -34);
  ctx.quadraticCurveTo(15, -25, 13, 2); ctx.quadraticCurveTo(0, 7, -13, 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.moveTo(-13, 2); ctx.quadraticCurveTo(-15, -26, -7, -34); ctx.lineTo(-1, -34); ctx.quadraticCurveTo(-6, -16, -5, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d4030'; ctx.fillRect(-10, -16, 21, 5);
  ctx.fillStyle = '#ffd166'; ctx.fillRect(-2, -16, 5, 5);
  // Arms.
  ctx.strokeStyle = opts.hurt ? '#e4572e' : cloak; ctx.lineWidth = 7; ctx.lineCap = 'round';
  const armSwing = Math.sin(walk) * 5;
  ctx.beginPath(); ctx.moveTo(-9, -29); ctx.lineTo(-14, -16 + armSwing * 0.4); ctx.stroke();
  if (!opts.sword) { ctx.beginPath(); ctx.moveTo(10, -29); ctx.lineTo(15, -16 - armSwing * 0.4); ctx.stroke(); }
  // Head.
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(1, -43, 10.5, 0, TAU); ctx.fill();
  const lookX = clamp(Math.cos(face) * flip, -1, 1) * 3.4, lookY = clamp(Math.sin(face), -1, 1) * 2;
  ctx.fillStyle = '#33302e';
  ctx.beginPath(); ctx.arc(1 + lookX - 3.4, -43 + lookY, 1.5, 0, TAU); ctx.arc(1 + lookX + 3.6, -43 + lookY, 1.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,50,0.8)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(1 + lookX, -38.5 + lookY, 3, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  ctx.fillStyle = 'rgba(240,140,120,0.55)';
  ctx.beginPath(); ctx.arc(-5 + lookX, -39, 2.6, 0, TAU); ctx.arc(8 + lookX, -39, 2.6, 0, TAU); ctx.fill();
  // Hats / hair.
  if (hat === 'hood') {
    ctx.fillStyle = cloak;
    ctx.beginPath(); ctx.arc(0, -45, 13, Math.PI * 0.95, Math.PI * 2.08); ctx.quadraticCurveTo(14, -34, 9, -31); ctx.lineTo(-9, -31); ctx.quadraticCurveTo(-14, -35, -13, -45); ctx.fill();
  } else if (hat === 'straw') {
    ctx.fillStyle = '#e8c97a'; ctx.beginPath(); ctx.ellipse(1, -50, 16, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d9b45e'; ctx.beginPath(); ctx.arc(1, -51, 9, Math.PI, TAU); ctx.fill();
  } else if (hat === 'helm') {
    ctx.fillStyle = '#b8c2cc'; ctx.beginPath(); ctx.arc(1, -45, 11.5, Math.PI, TAU); ctx.fill();
    ctx.fillRect(-10, -46, 23, 4);
    ctx.fillStyle = '#c94f4f'; ctx.fillRect(-1, -62, 4, 10);
  } else if (hat === 'feather') {
    ctx.fillStyle = '#2e6f6a'; ctx.beginPath(); ctx.arc(1, -46, 11, Math.PI * 0.98, TAU); ctx.fill();
    ctx.fillRect(-10, -47, 23, 4.5);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(9, -54); ctx.quadraticCurveTo(17, -66, 13, -74); ctx.stroke();
  } else {
    ctx.fillStyle = opts.hair || '#6b4a2f';
    ctx.beginPath(); ctx.arc(1, -46, 10.8, Math.PI * 0.95, TAU * 1.02); ctx.quadraticCurveTo(6, -50, 1, -49); ctx.quadraticCurveTo(-5, -50, -9, -45); ctx.fill();
    if (hat === 'cap') { ctx.fillStyle = cloak; ctx.fillRect(6, -49, 11, 4); }
  }
  ctx.restore();
  // Sword (world-space so swings read in every direction).
  if (opts.sword) {
    const swing = opts.swingT > 0 ? (0.24 - opts.swingT) / 0.24 : 0;
    const base = face + 0.5, ang = opts.swingT > 0 ? lerp(base - 1.5, base + 0.9, swing) : face + 0.85;
    const hx = x + Math.cos(face) * 12 * s, hy = y - 24 * s - bob + Math.sin(face) * 6 * s;
    if (opts.swingT > 0) {
      ctx.fillStyle = `rgba(220,240,255,${0.4 * (1 - swing)})`;
      ctx.beginPath(); ctx.moveTo(hx, hy);
      ctx.arc(hx, hy, 58 * s, base - 1.5, ang); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 4.5 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(ang) * 40 * s, hy + Math.sin(ang) * 40 * s); ctx.stroke();
    ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 4 * s;
    ctx.beginPath(); ctx.moveTo(hx - Math.cos(ang) * 8 * s, hy - Math.sin(ang) * 8 * s); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3 * s;
    const gx = hx + Math.cos(ang) * 3, gy = hy + Math.sin(ang) * 3;
    ctx.beginPath(); ctx.moveTo(gx - Math.cos(ang + Math.PI / 2) * 7, gy - Math.sin(ang + Math.PI / 2) * 7);
    ctx.lineTo(gx + Math.cos(ang + Math.PI / 2) * 7, gy + Math.sin(ang + Math.PI / 2) * 7); ctx.stroke();
  }
}

function drawHorse(ctx, h, sx, sy, rider) {
  shadow(ctx, sx, sy + 16, 44, 13, 0.26);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(h.face);
  const gallop = Math.sin(h.walk * 1.15), moving = Math.abs(Math.sin(h.walk)) > 0.02 && rider;
  ctx.strokeStyle = h.coat; ctx.lineWidth = 8; ctx.lineCap = 'round';
  for (const [lx, ly, ph] of [[24, 10, 0], [24, -10, Math.PI], [-26, 10, Math.PI], [-26, -10, 0]]) {
    const sw = moving ? Math.sin(h.walk * 1.15 + ph) * 13 : 0;
    ctx.beginPath(); ctx.moveTo(lx, ly * 0.5); ctx.lineTo(lx + sw, ly + 18); ctx.stroke();
    ctx.fillStyle = '#3a2c20'; ctx.beginPath(); ctx.arc(lx + sw, ly + 19, 4, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = h.mane; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-40, 0); ctx.quadraticCurveTo(-58, 4 + gallop * 3, -62, 20); ctx.stroke();
  ctx.fillStyle = h.coat;
  ctx.beginPath(); ctx.ellipse(0, 0, 44, 19, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.ellipse(-4, -7, 34, 10, 0, 0, TAU); ctx.fill();
  // Neck + head.
  ctx.fillStyle = h.coat;
  ctx.beginPath(); ctx.moveTo(30, -12); ctx.lineTo(56, -26); ctx.lineTo(66, -14); ctx.lineTo(44, 8); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.ellipse(64, -16, 17, 9.5, 0.5, 0, TAU); ctx.fill();
  ctx.fillStyle = h.mane;
  ctx.beginPath(); ctx.moveTo(28, -14); ctx.lineTo(54, -30); ctx.lineTo(58, -22); ctx.lineTo(36, -4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(50, -28); ctx.lineTo(54, -38); ctx.lineTo(58, -27); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2e2119'; ctx.beginPath(); ctx.arc(62, -19, 2.6, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(46,33,25,0.8)'; ctx.beginPath(); ctx.arc(78, -9, 2.2, 0, TAU); ctx.fill();
  // Saddle + blanket.
  ctx.fillStyle = '#c94f4f'; rr(ctx, -16, -17, 34, 34, 6); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.fillRect(-16, -17, 34, 4); ctx.fillRect(-16, 13, 34, 4);
  ctx.fillStyle = '#7a5230'; rr(ctx, -11, -11, 24, 22, 6); ctx.fill();
  ctx.restore();
}

function drawBoat(ctx, b, sx, sy, time) {
  const bob = Math.sin(time * 1.8 + b.x * 0.01) * 2.5;
  shadow(ctx, sx, sy + 14, 52, 15, 0.2);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(sx, sy + 10, 58 + Math.sin(time * 2) * 4, 17, 0, 0, TAU); ctx.stroke();
  ctx.save(); ctx.translate(sx, sy + bob); ctx.rotate(b.face);
  ctx.fillStyle = '#8a5a36';
  ctx.beginPath(); ctx.moveTo(-52, -16); ctx.quadraticCurveTo(30, -22, 62, 0); ctx.quadraticCurveTo(30, 22, -52, 16);
  ctx.quadraticCurveTo(-62, 0, -52, -16); ctx.fill();
  ctx.fillStyle = '#a97a4c';
  ctx.beginPath(); ctx.moveTo(-44, -11); ctx.quadraticCurveTo(26, -16, 50, 0); ctx.quadraticCurveTo(26, 16, -44, 11);
  ctx.quadraticCurveTo(-52, 0, -44, -11); ctx.fill();
  ctx.strokeStyle = 'rgba(90,58,32,0.7)'; ctx.lineWidth = 2;
  for (const px of [-28, -6, 16]) { ctx.beginPath(); ctx.moveTo(px, -13); ctx.lineTo(px, 13); ctx.stroke(); }
  ctx.fillStyle = '#6b4a2f'; ctx.fillRect(-3, -3, 6, 6);
  ctx.restore();
  // Mast + sail stay upright for readability.
  ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx, sy + bob); ctx.lineTo(sx, sy - 88 + bob); ctx.stroke();
  const billow = Math.sin(time * 2.2) * 5;
  ctx.fillStyle = '#f8f1de';
  ctx.beginPath(); ctx.moveTo(sx + 3, sy - 86 + bob);
  ctx.quadraticCurveTo(sx + 44 + billow, sy - 52 + bob, sx + 3, sy - 14 + bob); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(160,130,90,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#c94f4f';
  ctx.beginPath(); ctx.arc(sx + 17 + billow * 0.4, sy - 50 + bob, 8, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.moveTo(sx, sy - 88 + bob); ctx.lineTo(sx + 24, sy - 82 + bob); ctx.lineTo(sx, sy - 76 + bob); ctx.closePath(); ctx.fill();
}

// Miso, the cartographer's dog: cream coat, red scarf, wagging tail.
function drawDog(ctx, d, sx, sy, time) {
  shadow(ctx, sx, sy + 9, 22, 7, 0.24);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(d.face);
  const run = Math.sin(d.walk * 2.2), wag = Math.sin(time * 9) * 0.5;
  ctx.strokeStyle = '#c9a06a'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
  for (const [lx, ly, ph] of [[11, 5, 0], [11, -5, Math.PI], [-12, 5, Math.PI], [-12, -5, 0]]) {
    ctx.beginPath(); ctx.moveTo(lx, ly * 0.4); ctx.lineTo(lx + Math.sin(d.walk * 2.2 + ph) * 7, ly + 10); ctx.stroke();
  }
  ctx.strokeStyle = '#e8cf9e'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-19, 0); ctx.quadraticCurveTo(-30, -6 + wag * 7, -34, -14 + wag * 9); ctx.stroke();
  ctx.fillStyle = '#eed9ac';
  ctx.beginPath(); ctx.ellipse(0, 0, 21, 10.5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d9b878';
  ctx.beginPath(); ctx.ellipse(-6, -3, 11, 6.5, 0.3, 0, TAU); ctx.fill();
  ctx.fillStyle = '#eed9ac';
  ctx.beginPath(); ctx.ellipse(21, -3, 10, 8, 0.2, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(27, -2); ctx.lineTo(37, 1); ctx.lineTo(27, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b5814a';
  ctx.beginPath(); ctx.ellipse(16, -9, 5, 8, 0.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c94f4f'; ctx.fillRect(11, -8, 6, 15);
  ctx.fillStyle = '#2e2119'; ctx.beginPath(); ctx.arc(24, -5, 2, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(36, 1, 2.2, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.font = '600 12.5px Georgia, serif'; ctx.textAlign = 'center';
  const tw = ctx.measureText('Miso').width + 14;
  ctx.fillStyle = 'rgba(43,32,24,0.55)'; rr(ctx, sx - tw / 2, sy - 42, tw, 19, 9); ctx.fill();
  ctx.fillStyle = '#ffe9b8'; ctx.fillText('Miso', sx, sy - 28);
  if (d.bubble && d.bubbleT > 0) {
    ctx.font = 'bold 14px Georgia, serif';
    const bw = ctx.measureText(d.bubble).width + 20;
    ctx.fillStyle = 'rgba(255,251,240,0.96)'; rr(ctx, sx - bw / 2, sy - 72, bw, 25, 12); ctx.fill();
    ctx.fillStyle = '#4a3b2e'; ctx.fillText(d.bubble, sx, sy - 55);
  }
}

function drawChest(ctx, c, sx, sy, time) {
  shadow(ctx, sx, sy + 14, 30, 9, 0.26);
  if (!c.opened) glow(ctx, sx, sy - 8, 62, 'rgba(255,209,102,A)', 0.30 + 0.14 * Math.sin(time * 3 + c.x));
  ctx.fillStyle = '#7a5230'; rr(ctx, sx - 26, sy - 16, 52, 30, 5); ctx.fill();
  ctx.strokeStyle = '#54381e'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#8a6138';
  if (c.opened) {
    ctx.save(); ctx.translate(sx - 26, sy - 16); ctx.rotate(-0.85); rr(ctx, 0, -15, 52, 15, 6); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(sx - 16 + i * 6.5, sy - 17 + Math.sin(i * 2.4) * 2, 4.6, 0, TAU); ctx.fill(); }
  } else {
    ctx.beginPath(); ctx.moveTo(sx - 26, sy - 16); ctx.quadraticCurveTo(sx, sy - 38, sx + 26, sy - 16); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#c9962e'; ctx.fillRect(sx - 4, sy - 24, 8, 30);
  ctx.fillStyle = '#ffd166'; rr(ctx, sx - 8, sy - 12, 16, 15, 3); ctx.fill();
  ctx.strokeStyle = '#8a6420'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#5d4030'; ctx.beginPath(); ctx.arc(sx, sy - 6, 3, 0, TAU); ctx.fill();
  if (!c.opened) {
    ctx.fillStyle = '#fff3c4'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('✦', sx + 30, sy - 34 + Math.sin(time * 3.4 + c.y) * 4);
  }
}

function drawWolf(ctx, w, sx, sy, dark) {
  shadow(ctx, sx, sy + 12, 30, 9, 0.25);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(w.face);
  const run = Math.sin(w.walk);
  ctx.strokeStyle = '#5d6672'; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
  for (const [lx, ly, ph] of [[16, 7, 0], [16, -7, Math.PI], [-18, 7, Math.PI], [-18, -7, 0]]) {
    ctx.beginPath(); ctx.moveTo(lx, ly * 0.4); ctx.lineTo(lx + Math.sin(w.walk + ph) * 9, ly + 13); ctx.stroke();
  }
  ctx.strokeStyle = '#4c545f'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-28, 0); ctx.quadraticCurveTo(-42, -4 + run * 2, -46, 8); ctx.stroke();
  ctx.fillStyle = w.hurtT > 0 ? '#d98a7a' : '#6e7885';
  ctx.beginPath(); ctx.ellipse(0, 0, 31, 14.5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#87919d';
  ctx.beginPath(); ctx.ellipse(-2, -5, 24, 8.5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = w.hurtT > 0 ? '#d98a7a' : '#77828f';
  ctx.beginPath(); ctx.ellipse(30, -4, 14, 10, 0.25, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(38, -2); ctx.lineTo(52, 2); ctx.lineTo(38, 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4c545f';
  ctx.beginPath(); ctx.moveTo(22, -12); ctx.lineTo(26, -22); ctx.lineTo(31, -11); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(31, -13); ctx.lineTo(36, -22); ctx.lineTo(39, -11); ctx.closePath(); ctx.fill();
  ctx.fillStyle = dark > 0.3 ? '#ffd166' : '#2e2119';
  ctx.beginPath(); ctx.arc(36, -6, 2.4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2e2119'; ctx.beginPath(); ctx.arc(51, 2, 2.6, 0, TAU); ctx.fill();
  ctx.restore();
  if (w.hp < 34) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(ctx, sx - 22, sy - 38, 44, 6, 3); ctx.fill();
    ctx.fillStyle = '#e4572e'; rr(ctx, sx - 21, sy - 37, 42 * clamp(w.hp / 34, 0, 1), 4, 2); ctx.fill();
  }
}

function flame(ctx, x, y, s, time, seed = 0) {
  const f = Math.sin(time * 11 + seed) * 0.16 + Math.sin(time * 23 + seed * 2) * 0.08;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(255,120,40,0.9)';
  ctx.beginPath(); ctx.moveTo(-11, 0); ctx.quadraticCurveTo(-13, -20, f * 22, -38 - f * 14);
  ctx.quadraticCurveTo(13, -20, 11, 0); ctx.quadraticCurveTo(0, 6, -11, 0); ctx.fill();
  ctx.fillStyle = 'rgba(255,190,80,0.95)';
  ctx.beginPath(); ctx.moveTo(-6.5, 0); ctx.quadraticCurveTo(-7, -13, f * 14, -25);
  ctx.quadraticCurveTo(7, -13, 6.5, 0); ctx.quadraticCurveTo(0, 4, -6.5, 0); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.ellipse(0, -6, 3.4, 6.5, 0, 0, TAU); ctx.fill();
  ctx.restore();
}
function glow(ctx, x, y, r, color, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color.replace('A', String(a)));
  g.addColorStop(1, color.replace('A', '0'));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

function drawLandmark(ctx, G, l, sx, sy, dark) {
  const charted = G.charted.has(l.id);
  if (l.icon === 'bell') {
    shadow(ctx, sx + 16, sy + 46, 52, 15, 0.26);
    ctx.fillStyle = '#e9dcc0'; rr(ctx, sx - 34, sy - 92, 68, 138, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(130,100,70,0.6)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#d8c096'; ctx.fillRect(sx - 34, sy - 30, 68, 9); ctx.fillRect(sx - 34, sy + 12, 68, 9);
    ctx.fillStyle = '#4a3b2e'; rr(ctx, sx - 13, sy + 8, 26, 38, 11); ctx.fill();
    ctx.fillStyle = '#3a4a5a'; rr(ctx, sx - 20, sy - 84, 40, 44, 16); ctx.fill();
    ctx.fillStyle = '#e8b84b';
    ctx.beginPath(); ctx.moveTo(sx - 13, sy - 44); ctx.quadraticCurveTo(sx - 14, sy - 70, sx, sy - 74);
    ctx.quadraticCurveTo(sx + 14, sy - 70, sx + 13, sy - 44); ctx.lineTo(sx + 16, sy - 38); ctx.lineTo(sx - 16, sy - 38); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b5523c';
    ctx.beginPath(); ctx.moveTo(sx - 44, sy - 90); ctx.lineTo(sx, sy - 140); ctx.lineTo(sx + 44, sy - 90); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a3b2c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx, sy - 140); ctx.lineTo(sx, sy - 158); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(sx, sy - 158); ctx.lineTo(sx + 26, sy - 151); ctx.lineTo(sx, sy - 144); ctx.closePath(); ctx.fill();
    ctx.fillStyle = dark > 0.25 ? '#ffca6a' : '#bfe3ef';
    rr(ctx, sx - 8, sy - 18, 16, 20, 7); ctx.fill();
  } else if (l.icon === 'lighthouse') {
    shadow(ctx, sx + 18, sy + 42, 46, 13, 0.26);
    ctx.fillStyle = '#8d99a6'; ctx.beginPath(); ctx.ellipse(sx, sy + 40, 52, 18, 0, 0, TAU); ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#c94f4f' : '#f8f4ec';
      const yb = sy + 38 - i * 30, wb = 30 - i * 3.2, wt = 30 - (i + 1) * 3.2;
      ctx.beginPath(); ctx.moveTo(sx - wb, yb); ctx.lineTo(sx - wt, yb - 30); ctx.lineTo(sx + wt, yb - 30); ctx.lineTo(sx + wb, yb); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#3a4a5a'; rr(ctx, sx - 17, sy - 140, 34, 30, 4); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(sx, sy - 125, 10, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2e3a46';
    ctx.beginPath(); ctx.moveTo(sx - 22, sy - 138); ctx.lineTo(sx, sy - 166); ctx.lineTo(sx + 22, sy - 138); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a3b2e'; rr(ctx, sx - 9, sy + 8, 18, 30, 8); ctx.fill();
    if (dark > 0.12) {
      const a = G.t * 0.55;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const dir of [a, a + Math.PI]) {
        const g = ctx.createLinearGradient(sx, sy - 125, sx + Math.cos(dir) * 520, sy - 125 + Math.sin(dir) * 200);
        g.addColorStop(0, `rgba(255,233,168,${0.34 * dark + 0.08})`); g.addColorStop(1, 'rgba(255,233,168,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(sx, sy - 125);
        ctx.lineTo(sx + Math.cos(dir - 0.09) * 540, sy - 125 + Math.sin(dir - 0.09) * 220);
        ctx.lineTo(sx + Math.cos(dir + 0.09) * 540, sy - 125 + Math.sin(dir + 0.09) * 220);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  } else if (l.icon === 'ruins') {
    const cols = [[-95, 30, 86], [-45, 44, 128], [8, 50, 150], [62, 42, 112], [108, 26, 64]];
    for (const [ox, oy, hh] of cols) {
      shadow(ctx, sx + ox + 10, sy + oy + 8, 24, 8, 0.2);
      ctx.fillStyle = '#d9d2c0'; rr(ctx, sx + ox - 13, sy + oy - hh, 26, hh, 4); ctx.fill();
      ctx.fillStyle = '#c4bba4'; ctx.fillRect(sx + ox - 17, sy + oy - hh - 9, 34, 11); ctx.fillRect(sx + ox - 17, sy + oy - 8, 34, 10);
      ctx.strokeStyle = 'rgba(120,110,90,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx + ox - 5, sy + oy - hh + 8); ctx.lineTo(sx + ox - 5, sy + oy - 12);
      ctx.moveTo(sx + ox + 6, sy + oy - hh + 8); ctx.lineTo(sx + ox + 6, sy + oy - 12); ctx.stroke();
      ctx.fillStyle = 'rgba(95,150,80,0.8)';
      ctx.beginPath(); ctx.arc(sx + ox - 10, sy + oy - hh + 16, 8, 0, TAU); ctx.arc(sx + ox + 9, sy + oy - 26, 7, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#cfc6ae';
    ctx.save(); ctx.translate(sx - 70, sy + 74); ctx.rotate(0.5); rr(ctx, -34, -11, 68, 22, 9); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(sx + 84, sy + 80); ctx.rotate(-0.35); rr(ctx, -28, -10, 56, 20, 9); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#e9e2cf'; ctx.beginPath(); ctx.ellipse(sx + 4, sy + 66, 86, 24, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#b8ab8c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(sx + 4, sy + 66, 60, 16, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#8a7a5c'; ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('✦', sx + 4, sy + 72);
  } else if (l.icon === 'shrine') {
    shadow(ctx, sx + 12, sy + 40, 56, 14, 0.22);
    ctx.fillStyle = '#eef2f5'; ctx.beginPath(); ctx.ellipse(sx, sy + 38, 78, 24, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#b5523c';
    ctx.fillRect(sx - 52, sy - 66, 12, 104); ctx.fillRect(sx + 40, sy - 66, 12, 104);
    ctx.beginPath(); ctx.moveTo(sx - 74, sy - 78); ctx.quadraticCurveTo(sx, sy - 96, sx + 74, sy - 78);
    ctx.lineTo(sx + 74, sy - 64); ctx.quadraticCurveTo(sx, sy - 80, sx - 74, sy - 64); ctx.closePath(); ctx.fill();
    ctx.fillRect(sx - 58, sy - 48, 116, 9);
    ctx.fillStyle = '#f7fafc'; ctx.fillRect(sx - 74, sy - 84, 148, 7);
    for (const bx of [-30, 0, 30]) {
      ctx.strokeStyle = '#7a5c3d'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx + bx, sy - 39); ctx.lineTo(sx + bx, sy - 26); ctx.stroke();
      ctx.fillStyle = '#e8b84b'; ctx.beginPath(); ctx.arc(sx + bx, sy - 19, 7, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#9a8a7d'; rr(ctx, sx - 20, sy + 4, 40, 34, 4); ctx.fill();
    flame(ctx, sx - 34, sy + 30, 0.75, G.t, 3); flame(ctx, sx + 34, sy + 30, 0.75, G.t, 7);
  } else if (l.icon === 'oasis') {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.4;
      drawTree(ctx, { x: l.x + Math.cos(a) * 128, y: l.y + Math.sin(a) * 104, kind: 'palm', s: 1.15 + (i % 3) * 0.16, hue: 0 },
        sx + Math.cos(a) * 128, sy + Math.sin(a) * 104, G.t, dark);
    }
    ctx.fillStyle = '#8d99a6';
    for (const [ox, oy] of [[-70, 62], [76, 54], [30, -84]]) { ctx.beginPath(); ctx.ellipse(sx + ox, sy + oy, 22, 13, 0.4, 0, TAU); ctx.fill(); }
  }
  // Charted marker: a golden survey pin + name plate when close.
  const pd = dist(G.player.x, G.player.y, l.x, l.y);
  if (pd < 430) {
    const bobY = Math.sin(G.t * 2.4 + l.x) * 4;
    const my = sy - (l.icon === 'lighthouse' ? 196 : l.icon === 'bell' ? 188 : 150) + bobY;
    ctx.fillStyle = charted ? '#ffd166' : 'rgba(248,244,236,0.92)';
    ctx.strokeStyle = '#7a5c2e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, my, 15, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - 8, my + 11); ctx.lineTo(sx, my + 26); ctx.lineTo(sx + 8, my + 11); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5d4030'; ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(charted ? '✓' : '?', sx, my + 1);
    ctx.font = '600 15px Georgia, serif';
    const tw = ctx.measureText(l.name).width + 22;
    ctx.fillStyle = 'rgba(43,32,24,0.72)'; rr(ctx, sx - tw / 2, my - 46, tw, 25, 12); ctx.fill();
    ctx.fillStyle = '#f8ecd2'; ctx.fillText(l.name, sx, my - 33);
    ctx.textBaseline = 'alphabetic';
  }
}

const LAMPS = [];
for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; LAMPS.push([TOWN.x + Math.cos(a) * 245, 2050 + Math.sin(a) * 198]); }
LAMPS.push([1500, 1760], [1500, 2440], [1140, 2100], [1860, 2100], [1500, 2100]);

export function drawWorld(ctx, G) {
  const vx = G.cam.x - VW / 2, vy = G.cam.y - VH / 2;
  const dark = darkness(G.tod);
  const inView = (x, y, m = 190) => x > vx - m && x < vx + VW + m && y > vy - m && y < vy + VH + m;
  drawTerrain(ctx, G, vx, vy);
  // Docks.
  for (const d of [{ x: 2808, y: 1260 }, { x: 370, y: 2680 }]) if (inView(d.x, d.y)) {
    ctx.fillStyle = '#8a6a44';
    ctx.save(); ctx.translate(d.x - vx, d.y - vy); ctx.rotate(d.x > 1000 ? Math.PI / 2 : 0.5);
    for (let i = 0; i < 6; i++) ctx.fillRect(i * 17 - 8, -26, 14, 52);
    ctx.fillStyle = '#6b4a2f'; ctx.fillRect(-8, -26, 6, 52);
    ctx.restore();
  }
  // Flowers.
  for (const f of flowers) if (inView(f.x, f.y, 30)) {
    ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(f.x - vx, f.y - vy, 3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff8e0'; ctx.beginPath(); ctx.arc(f.x - vx, f.y - vy, 1.3, 0, TAU); ctx.fill();
  }
  // Y-sorted draw list: scenery and actors share one painter's order.
  const list = [];
  for (const p of peaks) if (inView(p.x, p.y, p.r + 120)) list.push({ y: p.y + p.r * 0.4, f: () => drawPeak(ctx, p, p.x - vx, p.y - vy, G.t) });
  for (const t of trees) if (inView(t.x, t.y, 130)) list.push({ y: t.y, f: () => drawTree(ctx, t, t.x - vx, t.y - vy, G.t, biomeAt(t.x, t.y) === 'snow' ? 1 : 0) });
  for (const c of cacti) if (inView(c.x, c.y, 80)) list.push({ y: c.y, f: () => {
    const sx = c.x - vx, sy = c.y - vy, s = c.s;
    shadow(ctx, sx + 8, sy + 4, 18 * s, 7 * s, 0.2);
    ctx.strokeStyle = '#4e8e5a'; ctx.lineWidth = 13 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 46 * s); ctx.stroke();
    ctx.lineWidth = 9 * s;
    ctx.beginPath(); ctx.moveTo(sx, sy - 28 * s); ctx.lineTo(sx - 17 * s, sy - 28 * s); ctx.lineTo(sx - 17 * s, sy - 42 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx, sy - 20 * s); ctx.lineTo(sx + 16 * s, sy - 20 * s); ctx.lineTo(sx + 16 * s, sy - 36 * s); ctx.stroke();
    ctx.fillStyle = '#ef476f'; ctx.beginPath(); ctx.arc(sx, sy - 50 * s, 5 * s, 0, TAU); ctx.fill();
  } });
  for (const r of rocks) if (inView(r.x, r.y, 90)) list.push({ y: r.y, f: () => {
    const sx = r.x - vx, sy = r.y - vy, s = r.s;
    shadow(ctx, sx + 7 * s, sy + 6 * s, 24 * s, 9 * s, 0.2);
    ctx.fillStyle = '#98a2ad';
    ctx.beginPath();
    ctx.moveTo(sx - 24 * s, sy + 8 * s); ctx.lineTo(sx - 14 * s, sy - 14 * s); ctx.lineTo(sx + 2 * s, sy - 22 * s);
    ctx.lineTo(sx + 20 * s, sy - 8 * s); ctx.lineTo(sx + 24 * s, sy + 8 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b4bfc9';
    ctx.beginPath(); ctx.moveTo(sx - 14 * s, sy - 14 * s); ctx.lineTo(sx + 2 * s, sy - 22 * s); ctx.lineTo(sx + 6 * s, sy - 2 * s); ctx.lineTo(sx - 8 * s, sy + 2 * s); ctx.closePath(); ctx.fill();
  } });
  for (const hs of houses) if (inView(hs.x, hs.y, 170)) list.push({ y: hs.y + hs.h / 2, f: () => drawHouse(ctx, hs, hs.x - vx, hs.y - vy, dark) });
  for (const s of stalls) if (inView(s.x, s.y, 120)) list.push({ y: s.y + 24, f: () => drawStall(ctx, s, s.x - vx, s.y - vy) });
  // Town walls + gate towers.
  list.push({ y: TOWN.y0, f: () => drawWallRun(ctx, vx, vy, TOWN.x0, TOWN.y0, TOWN.x1, TOWN.y0) });
  list.push({ y: TOWN.y1 + 30, f: () => { drawWallRun(ctx, vx, vy, TOWN.x0, TOWN.y1, 1420, TOWN.y1); drawWallRun(ctx, vx, vy, 1580, TOWN.y1, TOWN.x1, TOWN.y1); drawGate(ctx, 1500 - vx, TOWN.y1 - vy); } });
  list.push({ y: 2100, f: () => { drawWallRun(ctx, vx, vy, TOWN.x0, TOWN.y0, TOWN.x0, 2020); drawWallRun(ctx, vx, vy, TOWN.x0, 2180, TOWN.x0, TOWN.y1); drawGate(ctx, TOWN.x0 - vx, 2100 - vy); } });
  list.push({ y: 2100, f: () => { drawWallRun(ctx, vx, vy, TOWN.x1, TOWN.y0, TOWN.x1, 2020); drawWallRun(ctx, vx, vy, TOWN.x1, 2180, TOWN.x1, TOWN.y1); drawGate(ctx, TOWN.x1 - vx, 2100 - vy); } });
  // Fountain.
  list.push({ y: 2094, f: () => {
    const sx = TOWN.x - vx, sy = 2050 - vy;
    shadow(ctx, sx + 8, sy + 34, 56, 15, 0.22);
    ctx.fillStyle = '#b8c2cc'; ctx.beginPath(); ctx.ellipse(sx, sy + 16, 56, 24, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#57b2d1'; ctx.beginPath(); ctx.ellipse(sx, sy + 12, 47, 19, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(sx - 14, sy + 8, 16, 5, -0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#98a2ad'; ctx.fillRect(sx - 6, sy - 30, 12, 42);
    ctx.beginPath(); ctx.ellipse(sx, sy - 30, 24, 9, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(200,235,255,0.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const ox of [-18, 0, 18]) {
      ctx.beginPath(); ctx.moveTo(sx + ox * 0.3, sy - 44);
      ctx.quadraticCurveTo(sx + ox, sy - 34, sx + ox * 1.5, sy + 8 + Math.sin(G.t * 6 + ox) * 2); ctx.stroke();
    }
    ctx.fillStyle = '#e8b84b'; ctx.beginPath(); ctx.arc(sx, sy - 50, 6, 0, TAU); ctx.fill();
  } });
  for (const l of LANDMARKS) if (l.icon !== 'volcano' && inView(l.x, l.y, 560)) list.push({ y: l.y + 46, f: () => drawLandmark(ctx, G, l, l.x - vx, l.y - vy, dark) });
  // Final beacon + braziers.
  if (inView(FINAL_BEACON.x, FINAL_BEACON.y, 300)) list.push({ y: FINAL_BEACON.y + 30, f: () => {
    const sx = FINAL_BEACON.x - vx, sy = FINAL_BEACON.y - vy;
    shadow(ctx, sx + 12, sy + 34, 48, 13, 0.24);
    ctx.fillStyle = '#a89a86';
    ctx.beginPath(); ctx.moveTo(sx - 34, sy + 34); ctx.lineTo(sx - 16, sy - 46); ctx.lineTo(sx + 16, sy - 46); ctx.lineTo(sx + 34, sy + 34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c2b49c'; ctx.beginPath(); ctx.moveTo(sx - 34, sy + 34); ctx.lineTo(sx - 16, sy - 46); ctx.lineTo(sx, sy - 46); ctx.lineTo(sx - 8, sy + 34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d4a38'; ctx.beginPath(); ctx.ellipse(sx, sy - 48, 30, 11, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3a2c20';
    for (const a of [0.4, 2.2, 4.1]) { ctx.save(); ctx.translate(sx, sy - 52); ctx.rotate(a); ctx.fillRect(-20, -4, 40, 8); ctx.restore(); }
    if (G.finalLit) flame(ctx, sx, sy - 50, 2.1, G.t, 5);
    else if (Math.sin(G.t * 2) > 0) { ctx.fillStyle = 'rgba(255,180,90,0.8)'; ctx.beginPath(); ctx.arc(sx, sy - 56, 3, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#8a7a5c'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('✦', sx, sy + 8);
  } });
  for (const b of G.braziers) if (inView(b.x, b.y, 160)) list.push({ y: b.y + 16, f: () => {
    const sx = b.x - vx, sy = b.y - vy;
    shadow(ctx, sx + 6, sy + 16, 28, 9, 0.22);
    ctx.fillStyle = '#6e6257';
    ctx.beginPath(); ctx.moveTo(sx - 12, sy + 16); ctx.lineTo(sx - 6, sy - 16); ctx.lineTo(sx + 6, sy - 16); ctx.lineTo(sx + 12, sy + 16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a4038'; ctx.beginPath(); ctx.ellipse(sx, sy - 18, 24, 9, 0, 0, TAU); ctx.fill();
    if (b.lit) flame(ctx, sx, sy - 20, 1.15, G.t, b.x * 0.01);
  } });
  // Herbs + pickups.
  for (const h of G.herbs) if (!h.taken && inView(h.x, h.y, 90)) list.push({ y: h.y, f: () => {
    const sx = h.x - vx, sy = h.y - vy, pulse = 0.7 + 0.3 * Math.sin(G.t * 3.4 + h.x);
    glow(ctx, sx, sy - 12, 44, 'rgba(190,205,255,A)', 0.4 * pulse + dark * 0.3);
    ctx.strokeStyle = '#9fb8e8'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const ox of [-9, 0, 9]) { ctx.beginPath(); ctx.moveTo(sx + ox, sy + 6); ctx.quadraticCurveTo(sx + ox * 1.4, sy - 10, sx + ox * 1.8, sy - 22); ctx.stroke(); }
    ctx.fillStyle = '#e6ecff';
    for (const ox of [-16, 0, 16]) { ctx.beginPath(); ctx.arc(sx + ox, sy - 24 + Math.abs(ox) * 0.3, 5, 0, TAU); ctx.fill(); }
  } });
  for (const pk of G.pickups) if (inView(pk.x, pk.y, 80)) list.push({ y: pk.y, f: () => {
    const sx = pk.x - vx, sy = pk.y - vy + Math.sin(G.t * 3.6 + pk.bob) * 3;
    shadow(ctx, sx, pk.y - vy + 8, 12, 4.5, 0.2);
    if (pk.kind === 'coin') {
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(sx, sy, 9, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#c9962e'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#c9962e'; ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('¢', sx, sy + 0.5); ctx.textBaseline = 'alphabetic';
    } else if (pk.kind === 'meat') {
      ctx.fillStyle = '#c96f5a'; ctx.beginPath(); ctx.ellipse(sx, sy, 13, 9.5, 0.6, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#f3e2c2'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx + 8, sy + 6); ctx.lineTo(sx + 17, sy + 13); ctx.stroke();
      ctx.fillStyle = '#f3e2c2'; ctx.beginPath(); ctx.arc(sx + 18, sy + 11, 4.4, 0, TAU); ctx.arc(sx + 15, sy + 16, 4.4, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = '#d64545'; ctx.beginPath(); ctx.arc(sx - 4, sy, 8, 0, TAU); ctx.arc(sx + 4, sy, 8, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(sx, sy - 7); ctx.quadraticCurveTo(sx + 2, sy - 13, sx + 6, sy - 14); ctx.stroke();
      ctx.fillStyle = '#5b8e5a'; ctx.beginPath(); ctx.ellipse(sx + 8, sy - 12, 6, 3.4, 0.6, 0, TAU); ctx.fill();
    }
  } });
  for (const c of G.chests || []) if (inView(c.x, c.y, 140)) list.push({ y: c.y + 14, f: () => drawChest(ctx, c, c.x - vx, c.y - vy, G.t) });
  if (G.dog && inView(G.dog.x, G.dog.y, 140)) list.push({ y: G.dog.y + 8, f: () => drawDog(ctx, G.dog, G.dog.x - vx, G.dog.y - vy, G.t) });
  // Actors.
  for (const b of G.boats) if (inView(b.x, b.y, 220)) list.push({ y: b.y + 10, f: () => drawBoat(ctx, b, b.x - vx, b.y - vy, G.t) });
  for (const h of G.horses) if (inView(h.x, h.y, 200)) list.push({ y: h.y + 14, f: () => drawHorse(ctx, h, h.x - vx, h.y - vy, G.player.mountRef === h) });
  for (const w of G.wolves) if (!w.dead && inView(w.x, w.y, 160)) list.push({ y: w.y + 10, f: () => drawWolf(ctx, w, w.x - vx, w.y - vy, dark) });
  for (const n of G.npcs) if (inView(n.x, n.y, 200)) list.push({ y: n.y + 4, f: () => {
    drawPerson(ctx, n.x - vx, n.y - vy, n.face, n.walk, n.cloak, n.hat);
    const sx = n.x - vx, sy = n.y - vy;
    const marker = questMarker(G, n);
    ctx.font = '600 13.5px Georgia, serif'; ctx.textAlign = 'center';
    const tw = ctx.measureText(n.name).width + 16;
    ctx.fillStyle = 'rgba(43,32,24,0.62)'; rr(ctx, sx - tw / 2, sy - 88, tw, 21, 10); ctx.fill();
    ctx.fillStyle = '#f8ecd2'; ctx.fillText(n.name, sx, sy - 73);
    if (marker) {
      const bobY = Math.sin(G.t * 3.6 + n.x) * 3.5;
      ctx.fillStyle = marker === '!' ? '#ffd166' : '#a8e6a1';
      ctx.strokeStyle = '#7a5c2e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy - 108 + bobY, 12.5, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5d4030'; ctx.font = 'bold 17px Georgia, serif';
      ctx.fillText(marker, sx, sy - 102 + bobY);
    }
    if (n.bubble) {
      ctx.font = '14px Georgia, serif';
      const bw = ctx.measureText(n.bubble).width + 22;
      ctx.fillStyle = 'rgba(255,251,240,0.96)'; rr(ctx, sx - bw / 2, sy - 132, bw, 27, 13); ctx.fill();
      ctx.beginPath(); ctx.moveTo(sx - 6, sy - 106); ctx.lineTo(sx, sy - 94); ctx.lineTo(sx + 7, sy - 106); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4a3b2e'; ctx.fillText(n.bubble, sx, sy - 114);
    }
  } });
  const p = G.player;
  list.push({ y: p.y + (p.mounted ? 26 : 6), f: () => {
    const sx = p.x - vx, sy = p.y - vy;
    const lift = p.mounted === 'horse' ? 17 : p.mounted === 'boat' ? 10 : 0;
    if (p.invuln > 0 && Math.sin(G.t * 26) > 0.3) ctx.globalAlpha = 0.45;
    drawPerson(ctx, sx, sy - lift, p.face, p.mounted ? p.walk * 0.35 : p.walk, '#2e7d74', 'feather',
      { sword: p.mounted !== 'boat', swingT: p.swingT, hurt: p.hurtT > 0 });
    ctx.globalAlpha = 1;
  } });
  list.sort((a, b) => a.y - b.y);
  if (G.fishing) {
    const f = G.fishing, px2 = p.x - vx, py2 = p.y - vy - 34, fx = f.x - vx, fy = f.y - vy;
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    const tipX = px2 + Math.cos(p.face) * 46, tipY = py2 + Math.sin(p.face) * 20 - 26;
    ctx.beginPath(); ctx.moveTo(px2, py2 + 8); ctx.quadraticCurveTo(px2 + Math.cos(p.face) * 30, py2 - 22, tipX, tipY); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.quadraticCurveTo((tipX + fx) / 2, Math.max(tipY, fy) + 16, fx, fy); ctx.stroke();
    const dip = f.biteT > 0 ? 5 : Math.sin(G.t * 2.6) * 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(fx, fy + 3, 13 + Math.sin(G.t * 3) * 3, 4.5, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#e4572e'; ctx.beginPath(); ctx.arc(fx, fy - 3 + dip, 5.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff6e0'; ctx.beginPath(); ctx.arc(fx, fy - 6 + dip, 3.4, 0, TAU); ctx.fill();
    if (f.biteT > 0) {
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#7a5c2e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(fx, fy - 34, 13, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5d4030'; ctx.font = 'bold 18px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('!', fx, fy - 28);
    }
  }
  for (const item of list) item.f();
  // Particles.
  for (const pt of G.particles) {
    const a = clamp(pt.life / pt.max, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x - vx, pt.y - vy, pt.size * (pt.kind === 'wake' ? 1.6 - a * 0.6 : 1), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Ambient drifting motes / embers / petals by biome.
  ctx.fillStyle = 'rgba(255,244,200,0.55)';
  for (let i = 0; i < 26; i++) {
    const mx = ((hash2(i, 31) * VW + G.t * (14 + i % 5 * 4)) % (VW + 40)) - 20;
    const my = (hash2(i, 77) * VH + Math.sin(G.t * 0.9 + i * 2.1) * 22 + VH) % VH;
    ctx.beginPath(); ctx.arc(mx, my, 1.8, 0, TAU); ctx.fill();
  }
  // Sunset warmth, then night.
  const sg = sunsetGlow(G.tod);
  if (sg > 0.03) { ctx.fillStyle = `rgba(255,140,60,${sg * 0.16})`; ctx.fillRect(0, 0, VW, VH); }
  if (dark > 0.02) {
    ctx.fillStyle = `rgba(16,24,58,${dark * 0.82})`;
    ctx.fillRect(0, 0, VW, VH);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    // Player lantern.
    glow(ctx, p.x - vx, p.y - vy - 26, 240, 'rgba(255,190,100,A)', 0.34 * dark + 0.06);
    for (const [lx, ly] of LAMPS) if (inView(lx, ly, 260)) {
      glow(ctx, lx - vx, ly - vy - 44, 150, 'rgba(255,180,90,A)', 0.4 * dark);
    }
    for (const hs of houses) if (inView(hs.x, hs.y, 220)) glow(ctx, hs.x - vx, hs.y - vy, 92, 'rgba(255,190,100,A)', 0.22 * dark);
    for (const b of G.braziers) if (b.lit && inView(b.x, b.y, 300)) glow(ctx, b.x - vx, b.y - vy - 30, 190, 'rgba(255,160,70,A)', 0.5 * dark + 0.12);
    if (G.finalLit && inView(FINAL_BEACON.x, FINAL_BEACON.y, 700)) {
      glow(ctx, FINAL_BEACON.x - vx, FINAL_BEACON.y - vy - 70, 460, 'rgba(255,170,80,A)', 0.55 * dark + 0.15);
      const g = ctx.createLinearGradient(0, FINAL_BEACON.y - vy - 560, 0, FINAL_BEACON.y - vy - 60);
      g.addColorStop(0, 'rgba(255,200,110,0)'); g.addColorStop(1, `rgba(255,200,110,${0.3 * dark + 0.08})`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(FINAL_BEACON.x - vx - 16, FINAL_BEACON.y - vy - 70);
      ctx.lineTo(FINAL_BEACON.x - vx - 70, FINAL_BEACON.y - vy - 560);
      ctx.lineTo(FINAL_BEACON.x - vx + 70, FINAL_BEACON.y - vy - 560);
      ctx.lineTo(FINAL_BEACON.x - vx + 16, FINAL_BEACON.y - vy - 70); ctx.closePath(); ctx.fill();
    }
    if (inView(4250, 520, 800)) glow(ctx, 4250 - vx, 330 - vy, 420, 'rgba(255,110,40,A)', 0.4 * dark + 0.08);
    // Fireflies over grass, forest and lake shore.
    if (dark > 0.3) for (let i = 0; i < 30; i++) {
      const fx = vx + hash2(i, 913) * VW + Math.sin(G.t * 0.7 + i * 2.7) * 46;
      const fy = vy + hash2(i, 517) * VH + Math.cos(G.t * 0.55 + i * 1.9) * 34;
      if (isWater(fx, fy)) continue;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(G.t * 1.8 + i * 3.3));
      glow(ctx, fx - vx, fy - vy, 11, 'rgba(220,255,150,A)', 0.34 * tw * dark);
      ctx.fillStyle = `rgba(240,255,190,${tw})`;
      ctx.beginPath(); ctx.arc(fx - vx, fy - vy, 2.1, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // Lamp posts drawn over the dark so flames read.
    for (const [lx, ly] of LAMPS) if (inView(lx, ly, 200)) {
      const sx = lx - vx, sy = ly - vy;
      ctx.strokeStyle = '#3a3230'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 46); ctx.stroke();
      ctx.fillStyle = '#2e2a28'; rr(ctx, sx - 9, sy - 62, 18, 20, 4); ctx.fill();
      flame(ctx, sx, sy - 44, 0.62, G.t, lx * 0.01);
    }
  }
  if (G.weather === 'rain') drawRain(ctx, G);
  // Soft vignette.
  const vg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.42, VW / 2, VH / 2, VH * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,16,30,0.30)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
}

function drawWallRun(ctx, vx, vy, ax, ay, bx, by) {
  const horiz = ay === by;
  const x0 = Math.min(ax, bx) - vx, y0 = Math.min(ay, by) - vy;
  const len = Math.hypot(bx - ax, by - ay);
  ctx.fillStyle = '#a89a86';
  if (horiz) ctx.fillRect(x0, y0 - 15, len, 34); else ctx.fillRect(x0 - 15, y0, 34, len);
  ctx.fillStyle = '#c2b49c';
  if (horiz) ctx.fillRect(x0, y0 - 15, len, 10); else ctx.fillRect(x0 - 15, y0, 10, len);
  ctx.fillStyle = '#97876f';
  const n = Math.floor(len / 42);
  for (let i = 0; i < n; i++) {
    if (horiz) ctx.fillRect(x0 + i * 42 + 4, y0 - 27, 24, 14);
    else ctx.fillRect(x0 - 27, y0 + i * 42 + 4, 14, 24);
  }
  ctx.strokeStyle = 'rgba(110,95,75,0.5)'; ctx.lineWidth = 2;
  if (horiz) { ctx.beginPath(); ctx.moveTo(x0, y0 + 4); ctx.lineTo(x0 + len, y0 + 4); ctx.stroke(); }
  else { ctx.beginPath(); ctx.moveTo(x0 + 4, y0); ctx.lineTo(x0 + 4, y0 + len); ctx.stroke(); }
}
function drawGate(ctx, sx, sy) {
  for (const ox of [-88, 88]) {
    shadow(ctx, sx + ox + 8, sy + 34, 36, 11, 0.24);
    ctx.fillStyle = '#b3a38c'; rr(ctx, sx + ox - 27, sy - 66, 54, 102, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(110,95,75,0.6)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#97876f';
    for (let i = 0; i < 3; i++) ctx.fillRect(sx + ox - 27 + i * 19, sy - 80, 13, 16);
    ctx.fillStyle = '#ffca6a'; rr(ctx, sx + ox - 7, sy - 44, 14, 18, 6); ctx.fill();
    ctx.fillStyle = '#c94f4f';
    ctx.beginPath(); ctx.moveTo(sx + ox, sy - 80); ctx.lineTo(sx + ox + 30, sy - 73); ctx.lineTo(sx + ox, sy - 66); ctx.closePath(); ctx.fill();
  }
}

function drawRain(ctx, G) {
  ctx.fillStyle = 'rgba(70,90,130,0.13)'; ctx.fillRect(0, 0, VW, VH);
  ctx.strokeStyle = 'rgba(200,225,255,0.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 150; i++) {
    const rx = ((hash2(i, 41) * (VW + 200) + G.t * 190) % (VW + 200)) - 100;
    const ry = ((hash2(i, 97) * (VH + 120) + G.t * 760) % (VH + 120)) - 60;
    ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 24);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(210,235,255,0.4)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 26; i++) {
    const ph = (G.t * 1.7 + hash2(i, 61)) % 1;
    ctx.beginPath();
    ctx.ellipse(hash2(i, 23) * VW, hash2(i, 53) * VH, 4 + ph * 13, (4 + ph * 13) * 0.4, 0, 0, TAU);
    ctx.globalAlpha = 0.5 * (1 - ph); ctx.stroke(); ctx.globalAlpha = 1;
  }
}

// ---------- Title screen: a painted postcard of the whole vale ----------
export function drawTitle(ctx, G) {
  const t = G.t;
  const sky = ctx.createLinearGradient(0, 0, 0, VH);
  sky.addColorStop(0, '#2b3a6e'); sky.addColorStop(0.34, '#7a5a8e');
  sky.addColorStop(0.58, '#e88a5a'); sky.addColorStop(0.76, '#f7c873'); sky.addColorStop(1, '#f9e0a0');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
  // Stars fading into dawn.
  for (let i = 0; i < 90; i++) {
    const sx = hash2(i, 11) * VW, sy = hash2(i, 29) * 300;
    ctx.fillStyle = `rgba(255,250,230,${(1 - sy / 320) * (0.4 + 0.6 * Math.abs(Math.sin(t * 1.6 + i)))})`;
    ctx.beginPath(); ctx.arc(sx, sy, 1.6, 0, TAU); ctx.fill();
  }
  // Sun + halo.
  glow(ctx, 872, 418, 340, 'rgba(255,200,110,A)', 0.75);
  ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(872, 418, 58, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffe29a'; ctx.beginPath(); ctx.arc(872, 418, 47, 0, TAU); ctx.fill();
  // Clouds.
  for (let i = 0; i < 9; i++) {
    const cx = ((hash2(i, 71) * (VW + 360) + t * (6 + i * 1.6)) % (VW + 360)) - 180;
    const cy = 70 + hash2(i, 83) * 250, s = 0.7 + hash2(i, 97) * 0.9;
    ctx.fillStyle = i % 2 ? 'rgba(255,205,180,0.75)' : 'rgba(255,235,215,0.8)';
    for (const [ox, oy, r] of [[0, 0, 42], [-38, 8, 30], [38, 8, 32], [0, 14, 36]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox * s, cy + oy * s, r * s, r * 0.42 * s, 0, 0, TAU); ctx.fill();
    }
  }
  // Far snow range + volcano with smoke.
  const range = (base, amp, col, seed) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, VH);
    for (let x = 0; x <= VW; x += 32) {
      const y = base - Math.abs(Math.sin(x * 0.004 + seed)) * amp - hash2(x / 32 | 0, seed) * amp * 0.35;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(VW, VH); ctx.closePath(); ctx.fill();
  };
  range(520, 190, '#5a5f92', 3);
  ctx.fillStyle = 'rgba(247,250,252,0.9)';
  for (const px of [150, 420, 700, 1030]) {
    ctx.beginPath(); ctx.moveTo(px - 34, 408); ctx.lineTo(px, 352); ctx.lineTo(px + 34, 408);
    ctx.lineTo(px + 12, 392); ctx.lineTo(px, 404); ctx.lineTo(px - 14, 390); ctx.closePath(); ctx.fill();
  }
  // Volcano right, smoking.
  ctx.fillStyle = '#6e4a52';
  ctx.beginPath(); ctx.moveTo(1010, 560); ctx.lineTo(1148, 348); ctx.lineTo(1196, 348); ctx.lineTo(1280, 500); ctx.lineTo(1280, 560); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff8a3c'; ctx.beginPath(); ctx.ellipse(1172, 350, 26, 8, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,140,60,0.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(1166, 356); ctx.quadraticCurveTo(1152, 430, 1136, 520); ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const ph = (t * 0.14 + i / 7) % 1;
    ctx.fillStyle = `rgba(240,230,235,${0.4 * (1 - ph)})`;
    ctx.beginPath(); ctx.arc(1172 + ph * 90 + Math.sin(t + i) * 8, 338 - ph * 130, 14 + ph * 34, 0, TAU); ctx.fill();
  }
  range(600, 130, '#4a6b6e', 8);
  // Lake reflection band.
  const lake = ctx.createLinearGradient(0, 560, 0, 680);
  lake.addColorStop(0, '#e8a868'); lake.addColorStop(0.4, '#7a8ab0'); lake.addColorStop(1, '#3e6b8e');
  ctx.fillStyle = lake; ctx.fillRect(0, 562, VW, 128);
  for (let i = 0; i < 70; i++) {
    const sx = hash2(i, 131) * VW, sy = 570 + hash2(i, 137) * 112;
    const nearSun = Math.max(0, 1 - Math.abs(sx - 880) / 340);
    ctx.fillStyle = `rgba(255,${210 + (nearSun * 30) | 0},150,${0.25 + nearSun * 0.55 * Math.abs(Math.sin(t * 2.6 + i * 2.2))})`;
    ctx.fillRect(sx, sy, 12 + nearSun * 30, 2.6);
  }
  // Lighthouse on the left shore with sweeping beam.
  ctx.fillStyle = '#33404f';
  ctx.beginPath(); ctx.moveTo(0, 690); ctx.lineTo(190, 600); ctx.lineTo(300, 690); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#c94f4f' : '#f8f4ec';
    const yb = 612 - i * 34, wb = 27 - i * 2.8, wt = 27 - (i + 1) * 2.8;
    ctx.beginPath(); ctx.moveTo(150 - wb, yb); ctx.lineTo(150 - wt, yb - 34); ctx.lineTo(150 + wt, yb - 34); ctx.lineTo(150 + wb, yb); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#2e3a46'; ctx.fillRect(132, 408, 36, 28);
  ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(150, 422, 10, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(126, 410); ctx.lineTo(150, 382); ctx.lineTo(174, 410); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const ba = Math.sin(t * 0.5) * 0.32 - 0.12;
  const bg = ctx.createLinearGradient(150, 422, 150 + Math.cos(ba) * 620, 422 + Math.sin(ba) * 620);
  bg.addColorStop(0, 'rgba(255,233,168,0.5)'); bg.addColorStop(1, 'rgba(255,233,168,0)');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.moveTo(150, 422);
  ctx.lineTo(150 + Math.cos(ba - 0.07) * 640, 422 + Math.sin(ba - 0.07) * 640);
  ctx.lineTo(150 + Math.cos(ba + 0.07) * 640, 422 + Math.sin(ba + 0.07) * 640);
  ctx.closePath(); ctx.fill(); ctx.restore();
  // Town silhouette with lit windows + bell tower, centre-left.
  const townBase = 688;
  const silhouettes = [[330, 74, 62], [404, 58, 48], [470, 86, 70], [566, 60, 52], [636, 78, 58], [722, 56, 46]];
  for (const [hx, hw, hh] of silhouettes) {
    ctx.fillStyle = '#3d3654'; ctx.fillRect(hx, townBase - hh, hw, hh);
    ctx.fillStyle = '#332c47';
    ctx.beginPath(); ctx.moveTo(hx - 7, townBase - hh); ctx.lineTo(hx + hw / 2, townBase - hh - 30); ctx.lineTo(hx + hw + 7, townBase - hh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffca6a';
    for (let wi = 0; wi < 3; wi++) if (hash2(hx, wi) > 0.3) ctx.fillRect(hx + 10 + wi * (hw / 3), townBase - hh + 16 + (wi % 2) * 20, 9, 12);
  }
  ctx.fillStyle = '#453d5e'; ctx.fillRect(512, townBase - 168, 46, 168);
  ctx.fillStyle = '#332c47';
  ctx.beginPath(); ctx.moveTo(500, townBase - 166); ctx.lineTo(535, townBase - 214); ctx.lineTo(570, townBase - 166); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; rr(ctx, 522, townBase - 152, 26, 34, 12); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.moveTo(535, townBase - 214); ctx.lineTo(563, townBase - 206); ctx.lineTo(535, townBase - 198); ctx.closePath(); ctx.fill();
  // Pine forest fringe + foreground hill.
  ctx.fillStyle = '#2c4a3e';
  for (let x = -10; x < VW + 20; x += 34) {
    const hh = 62 + hash2(x, 7) * 66;
    ctx.beginPath(); ctx.moveTo(x, 716); ctx.lineTo(x + 17, 716 - hh); ctx.lineTo(x + 34, 716); ctx.closePath(); ctx.fill();
  }
  const hill = ctx.createLinearGradient(0, 660, 0, VH);
  hill.addColorStop(0, '#7aa457'); hill.addColorStop(1, '#4a7a44');
  ctx.fillStyle = hill;
  ctx.beginPath(); ctx.moveTo(0, VH); ctx.quadraticCurveTo(340, 648, 720, 700);
  ctx.quadraticCurveTo(1040, 742, VW, 706); ctx.lineTo(VW, VH); ctx.closePath(); ctx.fill();
  // Winding road up the hill.
  ctx.strokeStyle = '#e3c896'; ctx.lineWidth = 26; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(620, VH + 10); ctx.quadraticCurveTo(560, 742, 640, 706); ctx.quadraticCurveTo(700, 680, 760, 690); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,244,214,0.7)'; ctx.lineWidth = 3; ctx.setLineDash([12, 16]);
  ctx.beginPath(); ctx.moveTo(620, VH + 10); ctx.quadraticCurveTo(560, 742, 640, 706); ctx.quadraticCurveTo(700, 680, 760, 690); ctx.stroke();
  ctx.setLineDash([]);
  // The cartographer and Biscuit, surveying the vale.
  drawHorse(ctx, { x: 0, y: 0, face: -0.12, walk: 0, coat: '#7a5238', mane: '#3d2a1a' }, 1062, 718, false);
  drawPerson(ctx, 966, 736, -0.5, 0, '#2e7d74', 'feather', { sword: true, swingT: 0, scale: 1.25 });
  drawDog(ctx, { x: 0, y: 0, face: -0.35, walk: 1.2, bubble: '', bubbleT: 0 }, 896, 748, t);
  // Birds.
  ctx.strokeStyle = 'rgba(50,45,70,0.8)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const bx = ((hash2(i, 149) * (VW + 200) + t * 26) % (VW + 200)) - 100;
    const by = 150 + hash2(i, 151) * 170 + Math.sin(t * 2 + i * 2) * 7;
    const flap = Math.sin(t * 7 + i * 2.4) * 6;
    ctx.beginPath(); ctx.moveTo(bx - 11, by - flap); ctx.quadraticCurveTo(bx, by + 3, bx, by);
    ctx.quadraticCurveTo(bx, by + 3, bx + 11, by - flap); ctx.stroke();
  }
  // Title block.
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(30,24,48,0.54)';
  rr(ctx, VW / 2 - 430, 58, 860, 218, 26); ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,160,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffe9b8'; ctx.font = '600 21px Georgia, serif';
  ctx.fillText('✦  A N   O P E N - W O R L D   C A R T O G R A P H Y   A D V E N T U R E  ✦', VW / 2, 102);
  const tg = ctx.createLinearGradient(0, 116, 0, 196);
  tg.addColorStop(0, '#fff6da'); tg.addColorStop(0.55, '#ffd98a'); tg.addColorStop(1, '#f0a95c');
  ctx.fillStyle = tg; ctx.font = 'bold 92px Georgia, serif';
  ctx.shadowColor = 'rgba(60,30,10,0.55)'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 4;
  ctx.fillText('EMBERVALE', VW / 2, 192);
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#f8ecd2'; ctx.font = 'italic 29px Georgia, serif';
  ctx.fillText('— The Cartographer\'s Road —', VW / 2, 236);
  ctx.font = '17.5px Georgia, serif'; ctx.fillStyle = 'rgba(248,236,210,0.92)';
  ctx.fillText('Chart six landmarks · ride, sail and quest across one living vale · light the final beacon', VW / 2, 264);
}
