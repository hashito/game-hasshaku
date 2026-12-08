// P47 / P48 (standard 1.28.0, 夜勤明けの街 play test 2026-11-22: 「空中にものが浮いています（ラジオや紙）」「モノの大きさがおかしい場合があります。
// 自分の体のサイズに合わせてサイズを考え直してください」). Page code for tools/check-playtest.mjs (and a game's own probes).
//
// restSource(): every placed thing rests on something. A "placed thing" is a top-level object of the world (a child of the world group or
//   the scene: a prop, a dot part, a pickup, a station's look) that is drawn, smaller than 3 m in two directions (not the room shell), and
//   whose bottom is above its floor by more than 3 cm. It rests when, from 5 points of its underside (the middle and four corners at 30 %),
//   one ray down meets another drawn thing within `gap` (4 cm); or it is a wall thing (thin: 15 cm or less front to back, or
//   userData.wall / hangs) with a wall or another thing within `gap` behind it; or it hangs from the ceiling (something within `gap` above).
//   A thick thing standing against a wall in the air (a radio at 1 m with no shelf under it) does not rest: that was the floating radio.
//   -> [{ name, at: [x, y, z], size: [x, y, z], above: m | null (the gap to what is under it; null = nothing within 2.5 m), against }]
//   userData.hangs / floats = true on an object (or a parent) leaves it out (a lamp on a wire, a bird, a helicopter in the air).
//   1.39.10: an object a game hides only for distance (userData.culled = true while hidden) still counts as there (a desk far away still holds its papers).
//   1.39.9: so does a wall's lintel over a door gap (userData.lintel, js/world-from-plan.js): with a sliding door open there is nothing under it.
//   1.29.2 (鏡屋): a thing in the player's hands is left out too - userData.held, or within 0.7 m of the camera (the camera the player
//   carries hung in the scene at hip height was reported floating 1.1 m over the floor).
//
// sizeSource(rules): things of a known kind have a believable size for a body with eyes at 1.6 m. Each rule is
//   [regex on the object's name (or "prop:" + the plan furniture kind for prop:<id>), measure, min, max] with measure 'h' (height), 'top'
//   (the height of its top above its floor), 'surf' (its working surface: the median of nine rays down onto it, so a monitor on a desk or a
//   bed's headboard does not count), 'len' (the longest side across the floor) or 'max' (the longest side).
//   The default rules (SIZE_RULES) cover doors, desks, counters, tables, shelves, beds, lockers, cars, crates, phones, radios, papers,
//   medkits and guns; a game passes its own names with extraRules. Also the eye height (ctx.eyeY - floor) against 1.5-1.72 m and the door
//   height (the kit's door boxes) against 1.9-2.25 m.  -> [{ name, kind, measure, value, min, max, at }]
export const SHELL = '^(wall|floor|ceil|door|doorlook|stair|lamp|lamppool|world|hidelook|frame:|house-frame|kg-frame|kg-ceiling|dot-night-sky|dot-lamp-pool|dot-road-paint|dot-helipad|dot-goal|dot-near|dot-floor|dot-street-lamp|zombie|person|npc|gf-|plan-|room-mark|mark|guide)';

