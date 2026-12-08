// What 1.7.0 added to the night (director pass 2026-12): the thing you take from the long chest (a bell, a bag of salt, a watch), the questions
// the grandfather and Ｋさん answer while you get the room ready, the sweet for the stone by the shrine, the call from 「母」 on the front road,
// and the way along the stream: Ｋさん says not one word there, so her voice from the reeds is not hers. story.js owns the stages and calls this.
//   const X = createExtras({ ctx, st, T, snd, V, say, voice, talk, lvl, done });  X.update(dt);  X.keep === 'bell' | 'salt' | 'watch' | null
import * as THREE from 'three';

export const KEEP_ITEMS = { bell: 'I_BELL', salt: 'I_CHARM', watch: 'I_WATCH' };
export const REEDS = { x: -24.75, z0: -15.0, z1: -12.4 };           // the opening in the reeds: past this line she is there
/** how far she notices you (× her sight): running is heard, walking is quiet, the stream covers both. Pure: test/extras.test.mjs */
export const footNoise = ({ running, moving, water }) => (water ? (running ? 0.7 : 0.5) : running ? 1.45 : moving ? 0.85 : 0.75);
export const inStream = (s, p) => !!s && p.x > s.x0 - 0.1 && p.x < s.x1 + 0.1 && p.z > s.z0 && p.z < s.z1;
/** seconds between two strokes of the bell when she is d metres away (null = silent) */
export const bellEvery = (d) => (d > 15 ? null : 0.35 + (d / 15) * 1.9);

