/* game-kit 4e22c015: js/flavor.js — edit in game-kit and run tools/kit-sync.js */
// Flavor lines (standard 1.10; feedback 2026-11-02 「フレーバーテキストを全体に追加するべき。『嫌な匂いがする』など、雰囲気を出す目的」):
// short thoughts that only set the mood - a smell, a sound, the cold, something out of place - said in the thought band when the player
// first enters a room, comes near a spot, or has walked a while in silence. They never carry a hint the game needs (that belongs in tasks
// and talk) and never interrupt: a line waits until the thought band is free and is dropped if the moment has passed.
// data/flavor.json (docs/flavor.md):
//   { "every": [45, 80],                       seconds of quiet play between idle lines (min, max)
//     "rooms":  { "ROOM_ID": [line, ...] },    the first visit to the room in each stage says one of these; idle lines also draw from here
//     "stages": { "L2": [line, ...] },         idle lines of that stage (anywhere)
//     "idle":   [line, ...],                   idle lines of any stage
//     "spots":  [{ "x", "z", "r": 2.5, "floor": 0, "text" | "lines": [..], "stage"?: "L2" | [..], "once"?: true }] }
//   line = "text" | { "text", "stage"?: "L2" | ["L2", "L3"] }
const pickStage = (l) => (typeof l === 'string' ? null : l.stage ? [].concat(l.stage) : null);
const textOf = (l) => (typeof l === 'string' ? l : l.text);
const inStage = (l, stage) => { const s = pickStage(l); return !s || s.includes(stage); };
// 1.39.5: the words of tools/cue-order.mjs (P58): a line that names a sound needs that sound 0.35-4 s before it
const SOUND_WORDS = /(音が|音を|音だ|音。|水音|鳴っ|鳴る|聞こえ|はねた|叩く|叩いた|きしむ|きしん|鼻歌|声がし|ノック|ぶつかる音|触れ合う)/;
const NOT_SOUND = /(聞こえない|音がしない|音もしない|無音)/;
export const flavorSoundy = (t) => SOUND_WORDS.test(t) && !NOT_SOUND.test(t);
// a js/step-sound.js NOISES name (or 'creak', an Audio method) that fits the words of the line; "sound" on the line chooses its own
export function flavorNoise(t) {
  const R = [[/床板|板が/, 'creakFloor'], [/鈴/, 'suzu'], [/鐘/, 'bell'], [/ノック|叩/, 'knock'], [/足音|踏|歩/, 'footsteps'], [/布|擦れ|衣/, 'cloth'], [/はね|跳ね|水/, 'splash'], [/滴|しずく|垂れ/, 'drip'],
    [/床板|板が/, 'creakFloor'], [/きし|軋/, 'creak'], [/戸|扉|襖|障子/, 'slide'], [/紙|かさ/, 'rustle'], [/落ち|倒れ|ぶつか/, 'thud'], [/声|呼|名前|囁|ささや/, 'whisper'], [/ガラス|硝子/, 'glass'], [/引っか|爪/, 'scratch'], [/トタン|金属|鉄/, 'rattle']];
  for (const [re, n] of R) if (re.test(t)) return n;
  return 'thud';
}

// the decisions, without the game (test/flavor.test.mjs): tick(dt, where) -> a line to say now, or null
export class FlavorPicker {
  constructor(data = {}, { rand = Math.random } = {}) {
    this.d = data; this.rand = rand;
    this.every = data.every || [45, 80];
    this.quiet = 0; this.next = this.span(); this.pending = null; this.seenRooms = new Set(); this.spotsDone = new Set(); this.recent = [];
  }
  span() { const [a, b] = this.every; return a + (b - a) * this.rand(); }
  // remember the stage change: rooms speak again on their first visit of the new stage
  stage(stage) { if (stage !== this.stageId) { this.stageId = stage; this.seenRooms.clear(); for (const k of [...this.spotsDone]) if (!k.startsWith('once:')) this.spotsDone.delete(k); } }
  pool(stage, room) {
    const d = this.d, all = [...((d.stages || {})[stage] || []), ...(((d.rooms || {})[room]) || []), ...(d.idle || [])];
    return all.filter((l) => inStage(l, stage)).map(textOf).filter(Boolean);
  }
  choose(list) {
    if (!list.length) return null;
    const fresh = list.filter((t) => !this.recent.includes(t)), from = fresh.length ? fresh : list;
    const t = from[Math.floor(this.rand() * from.length) % from.length];
    this.recent.push(t); while (this.recent.length > Math.max(1, Math.min(list.length - 1, Math.ceil(list.length * 0.7)))) this.recent.shift();   // never remember the whole pool, or nothing would be fresh
    return t;
  }
  // where: { stage, room, x, z, floor, busy (the thought band is in use), blocked (a window / a chase / a scene) }
  tick(dt, w) {
    this.stage(w.stage);
    if (w.blocked) { this.pending = null; return null; }
    // a room's first visit in this stage
    if (w.room && !this.seenRooms.has(w.room)) {
      this.seenRooms.add(w.room);
      const lines = (((this.d.rooms || {})[w.room]) || []).filter((l) => inStage(l, w.stage)).map(textOf);
      if (lines.length) this.pending = { text: this.choose(lines), room: w.room, ttl: 12 };
    }
    // a spot within reach
    for (const [i, s] of (this.d.spots || []).entries()) {
      const key = `${s.once ? 'once:' : ''}${i}`;
      if (this.spotsDone.has(key) || ((s.floor || 0) !== (w.floor || 0)) || (s.stage && ![].concat(s.stage).includes(w.stage))) continue;
      if (Math.hypot(w.x - s.x, w.z - s.z) > (s.r || 2.5)) continue;
      this.spotsDone.add(key);
      this.pending = { text: s.text || this.choose(s.lines || []), room: w.room, ttl: 8 };
    }
    if (this.pending) {
      this.pending.ttl -= dt;
      if (this.pending.ttl <= 0 || this.pending.room !== w.room) this.pending = null;   // the moment has passed
      else if (!w.busy) { const t = this.pending.text; this.pending = null; this.quiet = 0; return t; }
      return null;
    }
    // quiet play
    if (w.busy) { this.quiet = Math.min(this.quiet, this.next - 6); return null; }   // something was said: wait a little after it
    this.quiet += dt;
    if (this.quiet < this.next) return null;
    this.quiet = 0; this.next = this.span();
    return this.choose(this.pool(w.stage, w.room));
  }
}