export function restSource(o = {}) {
  const shell = o.shell || SHELL, gap = o.gap ?? 0.04, thin = o.thin ?? 0.15;
  return `(() => {
    const g = window.__game, T = g && (g.THREE || window.THREE); if (!g || !T) return { error: 'no game' };
    const W = g.world, SH = new RegExp(${JSON.stringify(shell)}), GAP = ${gap}, THIN = ${thin};
    g.scene.updateMatrixWorld(true);
    const shown = (o) => { for (let q = o; q; q = q.parent) if (q.visible === false && !(q.userData && q.userData.culled)) return false; return true; };   // 1.39.10: hidden only for distance (userData.culled) is still there
    const drawn = (m) => { const mt = [].concat(m.material || [])[0]; return !!mt && mt.visible !== false && mt.colorWrite !== false && !(mt.transparent && mt.opacity < 0.05); };
    const flag = (o, k) => { for (let q = o; q; q = q.parent) if (q.userData && q.userData[k]) return true; return false; };
    // everything drawn (the targets of the rays), with its top-level object
    const all = [];
    const topOf = (o) => { let q = o; while (q.parent && q.parent !== W.group && q.parent !== g.scene) q = q.parent; return q; };
    g.scene.traverse((m) => { if ((m.isMesh || m.isInstancedMesh) && shown(m) && drawn(m) && !/^(zombie|person|npc)/.test(topOf(m).name || '')) all.push(m); });
    const floorYs = [...new Set(((g.data.plan && g.data.plan.rooms) || []).map((r) => (W.floorY ? W.floorY(r.floor || 0) : 0)))].sort((a, b) => a - b); if (!floorYs.length) floorYs.push(0);
    const floorUnder = (y) => { let f = floorYs[0]; for (const v of floorYs) if (v <= y + 0.05) f = v; return f; };
    const tops = new Map(); for (const m of all) { const t = topOf(m); if (!tops.has(t)) tops.set(t, []); tops.get(t).push(m); }
    const rc = new T.Raycaster(), out = [];
    const hitDist = (from, dir, far, own) => { rc.set(from, dir); rc.far = far; const hs = rc.intersectObjects(cands, false); for (const h of hs) if (!own.has(h.object)) return h.distance; return null; };
    let cands = all;
    for (const [t, ms] of tops) {
      const nm = t.name || ''; if (SH.test(nm) || flag(t, 'hangs') || flag(t, 'floats') || flag(t, 'lintel') || t.isLight || t.isCamera) continue;
      const b = new T.Box3(); for (const m of ms) b.expandByObject(m); if (b.isEmpty()) continue;
      const s = b.getSize(new T.Vector3()); if ([s.x, s.y, s.z].filter((v) => v > 3).length >= 2 || Math.max(s.x, s.y, s.z) < 0.02) continue;
      if (flag(t, 'held') || (g.camera && b.distanceToPoint(g.camera.getWorldPosition(new T.Vector3())) < 0.7)) continue;   // in the hands (1.29.4)
      const fy = floorUnder(b.min.y); if (b.min.y - fy < 0.03) continue;
      const own = new Set(ms), c = b.getCenter(new T.Vector3());
      // the candidates near this thing only (a box round it, 2.5 m down), so the rays stay cheap
      const zone = new T.Box3(new T.Vector3(b.min.x - 0.3, b.min.y - 2.5, b.min.z - 0.3), new T.Vector3(b.max.x + 0.3, b.max.y + 0.3, b.max.z + 0.3));
      cands = all.filter((m) => !own.has(m) && new T.Box3().setFromObject(m).intersectsBox(zone));
      let under = null;
      for (const [fx, fz] of [[0, 0], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
        const d = hitDist(new T.Vector3(c.x + fx * s.x, b.min.y + 0.01, c.z + fz * s.z), new T.Vector3(0, -1, 0), 2.5, own);
        if (d != null) under = under == null ? d - 0.01 : Math.min(under, d - 0.01);
      }
      if (under != null && under <= GAP) continue;
      if (b.min.y - fy - 0.01 <= GAP && under == null) continue;
      // a wall thing: thin from front to back, or flagged
      const wallish = Math.min(s.x, s.z) <= THIN || flag(t, 'wall');
      let against = null;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const half = dx ? s.x / 2 : s.z / 2, d = hitDist(c.clone(), new T.Vector3(dx, 0, dz), half + GAP + 0.01, own); if (d != null && d <= half + GAP + 0.01) { against = (dx ? (dx > 0 ? '+x' : '-x') : (dz > 0 ? '+z' : '-z')); break; } }
      if (against && wallish) continue;
      const above = hitDist(new T.Vector3(c.x, b.max.y - 0.01, c.z), new T.Vector3(0, 1, 0), GAP + 0.02, own); if (above != null) continue;   // hangs from the ceiling
      out.push({ name: nm || (ms[0].name || ms[0].geometry.type), at: [c.x, b.min.y, c.z].map((v) => +v.toFixed(2)), size: [s.x, s.y, s.z].map((v) => +v.toFixed(2)), above: under == null ? null : +(under).toFixed(2), floorGap: +(b.min.y - fy).toFixed(2), against });
    }
    return out;
  })()`;
}