export function createExtras(h) {
  const { ctx, st, T, snd, V, say, voice, talk, lvl, done } = h;
  let lookStone = null;
  const inter = {};                       // the things of this module the player can use: name -> mesh (visible = usable)
  const mk = (name, kind, x, y, z, s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...s), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); m.name = `${kind}:${name}`; m.userData.interact = { kind, id: name }; m.visible = false; ctx.world.group.add(m); ctx.world.interactables.push(m); inter[name] = m; return m; };
  const fitTo = (m, p) => { m.position.set(p.x, 1.15, p.z); };
  mk('grandpa', 'hk-ask', -6.4, 1.15, 16.6, [0.7, 1.5, 0.7]);
  mk('k', 'hk-ask', -10.6, 1.15, 15, [0.7, 1.5, 0.7]);
  mk('stone', 'hk-stone', 7.55, 0.85, -9.25, [1.5, 1.7, 1.5]);   // around the whole stone while the sweet is in the pocket; afterwards the stone is read as before
  mk('jizo', 'hk-jizo', -21.55, 0.5, -17.6, [0.9, 0.9, 0.9]);
  const has = (id) => ctx.state.inv.includes(id);
  const drop = (id) => { const i = ctx.state.inv.indexOf(id); if (i >= 0) ctx.state.inv.splice(i, 1); };
  const X = { inter };
  Object.defineProperty(X, 'keep', { get: () => (st.saltUsed ? null : Object.keys(KEEP_ITEMS).find((k) => has(KEEP_ITEMS[k])) || null) });
  const monster = () => ctx.monsters && ctx.monsters.list[0];
  const sendAway = (sec, room = 'O_SHRINE') => { const m = monster(); if (!m || !m.spawned) return; const r = ctx.data.plan.rooms.find((q) => q.id === room); m.ai.spawnAt({ x: r.x + r.w / 2, z: r.z + r.d / 2, floor: 0 }, 'idle'); m.ai.blockNotice = sec; };
  X.sendAway = sendAway;

  // ---- 支度のあいだ、二人に聞く. Each question once; what is left is listed again
  X.ask = async (who) => {
    const A = T.ask[who], left = A.topics.filter((t) => !st.asked.includes(t.id));
    if (!left.length) return ctx.answer(T.ask_done[who]);
    const v = await ctx.choose({ who: A.who, title: A.who, text: A.text, options: [...left.map((t) => ({ id: t.id, label: t.label })), { id: 'back', label: '支度に戻る', primary: true }] });
    const t = left.find((q) => q.id === v); if (!t) return undefined;
    st.asked.push(t.id); await talk(T[t.talk], { title: A.who });
    return undefined;
  };

  // ---- 長持: one of three
  X.chest = async () => {
    const c = T.chest, K = V.parts.chest; K.want = 1; snd.scrape({ vol: 0.2, pan: 0.2 });
    const v = await ctx.choose({ title: c.title, who: '', text: c.text, img: c.img, options: [...c.options, { id: 'back', label: c.back, primary: true }] });
    const pick = ctx.qa && !KEEP_ITEMS[v] ? 'bell' : v;     // ?qa: the primary option would be 「まだ選ばない」
    if (!KEEP_ITEMS[pick]) { K.want = 0; return false; }
    for (const [k, id] of Object.entries(KEEP_ITEMS)) if (k !== pick) ctx.removePickup('item', id);
    ctx.useInteract({ kind: 'item', id: KEEP_ITEMS[pick] });
    setTimeout(() => { K.want = 0; snd.knock({ n: 1, vol: 0.18, pan: 0.1 }); }, 1200);
    return true;
  };

  // ---- the bag of salt: a death that does not happen, once. Returns true when it was spent (story.js asks before every death)
  X.spend = (reason) => {
    if (!has('I_CHARM') || st.saltUsed || lvl() < 2) return false;
    st.saltUsed = true; drop('I_CHARM'); snd.sting(); snd.salt(); ctx.fx && ctx.fx.spook && ctx.fx.spook(1);
    const el = document.getElementById('hk-jump'); if (el && !ctx.calm) { el.hidden = false; setTimeout(() => { el.hidden = true; }, 650); }
    ctx.answer(T.saved, 6);
    if (reason === 'monster') sendAway(9);
    if (reason === 'reeds') { ctx.setFloor(0, { x: -21.2, z: -13.6, yaw: 0 }); st.reedsT = 4; }
    ctx.save();
    return true;
  };

  // ---- 社の石: the sweet. In the morning it is answered once, when she has seen you
  X.offer = () => { if (!has('I_CANDY')) return; drop('I_CANDY'); st.offered = true; V.parts.sweet.visible = true; snd.wrapper({ vol: 0.3 }); ctx.answer(T.stone.done, 6); ctx.save(); sync(); };
  ctx.bus.on('monster:seen', () => {
    if (lvl() !== 3 || !st.offered || st.helped) return;
    st.helped = true;
    setTimeout(() => { if (lvl() !== 3) return; snd.laugh({ vol: 0.35, pan: 0.6 }); const r = ctx.data.plan.rooms.find((q) => q.id === 'O_SHRINE'); if (ctx.monsters.lure({ x: 8.6, z: -8.2 }, { block: 8, ignoreWithin: 0 }) || r) say(T.stone.help, 6); }, 1500);
  });

  // ---- the phone: it only rings where there is a signal, on the road in front of the house, and 「母」 does not phone
  X.phone = async () => {
    if (st.phone) return; st.phone = 'ringing'; const c = T.phone;
    snd.ring(true); say(c.ring, 3);
    await new Promise((r) => setTimeout(r, ctx.qa ? 10 : 2200));
    const v = await ctx.choose({ who: c.who, title: c.who, text: c.text, img: 'assets/photos/ph-phone-call.webp', options: [{ id: 'open', label: c.open }, { id: 'keep', label: c.keep, primary: true }] });
    snd.ring(false); st.phone = v === 'open' ? 'answered' : 'off';
    if (v !== 'open') { ctx.answer(c.kept, 5.5); return; }
    await talk(T.phone_call, { title: '電話' });
    snd.po({ vol: 0.8, pan: 0.7 });
    if (ctx.monsters && lvl() === 3) { const p = ctx.camera.position; ctx.monsters.place(undefined, { x: 11, z: Math.min(14, p.z + 9) }, 'idle'); ctx.monsters.chase(); }   // it heard where you are
  };

  // ---- 沢
  X.jizo = async () => { if (st.jizo) return; st.jizo = true; snd.scrape({ vol: 0.5, pan: 0 }); ctx.sound && ctx.sound('thud'); sync(); say(T.jizo.done, 8); setTimeout(() => { if (lvl() === 3) { say(T.jizo.quiet, 4); sendAway(14); } }, 3500); ctx.save(); };
  const inReeds = (p) => p.x < REEDS.x && p.z > REEDS.z0 - 0.2 && p.z < REEDS.z1 + 0.2;
  function updateSawa(dt, p) {
    const sawa = ctx.state.room === 'O_SAWA';
    st.reedsT = Math.max(0, (st.reedsT || 0) - dt);
    if (!sawa) { if (st.sawaIn && ctx.state.room === 'O_SHOPBACK' && !st.fired.includes('w2')) { st.fired.push('w2'); st.sawaIn = false; const L = T.sawa[2]; voice(L[1], L[2], 5); } return; }
    st.sawaIn = true;
    if (!st.sawaTold) { st.sawaTold = true; talk(T.sawa_late, { title: '裏の沢' }); return; }
    const call = (i) => { const id = `w${i}`; if (st.fired.includes(id) || st.jizo) return; st.fired.push(id); const L = T.sawa[i]; voice(L[1], L[2], 5); if (i === 0) { setTimeout(() => lvl() === 3 && say(T.sawa_think, 6), 2600); setTimeout(() => lvl() === 3 && say(T.sawa_behind, 6), 8000); } };
    if (p.z < -7.5) call(0);
    if (p.z < -14.5) call(1);
    if (!st.jizo && inReeds(p) && st.reedsT <= 0) { st.reedsT = 3; ctx.die('reeds'); }
  }

  // ---- 表の道: once the phone is off she crosses the road ahead, from the shop to the shrine. Standing still lets her go by; walking on, her eyes are open.
  // This is the first time she is seen in the morning (the kit's scripted encounter came from the shrine at 1 m/s, and a player who simply walked on never
  // saw her). With the phone answered she is behind you already, and the stream has its own voice
  let crossT = 0;
  function updateCross(dt, p) {
    const m = monster(); if (!m || !ctx.monsters) return;
    if (!st.fired.includes('x0')) {
      if (st.phone !== 'off' || Math.abs(p.x - 0.5) > 4.5 || p.z > 3.6 || p.z < -5 || (ctx.fxState && ctx.fxState.chasing)) return;
      st.fired.push('x0'); ctx.monsters.place(undefined, { x: -7.2, z: -11.2 }, 'idle'); ctx.monsters.lure({ x: 11, z: -10.2 }, { block: 20, ignoreWithin: 0 });
      snd.po({ vol: 0.35, pan: -0.3 }); crossT = 0; setTimeout(() => lvl() === 3 && say(T.cross.ahead, 6, { urgent: true }), 900); return;
    }
    if (st.fired.includes('x1')) return;
    crossT += dt; if (p.z < -2.6) m.ai.blockNotice = 0;   // walked on
    if (m.ai.state === 'chase') { st.fired.push('x1'); return; }
    if (m.ai.pos.x > 5 || crossT > 22) { st.fired.push('x1'); if (p.z > m.ai.pos.z) say(T.cross.gone, 6, { urgent: true }); }
  }

  // ---- the bell: it has no clapper; it rings when she is near (in the night with each thing at the door, in the van just before each thing at the glass)
  let bellT = 0;
  X.bell = (vol = 0.35) => { if (X.keep !== 'bell') return; snd.bell({ vol }); if (!st.bellSaid) { st.bellSaid = true; say(T.bell_near, 3.5); } };
  function updateBell(dt) {
    if (X.keep !== 'bell' || lvl() !== 3) return;
    const m = monster(); let d = m && m.ai.active && m.spawned ? Math.hypot(m.ai.pos.x - ctx.camera.position.x, m.ai.pos.z - ctx.camera.position.z) : 99;
    if (m && m.near) d = Math.hypot(m.near.pos.x - ctx.camera.position.x, m.near.pos.z - ctx.camera.position.z);
    if (ctx.state.room === 'O_SAWA' && !st.jizo) d = Math.min(d, Math.hypot(-25.6 - ctx.camera.position.x, -13.7 - ctx.camera.position.z) + 3);   // the reeds
    const every = bellEvery(d); if (every == null) { bellT = 0; return; }
    if ((bellT -= dt) <= 0) { bellT = every; X.bell(0.16 + 0.3 * (1 - d / 15)); }
  }

  // who can be asked, what can be used: by stage
  const sync = X.sync = () => {
    const i = lvl(), prep = i === 1;
    for (const k of ['grandpa', 'k']) { inter[k].visible = prep; fitTo(inter[k], V.people[k === 'k' ? 'k' : 'grandpa'].root.position); }
    inter.stone.visible = has('I_CANDY') && (i === 0 || i === 3) && !st.offered;
    { const m = lookStone ||= ctx.world.interactables.find((o) => o.userData.interact && o.userData.interact.kind === 'look' && o.userData.interact.id === 'TH_STONE'); if (m) { const k = ctx.world.interactables.indexOf(m); if (inter.stone.visible && k >= 0) ctx.world.interactables.splice(k, 1); else if (!inter.stone.visible && k < 0) ctx.world.interactables.push(m); } }   // one thing to do at the stone at a time: the sweet first, then its words
    inter.jizo.visible = i === 3 && !st.jizo;
    V.parts.sweet.visible = !!st.offered; V.parts.westJizo.set(st.jizo ? 1 : 0);
    const took = done('T_KEEP'); for (const [k, g] of Object.entries(V.parts.chest.lay)) g.visible = !took || (!has(KEEP_ITEMS[k]) && !(k === 'salt' && st.saltUsed));
    for (const id of Object.values(KEEP_ITEMS)) { const m = ctx.world.interactables.find((o) => o.userData.interact && o.userData.interact.kind === 'item' && o.userData.interact.id === id); if (m) { m.visible = false; if (took) ctx.removePickup('item', id); } }
  };
  ctx.bus.on('task:done', () => setTimeout(sync, 0));

  // she hears feet: the kit's visibility (how far she notices you) × the noise you make
  const vis0 = ctx.visibility; let last = null, moving = false;
  ctx.visibility = () => { const p = ctx.camera.position; return vis0() * footNoise({ running: moving && ctx.fp.running && ctx.fp.running(), moving, water: inStream(V.stream, p) }); };
  ctx.stepSurfaceOf = (room, p) => (p && inStream(V.stream, p) ? 'water' : null);

  let t = 0;
  X.update = (dt) => {
    t += dt; const p = ctx.camera.position;
    if (last) moving = Math.hypot(p.x - last.x, p.z - last.z) / Math.max(dt, 1e-3) > 0.4; last = { x: p.x, z: p.z };
    const C = V.parts.chest; if (C.k !== C.want) { C.k += Math.sign(C.want - C.k) * Math.min(Math.abs(C.want - C.k), dt * 1.8); C.lid.rotation.z = -C.k * 1.75; C.inBox.visible = C.k > 0.12; }
    const dS = V.stream ? Math.max(0, Math.abs(p.x + 23.6) - 1.2) + Math.max(0, p.z + 2) : 99;
    if (dS < 40 && V.stream) V.stream.flow(t);
    snd.stream(clampK(1 - dS / 22) * (ctx.data.plan.rooms.find((r) => r.id === ctx.state.room)?.kind === 'outdoor' ? 1 : 0.2));
    if (lvl() !== 3) return;
    if (st.morning && done('T_KEY')) { updateSawa(dt, p); updateCross(dt, p); }
    if (st.morning && done('T_KEY') && ctx.state.room === 'O_FRONT' && !st.phone && !(ctx.fxState && ctx.fxState.chasing)) X.phone();
    updateBell(dt);
  };
  const clampK = (v) => Math.max(0, Math.min(1, v));

  // ---- what each thing became (the ending's roll)
  X.epilogue = () => { const E = T.epilogue, r = []; const k = st.saltUsed ? 'salt_used' : X.keep === 'salt' ? 'salt_kept' : X.keep; if (E[k]) r.push(E[k]); if (st.offered) r.push(E.stone); if (st.jizo) r.push(E.jizo); r.push(E.after); return r; };
  return X;
}
