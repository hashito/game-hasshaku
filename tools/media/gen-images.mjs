// Picture generator (Issue #1): node tools/media/gen-images.mjs [--only ph-] [--force] [--seed N] [--bump] [--post-only]
// FLUX through the local queue API (127.0.0.1:8765), one job at a time. Raw PNG -> tools/_raw/img/<id>.png
// (+ <id>.s<seed>.png of every try); then tools/media/post-images.py finishes it (look, size, seamless tile, webp under a byte limit).
// Chosen seeds: tools/media/seeds.json. A new try for one picture: --only <id> --force --bump (or --seed N).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { IMAGES } from './spec-image.mjs';
import { root, RAW, ensure, log, hash, val, seeds, saveSeeds, lock } from './lib.mjs';

const args = process.argv.slice(2);
const force = args.includes('--force'), only = val(args, '--only'), postOnly = args.includes('--post-only'), bump = args.includes('--bump');
const rawDir = path.join(RAW, 'img');

// one picture through the local queue API (never ComfyUI directly), FLUX
async function queueImage(prompt, [w, h], seed) {
  const Q = process.env.MEDIA_QUEUE_URL || 'http://127.0.0.1:8765';
  const r = await fetch(`${Q}/v1/jobs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'image', params: { prompt, n: 1, model: 'flux', size: `${w}x${h}`, seed } }) });
  if (!r.ok) throw new Error(`queue ${r.status} ${await r.text()}`);
  const { id } = await r.json();
  for (let i = 0; i < 1800; i++) {
    await new Promise((res) => setTimeout(res, 2000));
    const s = await (await fetch(`${Q}/v1/jobs/${id}`)).json();
    if (s.status === 'done') { const b = Buffer.from(await (await fetch(s.files[0].download_url)).arrayBuffer()); await fetch(`${Q}/v1/jobs/${id}`, { method: 'DELETE' }).catch(() => {}); return b; }
    if (s.status !== 'queued' && s.status !== 'running') throw new Error(`job ${s.status}: ${JSON.stringify(s).slice(0, 300)}`);
  }
  throw new Error('queue timeout');
}

function post(id) {
  const out = execFileSync('python', ['-I', path.join(root, 'tools/media/post-images.py'), '--id', id], { encoding: 'utf8' });
  return JSON.parse(out.trim().split('\n').pop());
}

async function main() {
  lock('gen-images');
  ensure(rawDir); ensure(path.join(RAW, 'work'));
  fs.writeFileSync(path.join(RAW, 'work/image-spec.json'), JSON.stringify(IMAGES));
  const list = IMAGES.filter((it) => !only || only.split(',').some((o) => it.id.startsWith(o)));
  for (const it of list.filter((x) => !x.derive).concat(list.filter((x) => x.derive))) {
    const raw = path.join(rawDir, it.id + '.png');
    if (it.derive || postOnly) { if (it.derive || fs.existsSync(raw)) log('post', it.id, JSON.stringify(post(it.id))); continue; }
    if (fs.existsSync(raw) && !force) { log('skip', it.id); continue; }
    let seed = val(args, '--seed') ? Number(val(args, '--seed')) : seeds[it.id] ?? hash(it.id);
    if (bump) seed = (seeds[it.id] ?? hash(it.id)) + 1013;
    seeds[it.id] = seed; saveSeeds();
    const t0 = Date.now();
    try {
      const buf = await queueImage(it.prompt, it.gen, seed);
      fs.writeFileSync(raw, buf); fs.writeFileSync(path.join(rawDir, `${it.id}.s${seed}.png`), buf);
    } catch (e) { log('FAIL', it.id, e.message); continue; }
    log('ok', it.id, `seed ${seed}`, ((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(post(it.id)));
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
