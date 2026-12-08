// 八尺様 built from the standard character (js/kit/character.js): a woman about 2.7 m tall in a long off-white dress,
// long black hair and a wide straw hat with a pale ribbon. Registered as the monster look "hasshaku" (ext.registerLook, standard 1.7).
import * as THREE from 'three';
import { makeCharacter } from '../kit/character.js';

export const HEIGHT = 2.72;   // metres to the top of the head (the hat adds ~0.12)

export function makeHasshaku(o = {}) {
  const c = makeCharacter({
    female: true, scale: HEIGHT / 1.66, legs: 1.12, build: -0.85, detail: o.detail ?? 2,
    coat: 0xdcd9c8, shirt: 0xe4e1d2, skirt: 0xd5d2c0, stockings: 0xbfc2b4, shoes: 0x1b1a18,
    skin: 0xc9cbbd, hair: 0x0f1211, hairStyle: 'long', outfit: 'shirt', sleeves: 'long', lip: 0x5a4a48, eyes: 0x1a1a1a, blob: true,
  });
  const root = c.root;
  root.name = 'hasshaku';
  // the hat: a wide, slightly drooping brim, a low crown, a pale ribbon. Hung on the head bone so it follows every nod.
  const head = c.bones && c.bones.head;
  const hat = new THREE.Group(); hat.name = 'hat';
  const straw = new THREE.MeshStandardMaterial({ color: 0xe6e0c8, roughness: 0.95, side: THREE.DoubleSide });
  const ribbon = new THREE.MeshStandardMaterial({ color: 0xcfc9b4, roughness: 0.8 });
  const brimGeo = new THREE.CylinderGeometry(0.27, 0.3, 0.012, 40, 1, true);
  const brimTop = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.3, 40), straw); brimTop.rotation.x = -Math.PI / 2;
  const pos = brimTop.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) { const r = Math.hypot(pos.getX(i), pos.getY(i)); pos.setZ(i, -Math.max(0, r - 0.12) * 0.28); }   // the brim droops at the edge
  brimTop.geometry.computeVertexNormals();
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.088, 0.075, 28), straw); crown.position.y = 0.04;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.022, 28, 1, true), ribbon); band.position.y = 0.012;
  hat.add(brimTop, crown, band); void brimGeo;
  hat.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  // the long black hair (1.7.0: she read as a faceless white mannequin): strands from under the hat to the waist, over both shoulders and
  // across most of the face, so that only the chin and one eye are ever made out
  if (head) head.add(longHair());
  if (head) { hat.position.set(0, 0.105, -0.005); hat.rotation.x = 0.08; head.add(hat); }
  else { hat.position.y = HEIGHT + 0.02; root.add(hat); }
  // the long off-white dress, from the waist to the ankles (the standard skirt stops at the knee); legs move inside it
  const K = HEIGHT / 1.66;   // drawn for a person of 1.66 m: without this the dress ended at her hips, under a second, knee-length skirt
  const dressMat = new THREE.MeshStandardMaterial({ color: 0xd8d5c4, roughness: 0.95, side: THREE.DoubleSide });
  const prof = [[0.095, 1.2], [0.118, 1.12], [0.15, 1.05], [0.19, 0.99], [0.21, 0.92], [0.25, 0.6], [0.3, 0.3], [0.33, 0.1], [0.34, 0.06]].map(([r, y]) => new THREE.Vector2(r, y));
  const dressGeo = new THREE.LatheGeometry(prof, 32);
  const dp = dressGeo.attributes.position;
  for (let i = 0; i < dp.count; i++) { const x = dp.getX(i), z = dp.getZ(i), y = dp.getY(i), a = Math.atan2(z, x), k = 1 + Math.sin(a * 11 + y * 3) * 0.035 * (1 - y); dp.setX(i, x * k); dp.setZ(i, z * k); }
  dressGeo.computeVertexNormals();
  const dress = new THREE.Mesh(dressGeo, dressMat); dress.name = 'dress'; dress.castShadow = true;
  dress.scale.set(K, K, K * 0.86); root.add(dress);
  root.traverse((m) => { if (m.isMesh && m.name !== 'blob') m.castShadow = true; });
  // the haze she stands in (feedback 2026-11-01 "モヤがかかってる感じ"): soft pale puffs around the body from the hem to the hat, drifting
  // slowly upwards and breathing in and out; they move with her and fade in the fog like she does
  const haze = new THREE.Group(); haze.name = 'haze'; root.add(haze);
  const hz = hazeTexture(), puffs = [];
  for (let i = 0; i < (o.detail === 1 ? 12 : 16); i++) {
    const m = new THREE.SpriteMaterial({ map: hz, color: 0xdfe3da, transparent: true, opacity: 0, depthWrite: false, fog: true });
    const s = new THREE.Sprite(m); const a = i * 2.39996, r = 0.28 + (i % 4) * 0.12, y = 0.2 + (i / 15) * 2.7;
    s.userData = { a, r, y, k: 0.9 + (i % 3) * 0.35, ph: i * 0.7, base: 0.13 + (i % 5) * 0.025 }; s.renderOrder = 4; haze.add(s); puffs.push(s);
  }
  let ht = 0;
  const upd = c.update.bind(c);
  c.update = (dt) => {
    upd(dt); ht += dt;
    for (const s of puffs) {
      const u = s.userData, rise = (ht * 0.12 + u.ph * 0.4) % 1;
      s.position.set(Math.cos(u.a + ht * 0.15) * u.r, u.y + rise * 0.35, Math.sin(u.a + ht * 0.15) * u.r * 0.8);
      const sc = (0.75 + u.k * 0.55) * (0.9 + 0.12 * Math.sin(ht * 0.8 + u.ph)); s.scale.set(sc, sc, 1);
      s.material.opacity = u.base * Math.sin(Math.PI * rise) * (0.75 + 0.25 * Math.sin(ht * 1.3 + u.ph));
    }
  };
  return { root, character: c, hat, dress, haze };
}