// [regex, measure, min, max]: real sizes for a body with eyes at 1.6 m (a 1.7 m adult). Names: plan furniture kinds, kit props, the dot parts.
export const SIZE_RULES = [
  ['desk|steel-?desk', 'surf', 0.72, 0.8],   // 1.39.2 (水無瀬病院 第 5 回 #2 「机が他のオブジェクトに比べて小さく感じる」): at least 0.72 m and 1.5 m long
  ['desk|steel-?desk', 'len', 1.5, 1.9],
  ['chair|office-?chair|pipe-?chair', 'h', 0.8, 1.15],
  ['counter', 'surf', 0.82, 1.05],
  ['table', 'surf', 0.4, 0.8],
  ['shelf|shop-shelf|bookshelf', 'h', 1.1, 2.3],
  ['bed', 'len', 1.8, 2.25],
  ['bed', 'surf', 0.38, 0.75],
  ['locker|filing-?cabinet', 'h', 1.0, 2.1],
  ['car|car-[a-z-]+|police-car', 'len', 3.6, 5.4],
  ['car|car-[a-z-]+|police-car', 'h', 1.25, 1.95],
  ['ambulance', 'len', 4.5, 6.5],
  ['bus|bus-side', 'len', 8, 12.5],
  ['crate|cardboard-?box', 'max', 0.3, 1.3],
  ['vending|vending-?machine', 'h', 1.6, 2.0],
  ['fridge', 'h', 1.4, 2.0],
  ['bench|sofa', 'h', 0.38, 1.0],
  ['wheelchair', 'h', 0.8, 1.1],
  ['gurney', 'len', 1.7, 2.2],
  ['street-lamp', 'h', 3.5, 8],
  ['phone|telephone', 'max', 0.08, 0.3],
  ['radio', 'max', 0.15, 0.5],
  ['paper|doc|note|memo|letter', 'max', 0.12, 0.45],
  ['medkit|aidkit|first-?aid', 'max', 0.18, 0.5],
  ['pistol|handgun', 'max', 0.14, 0.32],
  ['shotgun|rifle', 'max', 0.85, 1.35],
  ['ammo|ammo-[a-z0-9]+', 'max', 0.05, 0.3],
  ['toolbox', 'max', 0.3, 0.7],
  ['crash-cart', 'h', 0.8, 1.2],
  ['safe', 'h', 0.3, 1.6],
].map(([k, m, a, b]) => ['(^|[:/])(' + k + ')(?![A-Za-z0-9_-])', m, a, b]);   // the whole kind after "prop:" / "dot-stack:" ...: "rifle" is not "ammo-rifle", "shelf" not "collapsed-shelf"

