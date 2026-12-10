#!/usr/bin/env node
// The share image (1200x630) and the portal card: the game's title screen over its key art, without the buttons.
// (1.49.0, reuse survey #3: was tools/make-og.mjs in gonin / hasshaku / kotoribako / nuito / shomei, deguchi's copy also hid the share bar.)
// Not the same as make_og.py (that one lays text over a picture); both stay.
//   node tools/make-og.mjs                    -> assets/og-image.png (site og:image and the Game-fleet portal card)
//   node tools/make-og.mjs --out og.png --url https://example.web.app/ --wait "<js true when ready>" --hide ".a, .b" --settle 800
// Opt-in: add "make-og.mjs" to kit.json "tools" (kit-sync then keeps it current; it brings cdp.mjs and serve.js).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './cdp.mjs';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] != null ? args[i + 1] : d; };
const root = path.resolve(import.meta.dirname, '..');
const outRel = arg('--out', 'assets/og-image.png');
const ready = arg('--wait', "document.getElementById('start-btn') && !document.getElementById('start-btn').disabled");
const hide = arg('--hide', '.gf-title-btns, .gf-title-share, .gf-sharebar, .gf-boot-status, .gf-info, .gf-note, .gf-ver, .gf-meta');
const settle = Number(arg('--settle', 800));
let server = null, base = arg('--url', '');
if (!base) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  server = spawn(process.execPath, [path.join(import.meta.dirname, 'serve.js'), '--port', String(port), '--root', root], { stdio: 'ignore' });
  base = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 50; i++) { if (await fetch(base).then((r) => r.ok).catch(() => false)) break; await new Promise((r) => setTimeout(r, 100)); }
}
const p = await launch({ width: 1200, height: 630 });
try {
  await p.goto(base);
  await p.waitFor(ready, 90000);
  await p.eval(`(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(`${hide} { display: none !important; }`)}; document.head.appendChild(s); })()`);
  await p.sleep(settle);
  const out = path.resolve(root, outRel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await p.shot(out);
  console.log(`${path.relative(root, out).split(path.sep).join('/')} ${Math.round(fs.statSync(out).size / 1024)} KB`);
} finally { await p.close(); if (server) server.kill(); }