// one mesh: a curtain of strips around the head (local to the head bone), open a hand's width in front; the strips differ in length and fall a little apart
function longHair() {
  const P = [], N = [], I = [], col = [], rows = 9, c = new THREE.Color();
  const rnd = ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(77);
  const strips = 46;
  for (let i = 0; i < strips; i++) {
    const a = (i / strips) * Math.PI * 2 + rnd() * 0.05, front = Math.cos(a);            // 0 = straight ahead (+z)
    if (Math.abs(Math.atan2(Math.sin(a - 0.22), Math.cos(a - 0.22))) < 0.2) continue;       // the gap she looks through, not in the middle
    const len = front > 0.35 ? 0.4 + rnd() * 0.14 : 0.56 + rnd() * 0.2, w = 0.017 + rnd() * 0.007, sway = (rnd() - 0.5) * 0.05, base = P.length / 3;
    for (let r = 0; r <= rows; r++) {
      const k = r / rows, y = 0.07 - k * len, rad = 0.104 + Math.sin(Math.min(1, k * 1.6) * Math.PI / 2) * 0.026 + (y < -0.17 ? 0.02 : 0), aa = a + sway * k * 1.5, ww = w * (1 - k * k * 0.55);
      const fx = Math.sin(aa), fz = Math.cos(aa), sx = 0.95 + (y < -0.17 ? 0.22 : 0);
      for (const s of [-1, 1]) { P.push(fx * rad * sx + fz * ww * s, y, fz * rad * 1.02 - fx * ww * s); N.push(fx, 0.1, fz); c.setHex(0x060707).multiplyScalar(0.7 + rnd() * 0.9); col.push(c.r, c.g, c.b); }
      if (r < rows) { const b = base + r * 2; I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })); m.name = 'hair'; return m;
}