export function sizeSource(o = {}) {
  const rules = [...(o.extraRules || []), ...(o.rules || SIZE_RULES)];
  return `(() => {
    const g = window.__game, T = g && (g.THREE || window.THREE); if (!g || !T) return { error: 'no game' };
    const W = g.world, RULES = ${JSON.stringify(rules)}.map(([r, m, a, b]) => [new RegExp(r, 'i'), m, a, b]);
    g.scene.updateMatrixWorld(true);
    const shown = (o) => { for (let q = o; q; q = q.parent) if (q.visible === false) return false; return true; };
    const drawn = (m) => { const mt = [].concat(m.material || [])[0]; return !!mt && mt.visible !== false && mt.colorWrite !== false; };
    const kinds = new Map(((g.data.plan && g.data.plan.furniture) || []).map((f) => ['prop:' + f.id, f.kind]));
    const floorYs = [...new Set(((g.data.plan && g.data.plan.rooms) || []).map((r) => (W.floorY ? W.floorY(r.floor || 0) : 0)))].sort((a, b) => a - b); if (!floorYs.length) floorYs.push(0);
    const floorUnder = (y) => { let f = floorYs[0]; for (const v of floorYs) if (v <= y + 0.05) f = v; return f; };
    const out = [], seen = new Set();
    // surf: the working surface - the median height of nine rays down onto the thing itself (a monitor on a desk, a bed's headboard do not count)
    const rc = new T.Raycaster(), surf = (o, b) => { const s = b.getSize(new T.Vector3()), hs = [], ms = []; o.traverse((m) => { if (m.isMesh && shown(m) && drawn(m)) ms.push(m); });
      for (const fx of [0.2, 0.5, 0.8]) for (const fz of [0.2, 0.5, 0.8]) { rc.set(new T.Vector3(b.min.x + s.x * fx, b.max.y + 0.1, b.min.z + s.z * fz), new T.Vector3(0, -1, 0)); rc.far = s.y + 0.2; const h = rc.intersectObjects(ms, false)[0]; if (h) hs.push(h.point.y); }
      hs.sort((a, c) => a - c); return hs.length ? hs[Math.floor(hs.length / 2)] - floorUnder(b.min.y) : b.max.y - floorUnder(b.min.y); };
    // 1.41.2 (出口はこちらです P48: an A4 sheet at 1.35x turned 0.25 rad measured 0.46 m by its world box): len / max measure the thing's own
    // footprint - the smallest box round its corners over the yaw angles - so a thing set at an angle is not read as longer than it is
    const turned = (o) => { const pts = []; o.traverse((m) => { if ((m.isMesh || m.isInstancedMesh) && shown(m) && drawn(m) && m.geometry) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const gb = m.geometry.boundingBox; for (let i = 0; i < 8; i++) pts.push(new T.Vector3(i & 1 ? gb.max.x : gb.min.x, i & 2 ? gb.max.y : gb.min.y, i & 4 ? gb.max.z : gb.min.z).applyMatrix4(m.matrixWorld)); } });
      let best = null; for (let a = 0; a < 90; a += 3) { const c = Math.cos(a * Math.PI / 180), sn = Math.sin(a * Math.PI / 180); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of pts) { const u = p.x * c + p.z * sn, v = -p.x * sn + p.z * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v); } const r = [x1 - x0, z1 - z0]; if (!best || r[0] * r[1] < best[0] * best[1]) best = r; } return best; };
    const measure = (b, m, o) => { const s = b.getSize(new T.Vector3()); if (m === 'len' || m === 'max') { const f = (o && o.children && o.children.length < 400 && turned(o)) || [s.x, s.z]; return m === 'len' ? Math.max(f[0], f[1]) : Math.max(f[0], s.y, f[1]); } return m === 'h' ? s.y : m === 'top' ? b.max.y - floorUnder(b.min.y) : m === 'surf' ? surf(o, b) : Math.max(s.x, s.y, s.z); };
    const check = (o, label) => {
      if (seen.has(o) || !shown(o)) return; seen.add(o);
      const b = new T.Box3(); o.traverse((m) => { if ((m.isMesh || m.isInstancedMesh) && shown(m) && drawn(m)) b.expandByObject(m); }); if (b.isEmpty()) return;
      for (const [re, m, lo, hi] of RULES) { if (!re.test(label)) continue; const v = measure(b, m, o); if (v < lo - 0.005 || v > hi + 0.005) out.push({ name: o.name || label, kind: label, measure: m, value: +v.toFixed(2), min: lo, max: hi, at: b.getCenter(new T.Vector3()).toArray().map((x) => +x.toFixed(1)) }); }
    };
    // the dot parts and props name their kind (dot-stack:desk, dot-part:radio, prop:F_X -> the plan's kind, loot-model:pistol ...)
    W.group.traverse((o) => {
      const n = o.name || ''; if (!n || /^(wall|floor|ceil|door|stair|lamp)/.test(n)) return;
      const k = kinds.get(n); if (k) { check(o, 'prop:' + k); return; }
      if (/^(dot-stack|dot-part|loot-model|stlook|item|doc|prop|station)[:]/.test(n) && RULES.some(([re]) => re.test(n))) check(o, n);
    });
    // the body: eyes at 1.5-1.72 m; the doors 1.9-2.25 m
    if (g.eyeY) { const e = g.eyeY(0) - (W.floorY ? W.floorY(0) : 0); if (e < 1.5 || e > 1.72) out.push({ name: 'eye height', kind: 'body', measure: 'h', value: +e.toFixed(2), min: 1.5, max: 1.72, at: [] }); }
    const dh = new Set(); for (const [, d] of W.doors || new Map()) if (d.col && d.col.box) dh.add(+(d.col.box.max.y - d.col.box.min.y).toFixed(2));
    for (const h of dh) if (h < 1.9 || h > 2.25) out.push({ name: 'door', kind: 'door', measure: 'h', value: h, min: 1.9, max: 2.25, at: [] });
    return out;
  })()`;
}

