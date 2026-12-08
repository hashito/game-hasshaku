// The rules of 1.7.0 that can be read off without a browser: the noise of feet, the bell, the ride (grip / heat / curse).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
// the pure functions are cut out of the modules (they import three by the page's import map)
const NL = String.fromCharCode(10);
const cut = (s, n) => { let i = s.indexOf(`export const ${n} = `), end = NL; if (i < 0) { i = s.indexOf(`export function ${n}(`); end = `${NL}}`; } assert.ok(i >= 0, n); return s.slice(i, s.indexOf(end, i) + end.length); };
const pure = async (file, names) => { const s = fs.readFileSync(path.join(root, file), 'utf8'); return import('data:text/javascript,' + encodeURIComponent(['const clamp = (v, a, b) => Math.max(a, Math.min(b, v));', ...names.map((n) => cut(s, n))].join(NL))); };

test('feet: running is heard, walking is quieter, the stream hides both', async () => {
  const { footNoise } = await pure('js/ext/extras.js', ['footNoise']);
  const run = footNoise({ running: true, moving: true }), walk = footNoise({ moving: true }), still = footNoise({});
  assert.ok(run > 1.3 && walk < 1 && still <= walk);
  assert.ok(footNoise({ running: true, moving: true, water: true }) < walk);
});

test('the bell: silent when she is far, faster as she comes near', async () => {
  const { bellEvery } = await pure('js/ext/extras.js', ['bellEvery']);
  assert.equal(bellEvery(16), null); assert.ok(bellEvery(2) < bellEvery(8) && bellEvery(8) < bellEvery(14));
});

const ride = async (play) => {
  const { rideStep } = await pure('js/ext/story.js', ['atWindow', 'rideStep']);
  const T = JSON.parse(fs.readFileSync(path.join(root, 'data/talk.json'), 'utf8')), ev = T.ride.filter((r) => r[3]).map((r) => r[0]);
  let s = { heat: 0, burnt: false, curse: 0, pull: 0, yaw: 0, pitch: -0.4 }, max = 0; const dt = 1 / 30;
  for (let t = 0; t < 49; t += dt) {
    if (ev.some((e) => t >= e && t - dt < e)) s.pull = 1;
    const p = play(t, s), r = rideStep(s, { grip: p.grip, yaw: s.yaw, pitch: s.pitch, pull: s.pull, t }, dt);
    Object.assign(s, { heat: r.heat, burnt: r.burnt, curse: r.curse }); s.pull = Math.max(0, s.pull - dt / 3.2);
    if (r.on) { s.yaw += -s.yaw * dt * 5; s.pitch += (-0.62 - s.pitch) * dt * 5; } else { const k = r.drift * dt; s.yaw = Math.max(-1, s.yaw - k) + (p.turn || 0) * dt; s.pitch = Math.min(-0.06, s.pitch + k * 0.6); }
    max = Math.max(max, s.curse); if (s.curse >= 1) return { dead: t, max };
  }
  return { dead: null, max };
};
test('the ride: doing nothing loses, gripping when it comes and letting go in between wins', async () => {
  assert.ok((await ride(() => ({ grip: false }))).dead > 8, 'doing nothing loses, but not at once');
  const good = await ride((t, s) => ({ grip: !s.burnt && (s.pull > 0.2 || s.yaw < -0.45) && s.heat < 0.9 }));
  assert.equal(good.dead, null); assert.ok(good.max < 0.8, `curse ${good.max}`);
});
test('the ride: the burnt hand lets go (holding all the way is no longer the answer)', async () => {
  const hold = await ride(() => ({ grip: true })); const ok = await ride((t, s) => ({ grip: !s.burnt && s.heat < 0.9 && (s.pull > 0.2 || s.yaw < -0.45) }));
  assert.ok(hold.max > ok.max, `${hold.max} vs ${ok.max}`);
});