// in the game: one picker, ticked by game-core's systems; says through the thought band (ctx.monologue) in a softer style
export function installFlavor(ctx, data) {
  const picker = new FlavorPicker(data);
  const stageId = () => { const L = ctx.prog && ctx.prog.def && ctx.prog.def.levels; return L && L[ctx.prog.index] ? L[ctx.prog.index].id : ''; };
  const update = (dt, c, active) => {
    if (!ctx.state.started) return;
    const p = ctx.camera.position, ui = ctx.ui;
    const blocked = !active || (ctx.wm && ctx.wm.isOpen) || (ui && ui.open) || !!(ctx.fxState && (ctx.fxState.chasing || ctx.fxState.danger > 0.5)) || !!ctx.flavorOff;
    // ctx.sayBusy: functions a game adds when it has its own queue of lines (tidegate's radio): a mood line waits for them
    const busy = !!(ui && ui.sayLine && (ui.sayLine.cur || ui.sayLine.q.length)) || (ctx.sayBusy || []).some((f) => { try { return !!f(); } catch { return false; } });
    const t = picker.tick(Math.min(dt, 0.25), { stage: stageId(), room: ctx.state.room, x: p.x, z: p.z, floor: ctx.world && typeof ctx.world.floorOf === 'function' ? ctx.world.floorOf(p.y) : ctx.floor || 0, busy, blocked });
    if (t) { sayLine(t); ctx.bus.emit('flavor:said', { text: t }); }
  };
  // 1.39.5 (kit 1.39 rollout, ことりばこ P58 「遠くで、雪が枝から落ちる音がした。」 with no sound): a mood line that names a sound plays one
  // first (ctx.cueThenSay, 0.9 s lead) - the line's own "sound" (a ctx.audio.noise name or a ctx.audio method), else one picked from its words
  const soundOf = new Map();
  const note = (l) => { if (l && typeof l === 'object' && l.sound && l.text) soundOf.set(l.text, l.sound); };
  for (const g of [data.rooms || {}, data.stages || {}]) for (const k of Object.keys(g)) (g[k] || []).forEach(note);
  (data.idle || []).forEach(note);
  for (const sp of data.spots || []) if (sp.sound) [].concat(sp.text || [], sp.lines || []).forEach((tx) => soundOf.set(textOf(tx), sp.sound));
  const sayLine = (t) => {
    if (!flavorSoundy(t)) { ctx.monologue(t, 4.5); return; }
    const a = ctx.audio || {}, cam = ctx.camera, ang = Math.random() * Math.PI * 2, d = 3 + Math.random() * 3;
    const own = /自分の|私の|息の/.test(t);   // the player's own steps / breath: at the player, not off to one side
    const pos = !own && cam && cam.position && cam.position.clone ? cam.position.clone().add({ x: Math.cos(ang) * d, y: -0.6, z: Math.sin(ang) * d }) : null;
    const name = soundOf.get(t) || flavorNoise(t);
    const play = () => {
      if (typeof a[name] === 'function' && name !== 'noise') return ctx.sound ? ctx.sound(name, pos) : a[name](pos);
      if (typeof a.noise === 'function') return a.noise(name, { pos, gain: 0.7 });
      if (typeof a.creak === 'function') return ctx.sound ? ctx.sound('creak', pos) : a.creak(pos);
    };
    if (ctx.cueThenSay && (typeof a.noise === 'function' || typeof a[name] === 'function' || typeof a.creak === 'function')) ctx.cueThenSay(play, t, { sec: 4.5 });
    else ctx.monologue(t, 4.5);
  };
  return { picker, update };
}