// contactSource() (P71, 1.42.0, 出口はこちらです 2026-11-29 #1 「キーボードやスープのカップが浮いている」): P47 asks a whole placed thing whether
//   one of five rays from its lowest point meets something within 4 cm - a station look with a keyboard past the desk's front edge, or a
//   group of two soup cups with one past the table's edge, passed, because the other part sat on the table. This asks every part of a
//   thing that stands on something (P47's rays meet a support under it, not a wall):
//   - feet: a part whose bottom is within 3 cm of the thing's lowest point touches what is under it (one of five rays within 1.5 cm,
//     its own thing's other parts count) - a cup past the table's edge looks down 0.7 m to the floor;
//   - hover: a part over another thing (not its own) with 1.5-8 cm of air between them - a monitor drawn 4 cm over the desk (not a lamp
//     or button under 3 cm, not a plate standing on its edge: those are held by the face they are on).
//   userData.hangs / floats / wall / held leave a thing out (as P47).  -> [{ name, part, at, gap, under, why: 'feet' | 'hover' }]
export function contactSource(o = {}) {
  const shell = o.shell || SHELL, gap = o.gap ?? 0.04, touch = o.touch ?? 0.015, hover = o.hover ?? 0.08;
  return `(() => {
    const g = window.__game, T = g && (g.THREE || window.THREE); if (!g || !T) return { error: 'no game' };
    const W = g.world, SH = new RegExp(${JSON.stringify(shell)}), GAP = ${gap}, TOUCH = ${touch}, HOVER = ${hover};
    g.scene.updateMatrixWorld(true);
    const shown = (o) => { for (let q = o; q; q = q.parent) if (q.visible === false && !(q.userData && q.userData.culled)) return false; return true; };
    const drawn = (m) => { const mt = [].concat(m.material || [])[0]; return !!mt && mt.visible !== false && mt.colorWrite !== false && !(mt.transparent && mt.opacity < 0.05); };
    const flag = (o, k) => { for (let q = o; q; q = q.parent) if (q.userData && q.userData[k]) return true; return false; };
    const topOf = (o) => { let q = o; while (q.parent && q.parent !== W.group && q.parent !== g.scene) q = q.parent; return q; };
    const all = []; g.scene.traverse((m) => { if ((m.isMesh || m.isInstancedMesh) && shown(m) && drawn(m) && !/^(zombie|person|npc)/.test(topOf(m).name || '')) all.push(m); });
    const floorYs = [...new Set(((g.data.plan && g.data.plan.rooms) || []).map((r) => (W.floorY ? W.floorY(r.floor || 0) : 0)))].sort((a, b) => a - b); if (!floorYs.length) floorYs.push(0);
    const floorUnder = (y) => { let f = floorYs[0]; for (const v of floorYs) if (v <= y + 0.05) f = v; return f; };
    const tops = new Map(); for (const m of all) { const t = topOf(m); if (!tops.has(t)) tops.set(t, []); tops.get(t).push(m); }
    const rc = new T.Raycaster(), out = [], down = new T.Vector3(0, -1, 0); rc.layers.enableAll();   // 1.43.3: moving parts (drawers: userData.dynamic) live on layer 1 - a layer-0 ray passed through a drawer's tray to the case under it
    const first = (from, far, cands, skip) => { rc.set(from, down); rc.far = far; for (const h of rc.intersectObjects(cands, false)) if (h.object !== skip) return h; return null; };
    const label = (m) => { const a = []; for (let q = m; q && q !== g.scene && q !== W.group; q = q.parent) a.push(q.name || q.geometry?.type || '?'); return a.reverse().join('/'); };
    for (const [t, ms] of tops) {
      const nm = t.name || ''; if (SH.test(nm) || ['hangs', 'floats', 'lintel', 'wall', 'held'].some((k) => flag(t, k)) || t.isLight || t.isCamera) continue;
      const b = new T.Box3(); for (const m of ms) b.expandByObject(m); if (b.isEmpty()) continue;
      const s = b.getSize(new T.Vector3()); if ([s.x, s.y, s.z].filter((v) => v > 3).length >= 2 || Math.max(s.x, s.z) > 2.5) continue;
      if (g.camera && b.distanceToPoint(g.camera.getWorldPosition(new T.Vector3())) < 0.7) continue;
      const fy = floorUnder(b.min.y); if (b.min.y - fy < 0.03) continue;   // on the floor: P47 / the floor itself
      const own = new Set(ms), zone = new T.Box3(new T.Vector3(b.min.x - 0.3, b.min.y - 2, b.min.z - 0.3), new T.Vector3(b.max.x + 0.3, b.max.y + 0.1, b.max.z + 0.3));
      const cands = all.filter((m) => own.has(m) || new T.Box3().setFromObject(m).intersectsBox(zone)), others = cands.filter((m) => !own.has(m));
      // does the thing stand on something (P47's rays from its lowest point meet a support within 4 cm)?
      let stands = false; const c = b.getCenter(new T.Vector3());
      for (const [fx, fz] of [[0, 0], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) { const h = first(new T.Vector3(c.x + fx * s.x, b.min.y + 0.01, c.z + fz * s.z), 2, others, null); if (h && h.distance - 0.01 <= GAP) { stands = true; break; } }
      if (!stands) continue;
      for (const m of ms) {
        const mb = new T.Box3().setFromObject(m), ms3 = mb.getSize(new T.Vector3()); if (Math.max(ms3.x, ms3.z) < 0.01 || (Math.min(ms3.x, ms3.z) < 0.005 && ms3.y > 0.02)) continue;   // a face standing up (a panel's front) is held by its side
        const mc = mb.getCenter(new T.Vector3()), at = [mc.x, mb.min.y, mc.z].map((v) => +v.toFixed(2));
        if (mb.min.y - b.min.y <= 0.03) {   // a foot
          let best = null; for (const [fx, fz] of [[0, 0], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) { const h = first(new T.Vector3(mc.x + fx * ms3.x, mb.min.y + 0.005, mc.z + fz * ms3.z), 2, cands, m); if (h) best = best == null ? h.distance - 0.005 : Math.min(best, h.distance - 0.005); }
          if (best == null || best > TOUCH) out.push({ name: nm, part: label(m), at, gap: best == null ? null : +best.toFixed(3), why: 'feet' });
          continue;
        }
        if (Math.max(ms3.x, ms3.z) < 0.03 || (Math.min(ms3.x, ms3.z) <= 0.03 && ms3.y > 2 * Math.min(ms3.x, ms3.z))) continue;   // a lamp, a button, a front plate: held by the face it is on
        const h = first(new T.Vector3(mc.x, mb.min.y + 0.005, mc.z), HOVER + 0.01, cands, m);
        if (h && !own.has(h.object) && h.distance - 0.005 > TOUCH && h.distance - 0.005 <= HOVER) out.push({ name: nm, part: label(m), at, gap: +(h.distance - 0.005).toFixed(3), under: label(h.object), why: 'hover' });
      }
    }
    return out;
  })()`;
}

