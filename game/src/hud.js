// HUD and overlays: vitals, compass, fog-of-war minimap and parchment world
// map, quest log, dialogue, shop, title prompt, pause/help and the win screen.
import { W, H, clamp, biomeAt, LANDMARKS, FINAL_BEACON, TOWN, ROADS } from './world.js';
import { VW, VH, drawTitle } from './render.js';
import { objective, QUESTS, SHOP } from './quests.js';

const TAU = Math.PI * 2;
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, a = 0.78) {
  ctx.fillStyle = `rgba(38,30,26,${a})`; rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,150,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
}
function bar(ctx, x, y, w, frac, color, label, icon) {
  ctx.fillStyle = 'rgba(20,16,14,0.72)'; rr(ctx, x, y, w, 17, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,230,190,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  const fw = Math.max(0, (w - 4) * clamp(frac, 0, 1));
  if (fw > 2) { ctx.fillStyle = color; rr(ctx, x + 2, y + 2, fw, 13, 6); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; rr(ctx, x + 2, y + 2, Math.max(0, fw), 5.5, 3); ctx.fill();
  ctx.font = 'bold 12.5px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff6e0'; ctx.fillText(`${icon} ${label}`, x + 9, y + 9);
  ctx.textBaseline = 'alphabetic';
}

// Pre-rendered parchment terrain for both maps (sampled once from biomes).
let mapCanvas = null;
const MAP_COL = { ocean: '#3d7ea6', lake: '#5aa9c9', river: '#5aa9c9', oasis: '#63c2d2', beach: '#ecd9a8', grass: '#a8c256', forest: '#5d8a46', desert: '#e8c98a', snow: '#eef2f5', volcano: '#6e554e', town: '#d8b98a' };
function buildMapCanvas() {
  mapCanvas = document.createElement('canvas');
  mapCanvas.width = 480; mapCanvas.height = 320;
  const c = mapCanvas.getContext('2d');
  for (let y = 0; y < 320; y += 2) for (let x = 0; x < 480; x += 2) {
    // Painterly wobble so biome borders ink like a hand-drawn chart,
    // not axis-aligned rectangles.
    const wx = x * 10 + 5 + 55 * Math.sin(y * 0.09 + x * 0.013) + 30 * Math.sin(y * 0.023);
    const wy = y * 10 + 5 + 45 * Math.cos(x * 0.07 + y * 0.017);
    const b = biomeAt(wx, wy);
    c.fillStyle = (b === 'town' && Math.hypot(x * 10 - TOWN.x, y * 10 - TOWN.y) > 360)
      ? MAP_COL.grass : (MAP_COL[b] || '#a8c256');
    c.fillRect(x, y, 2, 2);
  }
}
export const MAP_COLS = 96, MAP_ROWS = 64;
function drawMapInto(ctx, G, x, y, w, h, big) {
  if (!mapCanvas) buildMapCanvas();
  ctx.save();
  rr(ctx, x, y, w, h, big ? 16 : 10); ctx.clip();
  ctx.fillStyle = '#e8d9b0'; ctx.fillRect(x, y, w, h);
  const cw = w / MAP_COLS, ch = h / MAP_ROWS;
  // Smooth terrain everywhere, then fog only the unexplored cells with a
  // soft parchment wash so coastlines stay painterly, not blocky.
  ctx.drawImage(mapCanvas, x, y, w, h);
  for (let gy = 0; gy < MAP_ROWS; gy++) for (let gx = 0; gx < MAP_COLS; gx++) {
    if (G.explored[gy * MAP_COLS + gx]) continue;
    const near = (gx > 0 && G.explored[gy * MAP_COLS + gx - 1]) || (gx < MAP_COLS - 1 && G.explored[gy * MAP_COLS + gx + 1]) ||
      (gy > 0 && G.explored[(gy - 1) * MAP_COLS + gx]) || (gy < MAP_ROWS - 1 && G.explored[(gy + 1) * MAP_COLS + gx]);
    ctx.fillStyle = near ? 'rgba(232,217,176,0.62)' : 'rgba(232,217,176,0.94)';
    ctx.fillRect(x + gx * cw - 0.5, y + gy * ch - 0.5, cw + 1, ch + 1);
  }
  const px = wx => x + (wx / W) * w, py = wy => y + (wy / H) * h;
  // Roads inked onto the chart.
  ctx.strokeStyle = 'rgba(146,110,66,0.85)'; ctx.lineWidth = big ? 3.4 : 1.8;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([rx, ry], i) => i ? ctx.lineTo(px(rx), py(ry)) : ctx.moveTo(px(rx), py(ry)));
    ctx.stroke();
  }
  if (big) {
    // Region names in a cartographer's hand.
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(93,64,48,0.78)';
    const regions = [
      ['THE PINEWOOD', 1450, 760, 19], ['MIRROR LAKE', 3350, 1230, 20],
      ['THE SINGING SANDS', 4050, 2820, 18], ['FROSTPEAKS', 2650, 300, 17],
      ['EMBER PEAK', 4250, 980, 17], ['WESTERN SEA', 360, 1450, 15],
      ['GOLDEN VALE', 2350, 2350, 17],
    ];
    for (const [name, rx, ry, fs] of regions) {
      ctx.font = `600 ${fs}px Georgia, serif`;
      ctx.fillText(name.split('').join(' '), px(rx), py(ry));
    }
    // Hand-inked chart icons: pines, peaks, dunes, waves, rooftops.
    // Deterministic scatter, only where the fog has lifted.
    const ink = 'rgba(93,64,48,0.55)';
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
    let seed = 1234567;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < 340; i++) {
      const wx = 120 + rnd() * 4560, wy = 120 + rnd() * 2960;
      const gx = clamp((wx / 50) | 0, 0, MAP_COLS - 1), gy = clamp((wy / 50) | 0, 0, MAP_ROWS - 1);
      if (!G.explored[gy * MAP_COLS + gx]) continue;
      const b = biomeAt(wx, wy), X = px(wx), Y = py(wy), s = 0.75 + rnd() * 0.6;
      ctx.beginPath();
      if (b === 'forest') { // pine
        ctx.moveTo(X, Y - 9 * s); ctx.lineTo(X - 5 * s, Y + 3 * s); ctx.lineTo(X + 5 * s, Y + 3 * s); ctx.closePath();
        ctx.moveTo(X, Y + 3 * s); ctx.lineTo(X, Y + 7 * s); ctx.stroke();
      } else if (b === 'snow') { // peak
        ctx.moveTo(X - 9 * s, Y + 6 * s); ctx.lineTo(X, Y - 8 * s); ctx.lineTo(X + 9 * s, Y + 6 * s);
        ctx.moveTo(X - 3 * s, Y - 2 * s); ctx.lineTo(X, Y + 1 * s); ctx.lineTo(X + 3 * s, Y - 2 * s); ctx.stroke();
      } else if (b === 'desert') { // dune
        ctx.arc(X, Y + 4 * s, 9 * s, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      } else if (b === 'ocean' || b === 'lake') { // wave
        ctx.arc(X - 5 * s, Y, 5 * s, Math.PI * 1.05, Math.PI * 1.95);
        ctx.arc(X + 5 * s, Y, 5 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      } else if (b === 'volcano') { // cinder cone
        ctx.moveTo(X - 8 * s, Y + 6 * s); ctx.lineTo(X - 2 * s, Y - 6 * s); ctx.lineTo(X + 2 * s, Y - 6 * s); ctx.lineTo(X + 8 * s, Y + 6 * s); ctx.stroke();
      } else if (b === 'town' && Math.hypot(wx - TOWN.x, wy - TOWN.y) < 330) { // rooftop
        ctx.moveTo(X - 6 * s, Y); ctx.lineTo(X, Y - 6 * s); ctx.lineTo(X + 6 * s, Y); ctx.stroke();
      } else if (b === 'grass' && rnd() < 0.4) { // grass tuft
        ctx.moveTo(X, Y + 4 * s); ctx.lineTo(X - 3 * s, Y - 3 * s);
        ctx.moveTo(X, Y + 4 * s); ctx.lineTo(X + 1 * s, Y - 5 * s);
        ctx.moveTo(X, Y + 4 * s); ctx.lineTo(X + 4 * s, Y - 2 * s); ctx.stroke();
      }
    }
    // Parchment vignette.
    const vg = ctx.createRadialGradient(x + w / 2, y + h / 2, h * 0.42, x + w / 2, y + h / 2, w * 0.72);
    vg.addColorStop(0, 'rgba(120,84,40,0)'); vg.addColorStop(1, 'rgba(120,84,40,0.20)');
    ctx.fillStyle = vg; ctx.fillRect(x, y, w, h);
    // Compass rose.
    const cxr = x + w - 62, cyr = y + 62;
    ctx.strokeStyle = 'rgba(122,92,46,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cxr, cyr, 34, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(cxr, cyr, 26, 0, TAU); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU - Math.PI / 2, len = i % 2 ? 18 : 31;
      ctx.fillStyle = i % 2 ? 'rgba(146,110,66,0.75)' : '#8a5a36';
      ctx.beginPath();
      ctx.moveTo(cxr + Math.cos(a) * len, cyr + Math.sin(a) * len);
      ctx.lineTo(cxr + Math.cos(a + 0.32) * 7, cyr + Math.sin(a + 0.32) * 7);
      ctx.lineTo(cxr + Math.cos(a - 0.32) * 7, cyr + Math.sin(a - 0.32) * 7);
      ctx.closePath(); ctx.fill();
    }
    ctx.font = 'bold 17px Georgia, serif'; ctx.fillStyle = '#5d4030';
    ctx.fillText('N', cxr, cyr - 42);
    // Scale bar.
    const sbx = x + 34, sby = y + h - 30, sbw = (1000 / W) * w;
    ctx.fillStyle = '#5d4030'; ctx.fillRect(sbx, sby, sbw / 2, 6);
    ctx.fillStyle = 'rgba(255,246,224,0.9)'; ctx.fillRect(sbx + sbw / 2, sby, sbw / 2, 6);
    ctx.strokeStyle = 'rgba(93,64,48,0.9)'; ctx.lineWidth = 1.6; ctx.strokeRect(sbx, sby, sbw, 6);
    ctx.font = '600 13px Georgia, serif'; ctx.fillStyle = '#5d4030';
    ctx.fillText('0', sbx, sby - 6); ctx.fillText('1 km', sbx + sbw, sby - 6);
  }
  // Dashed route from the cartographer to the current objective.
  {
    const o = objective(G);
    ctx.strokeStyle = 'rgba(201,79,79,0.9)'; ctx.lineWidth = big ? 3.2 : 2;
    ctx.setLineDash([9, 8]); ctx.lineDashOffset = -G.t * 26;
    ctx.beginPath(); ctx.moveTo(px(G.player.x), py(G.player.y));
    const mx = (px(G.player.x) + px(o.x)) / 2, my = (py(G.player.y) + py(o.y)) / 2 - (big ? 46 : 18);
    ctx.quadraticCurveTo(mx, my, px(o.x), py(o.y)); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Town marker.
  ctx.fillStyle = '#8a5a36';
  ctx.fillRect(px(TOWN.x) - 4, py(TOWN.y) - 4, 8, 8);
  if (big) { ctx.font = '600 14px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#5d4030'; ctx.fillText('Emberfall', px(TOWN.x), py(TOWN.y) + 22); }
  // Landmarks: gold star once charted, faint ? before (only if explored nearby).
  for (const l of LANDMARKS) {
    const charted = G.charted.has(l.id);
    const gx = clamp((l.x / 50) | 0, 0, MAP_COLS - 1), gy = clamp((l.y / 50) | 0, 0, MAP_ROWS - 1);
    if (!charted && !G.explored[gy * MAP_COLS + gx]) continue;
    ctx.fillStyle = charted ? '#e8a13b' : 'rgba(93,64,48,0.75)';
    ctx.strokeStyle = '#7a5c2e'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(px(l.x), py(l.y), big ? 11 : 7, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff6e0'; ctx.font = `bold ${big ? 13 : 10}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(charted ? '★' : '?', px(l.x), py(l.y) + 0.5);
    if (big) {
      ctx.font = '600 14.5px Georgia, serif'; ctx.fillStyle = '#4a3524';
      ctx.fillText(charted ? l.name : 'Uncharted landmark', px(l.x), py(l.y) + (l.id === 'bell' ? -22 : 26));
    }
  }
  ctx.textBaseline = 'alphabetic';
  if (G.charted.size >= 6) {
    const pulse = 1 + Math.sin(G.t * 4) * 0.25;
    ctx.fillStyle = '#ff8a3c'; ctx.strokeStyle = '#fff0c8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px(FINAL_BEACON.x), py(FINAL_BEACON.y), (big ? 12 : 8) * pulse, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff6e0'; ctx.font = `bold ${big ? 14 : 10}px Georgia, serif`; ctx.textAlign = 'center';
    ctx.fillText('✦', px(FINAL_BEACON.x), py(FINAL_BEACON.y) + 5);
  }
  // Quest target.
  const obj = objective(G);
  ctx.strokeStyle = '#c94f4f'; ctx.lineWidth = 2.4;
  const tr = (big ? 13 : 9) + Math.sin(G.t * 4.5) * 2.5;
  ctx.beginPath(); ctx.arc(px(obj.x), py(obj.y), tr, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#c94f4f'; ctx.beginPath(); ctx.arc(px(obj.x), py(obj.y), 3, 0, TAU); ctx.fill();
  // Player arrow.
  ctx.save(); ctx.translate(px(G.player.x), py(G.player.y)); ctx.rotate(G.player.face);
  ctx.fillStyle = '#fff6e0'; ctx.strokeStyle = '#5d4030'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(big ? 13 : 9, 0); ctx.lineTo(-7, -6); ctx.lineTo(-3.5, 0); ctx.lineTo(-7, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = 'rgba(122,92,46,0.9)'; ctx.lineWidth = big ? 3 : 2.2;
  rr(ctx, x, y, w, h, big ? 16 : 10); ctx.stroke();
}

function drawCompass(ctx, G) {
  const cx = VW / 2, y = 16, w = 430;
  panel(ctx, cx - w / 2, y, w, 40, 0.66);
  const heading = ((G.player.face * 180 / Math.PI) + 450) % 360; // 0=N? face -90deg = north
  const dirs = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
  ctx.textAlign = 'center';
  for (let d = -90; d <= 90; d += 15) {
    const deg = ((heading + d) % 360 + 360) % 360;
    const x = cx + d * (w / 200);
    const named = dirs.find(([v]) => Math.abs(v - deg) < 7.5);
    if (named && Math.abs(((named[0] - heading + 540) % 360) - 180) < 92) {
      ctx.font = named[1].length === 1 ? 'bold 19px Georgia, serif' : '600 14px Georgia, serif';
      ctx.fillStyle = named[1] === 'N' ? '#ffd166' : '#f8ecd2';
      ctx.fillText(named[1], x, y + 27);
    } else {
      ctx.fillStyle = 'rgba(248,236,210,0.55)';
      ctx.fillRect(x - 1, y + 24, 2, d === 0 ? 10 : 6);
    }
  }
  // Objective tick on the compass.
  const obj = objective(G);
  let rel = Math.atan2(obj.y - G.player.y, obj.x - G.player.x) - G.player.face;
  while (rel > Math.PI) rel -= TAU; while (rel < -Math.PI) rel += TAU;
  const ox = cx + clamp(rel * 180 / Math.PI, -96, 96) * (w / 200);
  ctx.fillStyle = '#ff8a7a';
  ctx.beginPath(); ctx.moveTo(ox, y + 36); ctx.lineTo(ox - 6, y + 25); ctx.lineTo(ox + 6, y + 25); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.moveTo(cx, y + 8); ctx.lineTo(cx - 6, y + 1); ctx.lineTo(cx + 6, y + 1); ctx.closePath(); ctx.fill();
}

export function drawHUD(ctx, G) {
  const p = G.player;
  // Vitals (top-left).
  panel(ctx, 16, 14, 262, 118, 0.72);
  ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText('✦ The Cartographer', 30, 40);
  bar(ctx, 30, 50, 234, p.hp / p.maxHp, p.hp < 30 ? '#e4572e' : '#d64545', `${Math.ceil(p.hp)} / ${p.maxHp}`, '♥');
  bar(ctx, 30, 72, 234, p.stam / 100, '#7cbc5e', 'Stamina', '⚡');
  bar(ctx, 30, 94, 234, p.food / 100, '#e9a13b', p.food < 25 ? 'Hungry! Press F' : 'Food', '🍞');
  // Coins + clock + weather (below vitals).
  panel(ctx, 16, 140, 262, 42, 0.72);
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(40, 161, 11, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#c9962e'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#7a5c1e'; ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('¢', 40, 166);
  ctx.textAlign = 'left'; ctx.font = 'bold 19px Georgia, serif'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText(String(p.coins), 58, 168);
  const hour = (G.tod * 24) | 0, min = ((G.tod * 24 % 1) * 60) | 0;
  const isDay = G.tod > 0.25 && G.tod < 0.75;
  ctx.font = '600 16.5px Georgia, serif'; ctx.fillStyle = '#f8ecd2';
  ctx.fillText(`${isDay ? '☀' : '☾'} ${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`, 128, 168);
  ctx.fillText(G.weather === 'rain' ? '🌧 Rain' : '✿ Clear', 206, 168);
  // Landmarks charted pips.
  panel(ctx, 16, 190, 262, 40, 0.72);
  ctx.font = '600 15px Georgia, serif'; ctx.fillStyle = '#f8ecd2';
  ctx.fillText('Landmarks', 30, 215);
  LANDMARKS.forEach((l, i) => {
    const x = 128 + i * 25, y = 210;
    ctx.fillStyle = G.charted.has(l.id) ? '#ffd166' : 'rgba(248,236,210,0.25)';
    ctx.strokeStyle = 'rgba(255,217,150,0.7)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(x, y, 9.5, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = G.charted.has(l.id) ? '#7a5c1e' : 'rgba(248,236,210,0.6)';
    ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(G.charted.has(l.id) ? '★' : '?', x, y + 4);
    ctx.textAlign = 'left';
  });
  drawCompass(ctx, G);
  // Minimap (top-right).
  panel(ctx, VW - 258, 14, 242, 196, 0.72);
  ctx.font = 'bold 15px Georgia, serif'; ctx.fillStyle = '#ffe9b8'; ctx.textAlign = 'left';
  ctx.fillText('🗺 Embervale', VW - 242, 38);
  ctx.font = '13px Georgia, serif'; ctx.fillStyle = 'rgba(248,236,210,0.8)'; ctx.textAlign = 'right';
  ctx.fillText('M — big map', VW - 32, 38); ctx.textAlign = 'left';
  drawMapInto(ctx, G, VW - 246, 46, 218, 145, false);
  // Quest log (right, under minimap).
  const active = Object.entries(G.quests).filter(([, q]) => q.stage !== 'available' && q.stage !== 'done');
  const doneCount = Object.values(G.quests).filter(q => q.stage === 'done').length;
  const qh = 64 + Math.max(1, active.length) * 30 + 26;
  panel(ctx, VW - 258, 218, 242, qh, 0.72);
  ctx.font = 'bold 15.5px Georgia, serif'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText(`📜 Quests  (${doneCount}/5 done)`, VW - 242, 242);
  ctx.font = '14px Georgia, serif';
  if (!active.length) {
    ctx.fillStyle = 'rgba(248,236,210,0.85)';
    ctx.fillText('Talk to townsfolk with', VW - 242, 268);
    ctx.fillStyle = '#ffd166'; ctx.fillText('! markers to begin.', VW - 242, 288);
  }
  active.forEach(([id], i) => {
    ctx.fillStyle = '#ffd166'; ctx.fillText('◆', VW - 242, 268 + i * 30);
    ctx.fillStyle = '#f8ecd2'; ctx.font = '600 14.5px Georgia, serif';
    ctx.fillText(QUESTS[id].title, VW - 222, 268 + i * 30);
    ctx.font = '14px Georgia, serif';
  });
  const obj = objective(G);
  ctx.fillStyle = 'rgba(255,217,150,0.95)'; ctx.font = 'italic 13.5px Georgia, serif';
  wrapText(ctx, '➤ ' + obj.text, VW - 242, 218 + qh - 34, 214, 17, 2);
  // Edge arrow toward objective when off-screen.
  const sx = obj.x - (G.cam.x - VW / 2), sy = obj.y - (G.cam.y - VH / 2);
  if (sx < 60 || sx > VW - 60 || sy < 70 || sy > VH - 60) {
    const ang = Math.atan2(sy - VH / 2, sx - VW / 2);
    const ex = clamp(sx, 78, VW - 78), ey = clamp(sy, 94, VH - 118);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(201,79,79,0.92)'; ctx.strokeStyle = '#fff0c8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-10, -12); ctx.lineTo(-4, 0); ctx.lineTo(-10, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    const d = Math.round(Math.hypot(obj.x - p.x, obj.y - p.y) / 10);
    ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9b8';
    ctx.fillText(`${d}m`, ex, ey + 32); ctx.textAlign = 'left';
  }
  // Controls hint (bottom-left).
  panel(ctx, 16, VH - 52, 470, 38, 0.6);
  ctx.font = '14px Georgia, serif'; ctx.fillStyle = 'rgba(248,236,210,0.92)';
  ctx.fillText('WASD move · Shift sprint · E talk/mount · Space sword · F eat · M map · H help', 30, VH - 28);
  // Context prompt (bottom-centre).
  if (G.prompt && !G.dialogue && !G.shopOpen) {
    ctx.font = 'bold 18px Georgia, serif';
    const tw = ctx.measureText(G.prompt).width + 44;
    panel(ctx, VW / 2 - tw / 2, VH - 104, tw, 42, 0.85);
    ctx.fillStyle = '#ffe9b8'; ctx.textAlign = 'center';
    ctx.fillText(G.prompt, VW / 2, VH - 77); ctx.textAlign = 'left';
  }
  // Toasts.
  G.toasts.forEach((tst, i) => {
    const a = clamp(tst.life / 0.6, 0, 1);
    ctx.font = '600 17px Georgia, serif';
    const tw = ctx.measureText(tst.text).width + 40;
    ctx.globalAlpha = a;
    panel(ctx, VW / 2 - tw / 2, 70 + i * 46, tw, 38, 0.85);
    ctx.fillStyle = '#fff6e0'; ctx.textAlign = 'center';
    ctx.fillText(tst.text, VW / 2, 95 + i * 46); ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  });
  // Big banner (landmark charted etc).
  if (G.bannerT > 0) {
    const a = clamp(Math.min(G.bannerT / 0.5, (3.4 - G.bannerT) / 0.4 + 0.2), 0, 1);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.font = '600 19px Georgia, serif'; ctx.fillStyle = '#ffd98a';
    ctx.fillText('✦  L A N D M A R K   C H A R T E D  ✦', VW / 2, 196);
    ctx.font = 'bold 44px Georgia, serif'; ctx.fillStyle = '#fff6da';
    ctx.shadowColor = 'rgba(60,30,10,0.6)'; ctx.shadowOffsetY = 3;
    ctx.fillText(G.bannerTitle, VW / 2, 244);
    ctx.shadowOffsetY = 0;
    ctx.font = 'italic 18px Georgia, serif'; ctx.fillStyle = '#f8ecd2';
    ctx.fillText(G.bannerSub, VW / 2, 276);
    ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  }
  if (G.dialogue) drawDialogue(ctx, G);
  if (G.shopOpen) drawShop(ctx, G);
  if (G.bigMap) drawBigMap(ctx, G);
}
function wrapText(ctx, text, x, y, maxW, lh, maxLines) {
  const words = text.split(' '); let line = '', lines = 0;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line.trim(), x, y + lines * lh); lines++; line = '';
      if (lines >= maxLines) return;
    }
    line += word + ' ';
  }
  if (line && lines < maxLines) ctx.fillText(line.trim(), x, y + lines * lh);
}
function drawDialogue(ctx, G) {
  const d = G.dialogue;
  panel(ctx, 190, VH - 196, VW - 380, 128, 0.92);
  ctx.fillStyle = d.npc.cloak; ctx.beginPath(); ctx.arc(248, VH - 132, 30, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(248, VH - 140, 15, 0, TAU); ctx.fill();
  ctx.fillStyle = '#33302e';
  ctx.beginPath(); ctx.arc(243, VH - 141, 2, 0, TAU); ctx.arc(253, VH - 141, 2, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,50,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(248, VH - 133, 5, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  ctx.font = 'bold 19px Georgia, serif'; ctx.fillStyle = '#ffd98a'; ctx.textAlign = 'left';
  ctx.fillText(d.npc.name, 296, VH - 156);
  ctx.font = '18.5px Georgia, serif'; ctx.fillStyle = '#fff6e0';
  wrapText(ctx, d.lines[d.idx], 296, VH - 126, VW - 380 - 140, 25, 3);
  ctx.font = '14.5px Georgia, serif'; ctx.fillStyle = 'rgba(255,217,150,0.9)'; ctx.textAlign = 'right';
  ctx.fillText(d.idx < d.lines.length - 1 ? 'E / Click — continue ▸' : 'E / Click — close', VW - 222, VH - 86);
  ctx.textAlign = 'left';
}
function drawShop(ctx, G) {
  ctx.fillStyle = 'rgba(24,18,28,0.55)'; ctx.fillRect(0, 0, VW, VH);
  const x = VW / 2 - 330, y = 130, w = 660, h = 480;
  panel(ctx, x, y, w, h, 0.96);
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px Georgia, serif'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText('🛒 Odette\'s Market Stall', VW / 2, y + 54);
  ctx.font = 'italic 17px Georgia, serif'; ctx.fillStyle = '#f8ecd2';
  ctx.fillText(`"Coins up front, compliments free."   You have ${G.player.coins} coins.`, VW / 2, y + 84);
  G.shopRects = [];
  SHOP.forEach((item, i) => {
    const ry = y + 112 + i * 66;
    const owned = item.once && G.bought.has(item.id);
    const afford = G.player.coins >= item.price;
    ctx.fillStyle = owned ? 'rgba(120,140,110,0.35)' : afford ? 'rgba(255,240,210,0.10)' : 'rgba(255,120,100,0.10)';
    rr(ctx, x + 34, ry, w - 68, 56, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,150,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
    G.shopRects.push({ x: x + 34, y: ry, w: w - 68, h: 56, idx: i });
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px Georgia, serif'; ctx.fillStyle = owned ? '#b8d8a8' : '#fff6e0';
    ctx.fillText(`${i + 1}. ${item.name}${owned ? '  ✓ owned' : ''}`, x + 56, ry + 25);
    ctx.font = '15.5px Georgia, serif'; ctx.fillStyle = 'rgba(248,236,210,0.85)';
    ctx.fillText(item.desc, x + 56, ry + 47);
    ctx.textAlign = 'right'; ctx.font = 'bold 21px Georgia, serif';
    ctx.fillStyle = owned ? '#b8d8a8' : afford ? '#ffd166' : '#ff9a8a';
    ctx.fillText(owned ? '—' : `${item.price} ¢`, x + w - 56, ry + 36);
  });
  ctx.textAlign = 'center'; ctx.font = '15.5px Georgia, serif'; ctx.fillStyle = 'rgba(248,236,210,0.9)';
  ctx.fillText('Press 1–5 or click to buy · B / Esc to leave', VW / 2, y + h - 24);
  ctx.textAlign = 'left';
}
function drawBigMap(ctx, G) {
  ctx.fillStyle = 'rgba(24,18,28,0.62)'; ctx.fillRect(0, 0, VW, VH);
  const x = 170, y = 48, w = VW - 340, h = (VW - 340) * (H / W);
  panel(ctx, x - 22, y - 22, w + 44, h + 104, 0.96);
  ctx.font = 'bold 30px Georgia, serif'; ctx.fillStyle = '#ffe9b8'; ctx.textAlign = 'center';
  ctx.fillText('🗺  The Chart of Embervale', VW / 2, y + h + 44);
  ctx.font = 'italic 16.5px Georgia, serif'; ctx.fillStyle = '#f8ecd2';
  const exploredPct = Math.round(100 * G.explored.reduce((a, b) => a + b, 0) / G.explored.length);
  ctx.fillText(`Landmarks charted ${G.charted.size}/6 · Vale explored ${exploredPct}% · M / Esc to close`, VW / 2, y + h + 72);
  ctx.textAlign = 'left';
  drawMapInto(ctx, G, x, y, w, h, true);
}

export function drawTitleOverlay(ctx, G) {
  drawTitle(ctx, G);
  const pulse = 0.75 + 0.25 * Math.sin(G.t * 3.2);
  ctx.textAlign = 'center';
  ctx.font = 'bold 27px Georgia, serif';
  const label = '▶   Click or press Enter to begin the road';
  const tw = ctx.measureText(label).width + 64;
  ctx.fillStyle = `rgba(94,52,32,${0.88 * pulse + 0.12})`;
  rr(ctx, VW / 2 - tw / 2, VH - 118, tw, 54, 27); ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#fff6da'; ctx.fillText(label, VW / 2, VH - 82);
  ctx.font = '16.5px Georgia, serif'; ctx.fillStyle = 'rgba(255,246,224,0.95)';
  ctx.shadowColor = 'rgba(40,26,14,0.8)'; ctx.shadowOffsetY = 2;
  ctx.fillText('WASD / arrows walk · Shift sprint · E talk, mount & light · Space sword · M map · H help', VW / 2, VH - 34);
  ctx.shadowOffsetY = 0; ctx.textAlign = 'left';
}

export function drawPauseHelp(ctx, G) {
  ctx.fillStyle = 'rgba(24,18,28,0.66)'; ctx.fillRect(0, 0, VW, VH);
  const x = VW / 2 - 380, y = 92, w = 760, h = 596;
  panel(ctx, x, y, w, h, 0.97);
  ctx.textAlign = 'center';
  ctx.font = 'bold 38px Georgia, serif'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText(G.mode === 'pause' ? '⏸  Paused — The Cartographer\'s Handbook' : '📖  The Cartographer\'s Handbook', VW / 2, y + 58);
  ctx.font = 'italic 17px Georgia, serif'; ctx.fillStyle = '#f8ecd2';
  ctx.fillText('Chart all six landmarks, then light the Beacon of the Finished Map east of Emberfall.', VW / 2, y + 90);
  const rows = [
    ['WASD / Arrow keys', 'Walk (the vale is 4.8 × 3.2 km of roads, forest, desert and snow)'],
    ['Shift (hold)', 'Sprint / gallop — drains stamina'],
    ['E', 'Talk · accept & hand in quests · mount horse / board boat · light braziers'],
    ['Space / Click', 'Swing your sword (wolves dislike this)'],
    ['F', 'Eat an apple from your pack (+food)'],
    ['R', 'Fish from any shoreline — reel when the bobber dips'],
    ['B', 'Open Odette\'s shop when near her market stall'],
    ['M', 'Parchment world map (fog lifts where you have walked)'],
    ['H / Esc / P', 'This handbook / pause'],
  ];
  ctx.textAlign = 'left';
  rows.forEach(([key, desc], i) => {
    const ry = y + 140 + i * 42;
    ctx.fillStyle = 'rgba(255,240,210,0.10)'; rr(ctx, x + 44, ry - 26, 196, 34, 9); ctx.fill();
    ctx.font = 'bold 16.5px Georgia, serif'; ctx.fillStyle = '#ffd98a';
    ctx.fillText(key, x + 58, ry - 3);
    ctx.font = '16.5px Georgia, serif'; ctx.fillStyle = '#fff6e0';
    ctx.fillText(desc, x + 262, ry - 3);
  });
  ctx.font = '16px Georgia, serif'; ctx.fillStyle = 'rgba(248,236,210,0.92)';
  wrapText(ctx, 'Five quests wait in and around Emberfall — follow the ! markers. Miso the dog trots at your heel and harries wolves; eight treasure chests glint off the roads; every shoreline is a fishing spot. Horses live at the town stable and the southern meadow; boats wait at the lake dock and the lighthouse shore.',
    x + 48, y + h - 108, w - 96, 23, 3);
  ctx.textAlign = 'center'; ctx.font = 'bold 18px Georgia, serif'; ctx.fillStyle = '#ffd98a';
  ctx.fillText('Press Esc / H / click to return to the road', VW / 2, y + h - 26);
  ctx.textAlign = 'left';
}

export function drawWin(ctx, G) {
  ctx.fillStyle = 'rgba(24,18,36,0.58)'; ctx.fillRect(0, 0, VW, VH);
  const x = VW / 2 - 400, y = 118, w = 800, h = 520;
  panel(ctx, x, y, w, h, 0.97);
  ctx.textAlign = 'center';
  ctx.font = '600 20px Georgia, serif'; ctx.fillStyle = '#ffd98a';
  ctx.fillText('✦  T H E   M A P   I S   W H O L E  ✦', VW / 2, y + 62);
  ctx.font = 'bold 56px Georgia, serif'; ctx.fillStyle = '#fff6da';
  ctx.fillText('Embervale, Charted!', VW / 2, y + 126);
  ctx.font = 'italic 19px Georgia, serif'; ctx.fillStyle = '#f8ecd2';
  wrapText(ctx, 'The final beacon burns above the vale. From the Lighthouse of First Light to the smoking heart of Ember Peak, every road now has a name — and the name is yours to sign at the corner of the chart.',
    x + 70, y + 172, w - 140, 27, 3);
  const mins = Math.floor(G.stats.time / 60), secs = Math.floor(G.stats.time % 60);
  const exploredPct = Math.round(100 * G.explored.reduce((a, b) => a + b, 0) / G.explored.length);
  const stats = [
    ['★ Landmarks charted', `${G.charted.size} / 6`],
    ['📜 Quests completed', `${G.stats.questsDone} / 5`],
    ['🐺 Wolves defeated', String(G.stats.kills)],
    ['🗺 Vale explored', `${exploredPct}%`],
    ['¢ Coins in purse', String(G.player.coins)],
    ['⏱ Time on the road', `${mins}:${String(secs).padStart(2, '0')}`],
    ['🧰 Treasure chests', `${G.stats.chests || 0} / 8`],
    ['🎣 Fish caught', String(G.stats.fish || 0)],
  ];
  stats.forEach(([label, val], i) => {
    const col = i % 2, row = (i / 2) | 0;
    const sx = x + 90 + col * 340, sy = y + 258 + row * 45;
    ctx.fillStyle = 'rgba(255,240,210,0.10)'; rr(ctx, sx - 22, sy - 30, 316, 44, 11); ctx.fill();
    ctx.textAlign = 'left'; ctx.font = '17px Georgia, serif'; ctx.fillStyle = '#f8ecd2';
    ctx.fillText(label, sx, sy);
    ctx.textAlign = 'right'; ctx.font = 'bold 20px Georgia, serif'; ctx.fillStyle = '#ffd166';
    ctx.fillText(val, sx + 272, sy);
  });
  ctx.textAlign = 'center';
  const pulse = 0.8 + 0.2 * Math.sin(G.t * 3.2);
  ctx.fillStyle = `rgba(94,52,32,${pulse})`;
  rr(ctx, VW / 2 - 210, y + h - 86, 420, 54, 27); ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.font = 'bold 23px Georgia, serif'; ctx.fillStyle = '#fff6da';
  ctx.fillText('▶  Walk the road again (R)', VW / 2, y + h - 51);
  ctx.textAlign = 'left';
}
export function drawDeath(ctx, G) {
  const a = clamp(G.player.deadT / 1.2, 0, 0.82);
  ctx.fillStyle = `rgba(30,10,16,${a})`; ctx.fillRect(0, 0, VW, VH);
  if (G.player.deadT > 0.5) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 52px Georgia, serif'; ctx.fillStyle = '#fff6da';
    ctx.fillText('The road goes dark…', VW / 2, VH / 2 - 12);
    ctx.font = 'italic 20px Georgia, serif'; ctx.fillStyle = '#f8ecd2';
    ctx.fillText('Kind hands carry you back to Emberfall. (You drop a few coins.)', VW / 2, VH / 2 + 32);
    ctx.textAlign = 'left';
  }
}
