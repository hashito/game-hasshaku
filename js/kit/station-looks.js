/* game-kit 4e22c015: js/station-looks.js — edit in game-kit and run tools/kit-sync.js */
// Work places that look like the thing itself (standard 1.10.15, deguchi kit-feedback K10): plan.stations[i].look turns the green console box
// into an object, and .mount says where it stands. The box stays as the invisible [E] target.
//   mount 'top'    on the furniture under it (a desk / table top at 0.72 m)
//   mount 'wall'   fixed to the nearest wall of the room, at about 1.3 m
//   mount 'floor'  standing on the floor, its back to the nearest wall (its collider follows it)
//   look  plan | phone | monitors | terminal | deck | selector | console | valves | alarm | cord | power | seal | wallphone | secphone |
//         pinbox | latch | shutterbox (anything else: a plain grey box)
import * as THREE from 'three';
import { nearestWallYaw } from './hide-looks.js';

export const STATION_LOOKS = ['plan', 'phone', 'monitors', 'terminal', 'deck', 'selector', 'console', 'valves', 'alarm', 'cord', 'power', 'seal', 'wallphone', 'secphone', 'pinbox', 'latch', 'shutterbox'];
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });

// 1.41.0 (出口はこちらです 2026-11-28 #1 「操作する機械が少し斜めで、壁側を向いているように見えます」, #13 「各オブジェクトの質を上げて」): every
// look rebuilt as the thing it is - a panel face drawn on a canvas (buttons with their names, meters, screens, labels), real handsets, reels,
// handwheels and levers; a sloped console face falls TOWARD the person using it (it used to rise to the front: the face looked at the wall).
// Wall looks keep their back on the wall's face (z -0.02 .. 0) and are userData.hangs (fixed to the wall; rest-check P47 leaves them out).
// Canvas faces need a document; in node (tests) the same parts are plain colours.
const HAS_DOC = typeof document !== 'undefined' && !!document.createElement;
function faceMat(w, h, draw, o = {}) {
  if (!HAS_DOC) return std({ color: o.color ?? 0x8c8f8c, roughness: o.roughness ?? 0.6 });
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, roughness: o.roughness ?? 0.55, metalness: o.metalness ?? 0.15, emissive: o.glow ? 0xffffff : 0x000000, emissiveMap: o.glow ? t : null, emissiveIntensity: o.glow ?? 0 });
}
const font = (px, bold = true) => `${bold ? 'bold ' : ''}${px}px "Noto Sans JP","Hiragino Sans","Yu Gothic",sans-serif`;
function grain(g, w, h, a = 0.05) { for (let i = 0; i < (w * h) / 60; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }
function plate(g, x, y, w, h, text, bg = '#e8e2cf', fg = '#1c1c1a', px = 18) { g.fillStyle = bg; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2); g.fillStyle = fg; g.font = font(px); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + w / 2, y + h / 2 + 1); }
function lampBtn(g, x, y, s, col, lit) { g.fillStyle = '#1b1d1e'; g.fillRect(x - 2, y - 2, s + 4, s + 4); const gr = g.createLinearGradient(x, y, x, y + s); gr.addColorStop(0, lit ? col : '#5a5c58'); gr.addColorStop(1, lit ? '#222' : '#3a3c39'); g.fillStyle = gr; g.fillRect(x, y, s, s); if (lit) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 3, y + 3, s - 6, 4); } }
function meter(g, x, y, w, h, k = 0.35, label = 'LEVEL') {
  g.fillStyle = '#efe7cf'; g.fillRect(x, y, w, h); g.strokeStyle = '#222'; g.lineWidth = 3; g.strokeRect(x, y, w, h);
  const cx = x + w / 2, cy = y + h * 0.95, r = h * 0.78; g.lineWidth = 2;
  for (let i = 0; i <= 10; i++) { const a = Math.PI * (1.15 + i * 0.07); g.strokeStyle = i > 7 ? '#b0281c' : '#222'; g.beginPath(); g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10)); g.stroke(); }
  const a = Math.PI * (1.15 + k * 0.7); g.strokeStyle = '#111'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); g.stroke();
  g.fillStyle = '#333'; g.font = font(Math.round(h * 0.16)); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(label, cx, y + h * 0.62);
}
function crt(g, w, h, seed = 1, scene = 'corridor') {
  g.fillStyle = '#0a0d0c'; g.fillRect(0, 0, w, h);
  const r = (n) => { seed = (seed * 9301 + 49297) % 233280; return (seed / 233280) * n; };
  g.strokeStyle = 'rgba(150,175,160,.55)'; g.lineWidth = 2;
  if (scene === 'corridor') { const vx = w * (0.42 + r(0.16)), vy = h * 0.42; for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(vx + (x ? 18 : -18), vy + (y ? 12 : -12)); g.stroke(); } g.strokeRect(vx - 18, vy - 12, 36, 24); }
  else { for (let i = 0; i < 4; i++) g.strokeRect(r(w * 0.6), r(h * 0.6), 30 + r(60), 20 + r(40)); }
  for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(0,0,0,${0.18 + Math.random() * 0.1})`; g.fillRect(0, y, w, 1); }
  for (let i = 0; i < (w * h) / 40; i++) { g.fillStyle = `rgba(190,210,195,${Math.random() * 0.12})`; g.fillRect(Math.random() * w, Math.random() * h, 1, 1); }
  g.fillStyle = 'rgba(200,225,205,.85)'; g.font = font(Math.round(h * 0.09), false); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillText(`CAM-0${Math.floor(r(5)) + 1}`, 8, h * 0.12); g.textAlign = 'right'; g.fillText('2026.10.30', w - 8, h * 0.12);
}
const KEYS = '123456789*0#';

/** the model of one look (its front faces +z, its foot at y 0; a wall look is centred on y 0, its back on the wall at z -0.02 .. 0) */
export function stationModel(kind) {
  const g = new THREE.Group();
  const b = (w, h, d, m, x = 0, y = 0, z = 0, host = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; host.add(o); return o; };
  const cyl = (rt, rb, h, m, x = 0, y = 0, z = 0, seg = 14, host = g) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); o.castShadow = true; host.add(o); return o; };
  const grey = std({ color: 0x8c8f8c, roughness: 0.55, metalness: 0.25 }), dark = std({ color: 0x2c2f31, roughness: 0.5, metalness: 0.2 }), cream = std({ color: 0xd6cfba, roughness: 0.65 }), black = std({ color: 0x141516, roughness: 0.45 }), steel = std({ color: 0xa9acaa, metalness: 0.7, roughness: 0.35 }), red = std({ color: 0xb8291f, roughness: 0.45 });
  const lamp = (c, x, y, z, r = 0.018, host = g) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: c })); o.position.set(x, y, z); host.add(o); return o; };
  const face = (w, h, mat, x, y, z, host = g) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); o.position.set(x, y, z); host.add(o); return o; };
  const backPlate = (w, h) => b(w, h, 0.02, dark, 0, 0, -0.01);
  const handset = (host, x, y, z, m = black) => { const hs = new THREE.Group(); hs.position.set(x, y, z); host.add(hs); b(0.05, 0.2, 0.05, m, 0, 0, 0, hs); b(0.07, 0.06, 0.06, m, 0, 0.1, 0.012, hs); b(0.07, 0.06, 0.06, m, 0, -0.1, 0.012, hs); return hs; };
  const coil = (host, x0, y0, z0, x1, y1, z1, m = black) => { const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * Math.PI * 22; pts.push(new THREE.Vector3(x0 + (x1 - x0) * t + Math.cos(a) * 0.008, y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 0.08, z0 + (z1 - z0) * t + Math.sin(a) * 0.008)); } const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.004, 5), m); host.add(o); return o; };
  const label = (w, h, text, bg, fg, px, x, y, z, host = g) => face(w, h, faceMat(Math.round(w * 1000), Math.round(h * 1000), (q, cw, ch) => plate(q, 0, 0, cw, ch, text, bg, fg, px)), x, y, z, host);
  switch (kind) {
    case 'plan': {
      const sheet = faceMat(512, 340, (q, w, h) => {
        q.fillStyle = '#e9e5d8'; q.fillRect(0, 0, w, h); q.strokeStyle = '#2a4f8a'; q.lineWidth = 3; q.strokeRect(14, 14, w - 28, h - 28);
        q.lineWidth = 6; q.beginPath(); q.moveTo(40, h * 0.5); q.lineTo(w - 40, h * 0.5); q.moveTo(w * 0.45, h * 0.5); q.lineTo(w * 0.45, 60); q.stroke();
        q.lineWidth = 2; for (let i = 0; i < 8; i++) q.strokeRect(60 + i * 52, h * 0.5 + 18, 40, 46);
        q.strokeStyle = '#b0281c'; q.lineWidth = 4; q.beginPath(); q.moveTo(w * 0.45 - 30, 70); q.lineTo(w * 0.45 + 30, 110); q.moveTo(w * 0.45 + 30, 70); q.lineTo(w * 0.45 - 30, 110); q.stroke();
        q.fillStyle = '#2a4f8a'; q.font = font(22); q.textBaseline = 'alphabetic'; q.fillText('緋ヶ丘地下連絡歩道 平面図', 30, h - 26); grain(q, w, h, 0.04);
      }, { roughness: 0.95, color: 0xe6e2d6 });
      const sh = face(0.9, 0.6, sheet, 0, 0.004, 0); sh.rotation.x = -Math.PI / 2; sh.rotation.z = 0.08;
      b(0.2, 0.03, 0.08, std({ color: 0xc9a227 }), 0.32, 0.015, 0.18); cyl(0.012, 0.012, 0.16, std({ color: 0x1d4fa0 }), -0.3, 0.012, 0.2, 8).rotation.z = Math.PI / 2;
      break;
    }
    case 'phone': b(0.24, 0.07, 0.2, cream, 0, 0.035, 0); handset(g, 0, 0.1, -0.03, cream).rotation.z = Math.PI / 2; break;
    case 'monitors': {
      [-0.42, 0, 0.42].forEach((x, i) => {
        const shell = std({ color: 0xcfc8b4, roughness: 0.6 });
        b(0.38, 0.32, 0.32, shell, x, 0.16, -0.02); b(0.3, 0.26, 0.12, shell, x, 0.13, -0.22);   // 1.42.0 (P71): on the desk, not 4-7 cm over it
        b(0.36, 0.3, 0.02, dark, x, 0.16, 0.145);
        face(0.31, 0.24, faceMat(256, 200, (q, w, h) => crt(q, w, h, 7 + i * 13, i === 1 ? 'room' : 'corridor'), { glow: 0.55 }), x, 0.16, 0.157);
        lamp(0x40c070, x + 0.15, 0.05, 0.155, 0.008);
      });
      b(0.5, 0.03, 0.16, dark, 0, 0.015, 0.3); for (let i = 0; i < 10; i++) b(0.035, 0.012, 0.035, grey, -0.2 + (i % 5) * 0.1, 0.035, 0.27 + Math.floor(i / 5) * 0.05);
      cyl(0.03, 0.035, 0.05, black, 0.2, 0.04, 0.3, 12);
      break;
    }
    case 'terminal': {
      b(0.44, 0.36, 0.36, cream, 0, 0.18, -0.02); b(0.4, 0.32, 0.02, dark, 0, 0.19, 0.165);   // 1.42.0 (P71): on its foot
      face(0.34, 0.25, faceMat(320, 240, (q, w, h) => {
        q.fillStyle = '#0c1c22'; q.fillRect(0, 0, w, h); q.fillStyle = '#7fe0c8'; q.font = font(18, false); q.textBaseline = 'alphabetic'; q.textAlign = 'left';
        ['安全端末 SV-2', '────────────', '東口　　閉', '旧北　　閉鎖', '放送　　待機', '記録　　受付可', '> _'].forEach((t, i) => q.fillText(t, 14, 30 + i * 30));
        for (let y = 0; y < h; y += 3) { q.fillStyle = 'rgba(0,0,0,.2)'; q.fillRect(0, y, w, 1); }
      }, { glow: 0.6 }), 0, 0.2, 0.177);
      b(0.42, 0.025, 0.15, cream, 0, 0.0125, 0.3); for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) b(0.026, 0.01, 0.026, grey, -0.18 + c * 0.033, 0.03, 0.245 + r * 0.032);
      b(0.07, 0.025, 0.11, cream, 0.3, 0.012, 0.3);
      break;
    }
    case 'deck': {
      b(0.48, 0.16, 0.34, dark, 0, 0.08, 0);
      face(0.46, 0.14, faceMat(400, 120, (q, w, h) => {
        q.fillStyle = '#2c2f31'; q.fillRect(0, 0, w, h); q.fillStyle = '#111'; q.fillRect(16, 14, 170, 92); q.strokeStyle = '#777'; q.strokeRect(16, 14, 170, 92);
        for (const x of [60, 142]) { q.fillStyle = '#ddd'; q.beginPath(); q.arc(x, 64, 22, 0, Math.PI * 2); q.fill(); q.fillStyle = '#111'; q.beginPath(); q.arc(x, 64, 8, 0, Math.PI * 2); q.fill(); }
        plate(q, 40, 18, 122, 20, 'AUTO LOG', '#e6dcc0', '#222', 14);
        ['停', '再', '戻', '送', '録'].forEach((t, i) => { q.fillStyle = i === 4 ? '#b0281c' : '#ccc'; q.fillRect(210 + i * 36, 70, 30, 26); q.fillStyle = '#111'; q.font = font(14); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(t, 225 + i * 36, 84); });
        meter(q, 214, 8, 170, 54, 0.2, 'REC');
      }), 0, 0.08, 0.171);
      lamp(0xc03020, 0.2, 0.15, 0.17, 0.008);
      break;
    }
    case 'selector': {
      b(0.72, 0.44, 0.32, grey, 0, 0.22, 0);
      face(0.7, 0.4, faceMat(420, 240, (q, w, h) => {
        q.fillStyle = '#8f928f'; q.fillRect(0, 0, w, h); grain(q, w, h); plate(q, 12, 10, 200, 28, '音声選択器　SEL-4', '#e8e2cf', '#222', 16);
        ['西', '中央', '機械室', '旧北', '東', '予備'].forEach((t, i) => {
          const x = 22 + i * 66; plate(q, x - 4, 60, 58, 22, t, '#e8e2cf', '#222', 14);
          q.fillStyle = '#1b1d1e'; q.beginPath(); q.arc(x + 25, 125, 22, 0, Math.PI * 2); q.fill(); q.strokeStyle = '#ccc'; q.lineWidth = 4; q.beginPath(); q.moveTo(x + 25, 125); q.lineTo(x + 25 + Math.cos(-1.2 + i) * 18, 125 + Math.sin(-1.2 + i) * 18); q.stroke();
          lampBtn(q, x + 14, 170, 22, i === 3 ? '#3070e0' : '#e0a030', i !== 5);
        });
        q.fillStyle = '#b0281c'; q.fillRect(12, h - 22, 200, 10);
      }), 0, 0.22, 0.161);
      for (let i = 0; i < 6; i++) cyl(0.022, 0.022, 0.03, black, -0.27 + i * 0.11, 0.2, 0.175, 12).rotation.x = Math.PI / 2;
      break;
    }
    case 'console': {
      // a broadcast test console: a desk body, a face that falls toward the operator (+z), a gooseneck microphone, meters and zone buttons
      b(1.32, 0.74, 0.62, grey, 0, 0.37, 0); b(1.32, 0.06, 0.08, dark, 0, 0.71, 0.31); b(1.2, 0.05, 0.5, dark, 0, 0.05, 0.02);
      const slope = new THREE.Group(); slope.position.set(0, 0.84, 0.0); slope.rotation.x = 0.42; g.add(slope);   // + : the back edge up, the face toward the person in front
      b(1.32, 0.04, 0.58, dark, 0, 0, 0, slope);
      const panel = face(1.28, 0.54, faceMat(1024, 432, (q, w, h) => {
        q.fillStyle = '#34383a'; q.fillRect(0, 0, w, h); grain(q, w, h, 0.04);
        plate(q, 24, 16, 300, 40, '非常放送　試験卓', '#e8e2cf', '#1c1c1a', 24);
        meter(q, 360, 12, 170, 110, 0.45, 'VU'); meter(q, 550, 12, 170, 110, 0.3, 'VU');
        q.fillStyle = '#0d1a14'; q.fillRect(745, 18, 250, 96); q.fillStyle = '#69e0a0'; q.font = font(22, false); q.textAlign = 'left'; q.textBaseline = 'alphabetic'; q.fillText('TEST  CH-1', 760, 52); q.fillText('OUT  -12dB', 760, 92);
        ['西 S1', '中央 S2', '機械室 S3', '旧北 S4', '東 S5'].forEach((t, i) => { const x = 40 + i * 190; plate(q, x, 150, 160, 34, t, '#e8e2cf', '#1c1c1a', 20); lampBtn(q, x + 10, 200, 60, i === 3 ? '#4a6fd0' : '#e0a030', i !== 3); lampBtn(q, x + 90, 200, 60, '#40c070', i === 1); });
        q.fillStyle = '#b0281c'; q.fillRect(40, 300, 140, 70); q.fillStyle = '#fff'; q.font = font(26); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('全停止', 110, 336);
        plate(q, 220, 300, 220, 34, '試験音（四音）', '#e8e2cf', '#1c1c1a', 18); for (let i = 0; i < 4; i++) lampBtn(q, 228 + i * 52, 342, 40, '#e0a030', false);
        q.fillStyle = '#222'; q.fillRect(480, 300, 500, 100); for (let i = 0; i < 16; i++) { q.fillStyle = '#555'; q.fillRect(500 + i * 29, 316, 18, 66); q.fillStyle = '#ddd'; q.fillRect(500 + i * 29, 330 + ((i * 7) % 36), 18, 10); }
      }), 0, 0.021, 0, slope);
      panel.rotation.x = -Math.PI / 2;
      // the microphone on its gooseneck, to the right
      const neck = []; for (let i = 0; i <= 12; i++) { const t = i / 12; neck.push(new THREE.Vector3(0.5 + Math.sin(t * 1.4) * 0.05, 0.84 + t * 0.3, 0.16 + Math.sin(t * Math.PI) * 0.06)); }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(neck), 24, 0.008, 6), black));
      cyl(0.022, 0.016, 0.09, black, 0.55, 1.16, 0.18, 12).rotation.x = 0.9; cyl(0.05, 0.06, 0.03, black, 0.5, 0.86, 0.16, 14);
      label(0.5, 0.08, '中央ホール　放送試験台', '#e8e2cf', '#222', 34, 0, 0.5, 0.311);
      cyl(0.015, 0.015, 0.7, black, -0.55, 0.35, -0.33, 6);
      break;
    }
    case 'valves': {
      const vRed = std({ color: 0xb03a2e, roughness: 0.45, metalness: 0.2 }), vBlue = std({ color: 0x2e5fb0, roughness: 0.45, metalness: 0.2 }), pipe = std({ color: 0x6b6f70, metalness: 0.55, roughness: 0.42 });
      for (const [x, m] of [[-0.35, vRed], [0.35, vBlue]]) {
        cyl(0.06, 0.06, 3.0, pipe, x, 1.5, -0.12, 14); cyl(0.085, 0.085, 0.12, pipe, x, 1.15, -0.12, 14); cyl(0.02, 0.02, 0.16, steel, x, 1.15, -0.04, 8).rotation.x = Math.PI / 2;
        const w = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 10, 28), m); w.position.set(x, 1.15, 0.04); g.add(w);
        for (let k = 0; k < 4; k++) { const sp = b(0.3, 0.018, 0.018, m, x, 1.15, 0.04); sp.rotation.z = (k * Math.PI) / 4; }
        label(0.2, 0.07, x < 0 ? '流入（赤）' : '排水（青）', x < 0 ? '#b03a2e' : '#2e5fb0', '#fff', 30, x, 1.45, -0.055);
      }
      b(0.32, 0.42, 0.24, grey, 0, 0.7, -0.05);
      face(0.16, 0.16, faceMat(160, 160, (q) => {
        q.fillStyle = '#efe7cf'; q.beginPath(); q.arc(80, 80, 76, 0, Math.PI * 2); q.fill(); q.strokeStyle = '#222'; q.lineWidth = 5; q.stroke();
        q.font = font(16); q.fillStyle = '#222'; q.textAlign = 'center'; q.textBaseline = 'alphabetic'; q.fillText('水位 cm', 80, 120);
        for (let i = 0; i <= 6; i++) { const a = Math.PI * (0.8 + i * 0.233); q.beginPath(); q.moveTo(80 + Math.cos(a) * 70, 80 + Math.sin(a) * 70); q.lineTo(80 + Math.cos(a) * 58, 80 + Math.sin(a) * 58); q.stroke(); }
        q.strokeStyle = '#b0281c'; q.beginPath(); q.moveTo(80, 80); q.lineTo(80 + Math.cos(Math.PI * 1.9) * 60, 80 + Math.sin(Math.PI * 1.9) * 60); q.stroke();
      }), 0, 0.98, 0.071);
      const crank = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.016, 8, 20), steel); crank.position.set(0, 0.7, 0.08); g.add(crank); cyl(0.012, 0.012, 0.12, red, 0.1, 0.7, 0.14, 8).rotation.x = Math.PI / 2;
      break;
    }
    case 'alarm': {
      backPlate(0.66, 0.86); b(0.6, 0.8, 0.1, cream, 0, 0, 0.05);
      face(0.56, 0.74, faceMat(336, 444, (q, w, h) => {
        q.fillStyle = '#dcd5c0'; q.fillRect(0, 0, w, h); grain(q, w, h, 0.04); plate(q, 14, 12, w - 28, 40, '西口 浸水警報盤', '#b0281c', '#fff', 24);
        [['西水密扉 閉鎖', '#d02818', true], ['雨量 超過', '#d02818', true], ['手動開放 禁止', '#e0a030', true], ['電源 正常', '#30a050', true], ['東口 シャッター', '#e0a030', false]].forEach(([t, c, on], i) => { const y = 74 + i * 62; lampBtn(q, 20, y, 40, c, on); q.fillStyle = '#1c1c1a'; q.font = font(22); q.textAlign = 'left'; q.textBaseline = 'middle'; q.fillText(t, 76, y + 21); });
        q.fillStyle = '#1a1010'; q.fillRect(20, h - 66, w - 40, 46); q.fillStyle = '#ff6a50'; q.font = font(24, false); q.textBaseline = 'middle'; q.fillText('WATER LV  HIGH', 34, h - 43);
      }, { glow: 0.12 }), 0, 0, 0.101);
      break;
    }
    case 'cord': { backPlate(0.14, 0.24); b(0.12, 0.2, 0.06, grey, 0, 0, 0.03); cyl(0.006, 0.006, 1.0, std({ color: 0xd8d0b0 }), 0, -0.55, 0.05, 6); cyl(0.02, 0.016, 0.07, std({ color: 0x8a7a5a }), 0, -1.08, 0.05, 10); break; }
    case 'power': {
      backPlate(0.76, 0.96); b(0.7, 0.9, 0.16, grey, 0, 0, 0.08);
      face(0.66, 0.86, faceMat(330, 430, (q, w, h) => {
        q.fillStyle = '#8f928f'; q.fillRect(0, 0, w, h); grain(q, w, h); q.fillStyle = '#e0a030'; q.fillRect(0, 0, w, 26);
        for (let x = -40; x < w; x += 28) { q.fillStyle = '#1c1c1a'; q.beginPath(); q.moveTo(x, 26); q.lineTo(x + 14, 26); q.lineTo(x + 40, 0); q.lineTo(x + 26, 0); q.fill(); }
        plate(q, 20, 40, w - 40, 36, '東系統　給電盤', '#e8e2cf', '#222', 22);
        ['主幹', 'シャッター', '照明', '放送'].forEach((t, i) => { const x = 24 + i * 74; q.fillStyle = '#2c2f31'; q.fillRect(x, 110, 56, 120); q.fillStyle = '#d8d8d0'; q.fillRect(x + 18, 140, 20, 50); plate(q, x - 6, 240, 68, 24, t, '#e8e2cf', '#222', 12); });
        q.fillStyle = '#f4d23a'; q.beginPath(); q.moveTo(w / 2, 300); q.lineTo(w / 2 + 46, 380); q.lineTo(w / 2 - 46, 380); q.fill();
        q.fillStyle = '#111'; q.font = font(46); q.textAlign = 'center'; q.textBaseline = 'alphabetic'; q.fillText('!', w / 2, 370); q.font = font(18); q.fillText('高電圧　さわるな', w / 2, 410);
      }), 0, 0, 0.161);
      for (let i = 0; i < 4; i++) b(0.05, 0.1, 0.05, dark, -0.24 + i * 0.16, 0.06, 0.19);
      b(0.04, 0.12, 0.04, steel, 0.32, 0, 0.18);
      break;
    }
    case 'seal': {
      backPlate(0.66, 0.86); b(0.6, 0.8, 0.16, grey, 0, 0, 0.08);
      face(0.56, 0.74, faceMat(336, 444, (q, w, h) => {
        q.fillStyle = '#8f928f'; q.fillRect(0, 0, w, h); grain(q, w, h); q.fillStyle = '#3060d0'; q.fillRect(0, 0, w, 24);
        plate(q, 16, 36, w - 32, 36, '旧回線　封止盤', '#e8e2cf', '#222', 22); plate(q, 16, 90, w - 32, 30, '旧北口系統（撤去予定）', '#e8e2cf', '#555', 14);
        q.fillStyle = '#2c2f31'; q.fillRect(40, 150, w - 80, 150); for (let i = 0; i < 5; i++) { q.fillStyle = '#999'; q.fillRect(60 + i * 46, 170, 24, 110); }
        q.fillStyle = '#b0281c'; q.fillRect(30, 330, 110, 70); q.fillStyle = '#fff'; q.font = font(20); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('封止', 85, 365);
        plate(q, 160, 330, 150, 70, '長押しで確定', '#e8e2cf', '#222', 16);
      }), 0, 0, 0.161);
      lamp(0xd03020, 0.2, -0.22, 0.17); b(0.09, 0.15, 0.05, red, -0.15, -0.22, 0.18);
      b(0.05, 0.09, 0.004, std({ color: 0xd8cf9a }), -0.15, -0.34, 0.2).rotation.z = 0.15;
      break;
    }
    case 'wallphone': {
      backPlate(0.24, 0.36); b(0.22, 0.32, 0.09, std({ color: 0x3a3c3a, roughness: 0.55 }), 0, 0, 0.045);
      face(0.12, 0.14, faceMat(150, 170, (q) => { q.fillStyle = '#2b2d2b'; q.fillRect(0, 0, 150, 170); for (let i = 0; i < 12; i++) { const x = 10 + (i % 3) * 46, y = 8 + Math.floor(i / 3) * 40; q.fillStyle = '#bdbab0'; q.fillRect(x, y, 38, 32); q.fillStyle = '#222'; q.font = font(18); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(KEYS[i], x + 19, y + 17); } }), 0.04, -0.06, 0.091);
      handset(g, -0.07, 0.02, 0.12, black); coil(g, -0.07, -0.08, 0.12, -0.02, -0.15, 0.09);
      label(0.16, 0.05, '保守電話', '#e8e2cf', '#222', 30, 0.02, 0.12, 0.091);
      break;
    }
    case 'secphone': {
      backPlate(0.28, 0.4); b(0.26, 0.36, 0.09, cream, 0, 0, 0.045);
      face(0.13, 0.16, faceMat(150, 180, (q) => { q.fillStyle = '#cfc8b4'; q.fillRect(0, 0, 150, 180); for (let i = 0; i < 12; i++) { const x = 8 + (i % 3) * 47, y = 6 + Math.floor(i / 3) * 43; q.fillStyle = '#f2efe6'; q.fillRect(x, y, 40, 36); q.strokeStyle = '#999'; q.strokeRect(x, y, 40, 36); q.fillStyle = '#222'; q.font = font(18); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(KEYS[i], x + 20, y + 19); } }), 0.05, -0.07, 0.091);
      handset(g, -0.08, 0.02, 0.12, cream); coil(g, -0.08, -0.08, 0.12, -0.03, -0.17, 0.09, cream);
      for (let i = 0; i < 3; i++) lamp(i ? 0x30a050 : 0xd04020, 0.1, 0.13 - i * 0.035, 0.095, 0.01);
      label(0.18, 0.05, '警備電話　外線', '#2e6f4a', '#fff', 26, 0.0, 0.155, 0.091);
      break;
    }
    case 'pinbox': {
      backPlate(0.3, 0.38); b(0.28, 0.36, 0.12, std({ color: 0xd4ab25, roughness: 0.55 }), 0, 0, 0.06);
      face(0.26, 0.12, faceMat(260, 120, (q, w) => { q.fillStyle = '#d4ab25'; q.fillRect(0, 0, w, 120); q.fillStyle = '#1c1c1a'; q.textAlign = 'center'; q.textBaseline = 'alphabetic'; q.font = font(26); q.fillText('安全ピン', w / 2, 44); q.font = font(17); q.fillText('抜くと扉が開きます', w / 2, 88); }), 0, 0.1, 0.121);
      cyl(0.012, 0.012, 0.14, steel, 0, -0.08, 0.16, 8).rotation.x = Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 16), red); ring.position.set(0, -0.08, 0.235); g.add(ring);
      b(0.06, 0.08, 0.004, red, 0, -0.14, 0.24).rotation.z = 0.1;
      break;
    }
    case 'latch': {
      backPlate(0.22, 0.54); b(0.2, 0.5, 0.08, grey, 0, 0, 0.04);
      const lever = new THREE.Group(); lever.position.set(0, 0.06, 0.1); lever.rotation.z = -0.25; g.add(lever);
      b(0.05, 0.3, 0.05, red, 0, -0.1, 0, lever); cyl(0.03, 0.03, 0.06, steel, 0, 0, 0, 10, lever).rotation.x = Math.PI / 2;
      b(0.14, 0.04, 0.06, steel, 0, -0.18, 0.07); b(0.14, 0.04, 0.06, steel, 0, 0.18, 0.07);
      label(0.16, 0.05, '扉ラッチ', '#e8e2cf', '#222', 30, 0, 0.215, 0.081);
      break;
    }
    case 'shutterbox': {
      backPlate(0.54, 0.74); b(0.5, 0.7, 0.14, grey, 0, 0, 0.07);
      face(0.46, 0.66, faceMat(276, 396, (q, w, h) => {
        q.fillStyle = '#8f928f'; q.fillRect(0, 0, w, h); grain(q, w, h); plate(q, 14, 12, w - 28, 36, '東口シャッター', '#e8e2cf', '#222', 22);
        [['上昇', '#2a6a3a'], ['停止', '#e0a030'], ['下降', '#8a2a20']].forEach(([t, c], i) => { const y = 70 + i * 80; q.fillStyle = c; q.beginPath(); q.arc(70, y + 30, 28, 0, Math.PI * 2); q.fill(); q.strokeStyle = '#222'; q.lineWidth = 4; q.stroke(); q.fillStyle = '#1c1c1a'; q.font = font(24); q.textAlign = 'left'; q.textBaseline = 'middle'; q.fillText(t, 118, y + 31); });
        q.fillStyle = '#2c2f31'; q.fillRect(30, h - 80, w - 60, 56); q.fillStyle = '#ddd'; q.font = font(16); q.textBaseline = 'middle'; q.fillText('給電　東系統', 46, h - 52);
      }), 0, 0, 0.141);
      lamp(0x30a050, -0.15, 0.25, 0.145, 0.012); lamp(0xd0a030, 0.15, 0.25, 0.145, 0.012);
      b(0.03, 0.05, 0.03, steel, 0.16, -0.26, 0.15);
      break;
    }
    default: b(0.5, 0.5, 0.3, grey, 0, 0.25, 0);
  }
  return g;
}

/** dress one station: s = the plan entry, room = its plan room, box = the console mesh (already placed), col = its collider, y0 = the floor's y.
 *  Returns the model (added to `group`), or null when s.look is not set. */
export function dressStation(s, room, box, col, group, y0 = 0) {
  if (!s.look || !room || !box) return null;
  const mount = s.mount || 'top', m = stationModel(s.look), w = nearestWallYaw(room, s.x ?? box.position.x, s.z ?? box.position.z);
  box.material = new THREE.MeshBasicMaterial({ visible: false });
  if (col && mount !== 'floor') col.off = true;
  let x = box.position.x, z = box.position.z, y = 0;
  m.rotation.y = w.yaw;
  if (mount === 'top') { y = 0.72; box.position.y = y0 + 0.72 + 0.25; box.scale.set(0.8, 0.5, 0.8); }
  else {
    const off = mount === 'wall' ? 0.1 : s.look === 'valves' ? 0.2 : 0.38;
    if (w.side === 'w') x = room.x + off; if (w.side === 'e') x = room.x + room.w - off; if (w.side === 'n') z = room.z + off; if (w.side === 's') z = room.z + room.d - off;
    y = mount === 'wall' ? (s.look === 'cord' ? 1.2 : 1.3) : 0;
    box.position.set(x, y0 + (mount === 'wall' ? 1.3 : 0.55), z);
    if (mount === 'wall') box.scale.set(0.8, 0.8, 0.8);
  }
  m.position.set(x, y0 + y, z); m.name = `stlook:${s.id}`; if (mount === 'wall') m.userData.hangs = true; group.add(m);
  if (mount === 'floor' && col) { box.rotation.y = w.yaw; box.updateMatrixWorld(true); col.box.setFromObject(box); }   // the collider follows the console to the wall
  return m;
}

/** 1.42.0 (P71, 出口はこちらです 2026-11-29 #1 「キーボードが浮いている」): a 'top' look was set at 0.72 m over its floor wherever its station
 *  stood - over a desk 0.74 m high it sank, past the desk's front edge its keyboard hung in the air. After the furniture is placed
 *  (js/recipes.js props), each top look is seated on the furniture under its middle: its lowest part on that surface, and moved (x / z)
 *  so its footprint lies on the furniture's top with 2 cm to spare (centred when it is wider). The [E] box moves with it.
 *  plan station "seat": false keeps the old placement.  -> the number of looks seated */
export function seatTopLooks(world, plan) {
  const G = world.group; if (!G) return 0; G.updateMatrixWorld(true);
  const props = G.children.filter((o) => /^prop:/.test(o.name || '')), rc = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0); let n = 0;
  const topOf = (o) => { let q = o; while (q.parent && q.parent !== G) q = q.parent; return q; };
  for (const s of (plan && plan.stations) || []) {
    if (!s.look || (s.mount || 'top') !== 'top' || s.seat === false) continue;
    const m = G.getObjectByName(`stlook:${s.id}`); if (!m) continue;
    let mb = new THREE.Box3().setFromObject(m); const c = mb.getCenter(new THREE.Vector3());
    rc.set(new THREE.Vector3(c.x, mb.max.y + 0.6, c.z), down); rc.far = 3;
    const h = rc.intersectObjects(props, true).find((x) => x.object.visible !== false); if (!h) continue;
    const p = topOf(h.object), pb = new THREE.Box3().setFromObject(p);
    const fit = (lo, hi, a, b) => { const room = (hi - lo) - 0.04, w = b - a; if (w >= room) return (lo + hi) / 2 - (a + b) / 2; if (a < lo + 0.02) return lo + 0.02 - a; if (b > hi - 0.02) return hi - 0.02 - b; return 0; };
    const dx = fit(pb.min.x, pb.max.x, mb.min.x, mb.max.x), dz = fit(pb.min.z, pb.max.z, mb.min.z, mb.max.z), dy = h.point.y - mb.min.y;
    m.position.x += dx; m.position.z += dz; m.position.y += dy; m.userData.seatedOn = p.name;
    const box = world.interactables && world.interactables.find((o) => o.name === `station:${s.id}`);
    if (box) { box.position.x += dx; box.position.z += dz; box.position.y = h.point.y + 0.25; box.updateMatrixWorld(true); }
    n++;
  }
  return n;
}