// strayWallSource() (P72, 1.42.0, 出口はこちらです 2026-11-29 #2 「最初の入口の枠がずれている」): a wall piece a game cut from a room's wall (an
//   opening made later: the jambs and lintel of the exit) was built from a matrix not yet set - it stood at the world origin, in the first
//   opening. Every drawn mesh named wall:... lies along a wall line of some room of the plan (within 0.25 m across, inside its length).
//   -> [{ name, at: [x, y, z], size }]
export function strayWallSource() {
  return `(() => {
    const g = window.__game, T = g && (g.THREE || window.THREE); if (!g || !T) return { error: 'no game' };
    g.scene.updateMatrixWorld(true);
    const rooms = (g.data.plan && g.data.plan.rooms) || [], out = [], E = 0.25;
    const shown = (o) => { for (let q = o; q; q = q.parent) if (q.visible === false) return false; return true; };
    const onLine = (b) => rooms.some((r) => { const x0 = r.x, x1 = r.x + r.w, z0 = r.z, z1 = r.z + r.d, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
      const alongZ = b.min.z >= z0 - E && b.max.z <= z1 + E, alongX = b.min.x >= x0 - E && b.max.x <= x1 + E;
      return (alongZ && (Math.abs(cx - x0) <= E || Math.abs(cx - x1) <= E)) || (alongX && (Math.abs(cz - z0) <= E || Math.abs(cz - z1) <= E)); });
    g.scene.traverse((m) => { if (!m.isMesh || !/^wall:/.test(m.name || '') || !shown(m)) return; const mt = [].concat(m.material || [])[0]; if (!mt || mt.visible === false) return;
      const b = new T.Box3().setFromObject(m); if (b.isEmpty() || onLine(b)) return; const s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3());
      out.push({ name: m.name, at: c.toArray().map((v) => +v.toFixed(2)), size: s.toArray().map((v) => +v.toFixed(2)) }); });
    return out;
  })()`;
}