let hazeTex = null;
function hazeTexture() {
  if (hazeTex) return hazeTex;
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  for (let i = 0; i < 7; i++) {   // a few offset soft blobs, not one perfect disc
    const x = 64 + Math.cos(i * 2.1) * 14, y = 64 + Math.sin(i * 2.1) * 12, gr = g.createRadialGradient(x, y, 2, x, y, 50);
    gr.addColorStop(0, 'rgba(255,255,255,0.32)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  hazeTex = new THREE.CanvasTexture(cv); hazeTex.colorSpace = THREE.SRGBColorSpace;
  return hazeTex;
}

// how far she has to fold here (0..1): full from 1.7 m to the wall over a doorway, nothing from 2.6 m; the lintels are found once
function duckAt(root, S, p, floorY) {
  if (!S.lintels) {
    let top = root; while (top.parent) top = top.parent;
    S.lintels = []; const b = new THREE.Box3(), s = new THREE.Vector3(), c = new THREE.Vector3();
    top.traverse((m) => { if (m.isMesh && m.userData && m.userData.lintel) { b.setFromObject(m); b.getSize(s); b.getCenter(c); S.lintels.push({ x: c.x, z: c.z, hx: s.x / 2, hz: s.z / 2, y: b.min.y }); } });
    if (!S.lintels.length) { S.lintels = null; return 0; }
  }
  let k = 0;
  for (const L of S.lintels) { if (Math.abs(L.y - floorY - 2) > 1) continue; const d = Math.hypot(Math.max(0, Math.abs(p.x - L.x) - L.hx), Math.max(0, Math.abs(p.z - L.z) - L.hz)); k = Math.max(k, Math.min(1, (2.6 - d) / 0.9)); }
  return k * k * (3 - 2 * k);
}

// the look contract of monster-std: { root, update(dt, st, cam), respawn(), dispose() }
export function hasshakuLook() {
  const h = makeHasshaku();
  const root = h.root, c = h.character;
  root.visible = false;
  const S = { t: 0 };
  return {
    kind: 'hasshaku', root, character: c,
    update(dt, st, cam) {
      root.visible = !!st.visible;
      if (!root.visible) return;
      S.t += dt;
      root.position.set(st.pos.x, st.floorY || 0, st.pos.z);
      let d = st.yaw - root.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      root.rotation.y += d * Math.min(1, dt * 4);
      // she looks at you once she has seen you, and the head leans a little too far
      c.lookAt(st.state === 'chase' || st.state === 'lose' || st.state === 'near' ? cam : null);
      if (!st.moving) c.setSpeed(0); else c.setSpeed(null);
      c.update(dt);
      // a doorway is lower than she is (P74): from 2.6 m before it she folds at the waist and the neck and comes through bent double, her face up
      const k = duckAt(root, S, st.pos, st.floorY || 0), B = c.bones;
      if (B && B.waist && k > 0) { B.waist.rotation.x += 1.3 * k; B.chest.rotation.x += 0.42 * k; B.neck.rotation.x -= 0.3 * k; B.head.rotation.x -= 0.35 * k; B.base.position.y = -0.1 * k; B.shL.rotation.x -= 1.6 * k; B.shR.rotation.x -= 1.75 * k; }
      else if (B && B.base) B.base.position.y = 0;
      h.dress.scale.y = (HEIGHT / 1.66) * (1 - 0.2 * k); h.haze.scale.y = 1 - 0.4 * k; if (S.hair === undefined) S.hair = root.getObjectByName('hair') || null; if (S.hair) S.hair.rotation.x = -0.75 * k;   // the hair and the arms hang straight down
      if (c.bones && c.bones.head) c.bones.head.rotation.z += Math.sin(S.t * 0.9) * 0.12 + (st.state === 'chase' ? 0.22 : 0.06);
    },
    respawn() {},
    dispose() { root.removeFromParent(); },
  };
}