// P74 (1.44.0, 出口はこちらです 2026-11-29 (1.6.0) #2 「モンスターの頭が出入り口に引っかかることがある」): every monster walks through every
// doorway (each wall lintel the plan built over a door or an opening: userData.lintel) through its own look.update, as when it chases, and no
// part of it under the lintel may reach the lintel's bottom (a head or a hat through the wall over the door). The look ducks (bends, tilts its
// head, bends its knees) or is short enough. plan.checks.headroomIgnore: [monster ids] skips a monster that is meant to pass through walls.
//   -> [{ monster, lintel: { room, edge, at }, over }]
export function headroomSource() {
  return `(async () => {
    const g = window.__game, T = g && (g.THREE || window.THREE); if (!g || !T) return { error: 'no game' };
    const list = (g.monsters && g.monsters.list) || []; if (!list.length) return [];
    const skip = ((g.data.plan && g.data.plan.checks && g.data.plan.checks.headroomIgnore) || []);
    g.scene.updateMatrixWorld(true);
    const lintels = []; g.scene.traverse((m) => { if (m.isMesh && m.userData && m.userData.lintel) lintels.push(m); });
    const out = [], cam = g.camera.position.clone(), fh = (g.world && g.world.floorH) || 3.4;
    const partBox = (m) => { if (m.isSkinnedMesh) { m.boundingBox = null; m.computeBoundingBox(); } return new T.Box3().setFromObject(m); };
    for (const M of list) {
      if (!M.look || !M.look.update || skip.includes(M.def.id)) continue;
      const root = M.look.root, keep = { p: root.position.clone(), r: root.rotation.y, v: root.visible };
      for (const L of lintels) {
        const b = new T.Box3().setFromObject(L), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3());
        const alongX = s.x < s.z, y0 = Math.floor((b.min.y + 0.01) / fh) * fh, floor = Math.round(y0 / fh), yaw = alongX ? Math.PI / 2 : 0;
        const fp = b.clone().expandByScalar(0.01); let worst = 0;
        root.rotation.y = yaw;
        for (let k = -1.6; k <= 1.6001; k += 0.08) {
          const pos = { x: c.x + (alongX ? k : 0), z: c.z + (alongX ? 0 : k), floor };
          try { M.look.update(0.05, { visible: true, state: 'chase', pos, yaw, moving: true, speed: 1.6, floorY: y0, dist: 5 }, cam); } catch (e) { return { error: 'look.update: ' + e.message }; }
          root.updateMatrixWorld(true);
          root.traverse((m) => { if (!m.isMesh || m.isSprite || m.name === 'blob' || m.visible === false) return; const q = partBox(m); if (q.isEmpty()) return;
            if (q.max.x < fp.min.x || q.min.x > fp.max.x || q.max.z < fp.min.z || q.min.z > fp.max.z) return;
            const over = q.max.y - b.min.y; if (over > worst) worst = over; });
        }
        if (worst > 0.005) out.push({ monster: M.def.id, lintel: { ...L.userData.lintel, at: [+c.x.toFixed(2), +c.z.toFixed(2)], bottom: +b.min.y.toFixed(2) }, over: +worst.toFixed(3) });
      }
      root.position.copy(keep.p); root.rotation.y = keep.r; root.visible = keep.v;
    }
    return out;
  })()`;
}
