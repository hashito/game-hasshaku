#!/usr/bin/env node
// check-start (P79, rules PRC-17; 1.46.1, 水無瀬病院 2026-12-06 「最初にかなり重たくなって操作不能になる場合があります」):
// the start of a 3D game must never freeze. A headless Chrome / Edge with the GPU (ANGLE D3D11 on Windows) and a fresh profile (a cold
// shader cache, as a first visit) loads the game, waits for the start button to open, presses it and watches the first seconds of play.
//   errors   - a long task over 200 ms after the start (PLAY_TASK_MS), or under 30 fps in any 2 s of the first --seconds (PLAY_FPS)
//            - a long task over 2000 ms while the title is on the screen (TITLE_TASK_MS; the title froze 15 s here before 1.46.1)
//            - a shader program linked in the first seconds of play (the warm-up behind the title missed it)
//            - (static) a boot / warm-up file that forces a link per program: getUniforms() or getProgramInfoLog in a game's own js
//              (ask three's compileAsync instead: KHR_parallel_shader_compile, polled without blocking)
//   warnings - a title long task over 500 ms; the start button later than 30 s after the page opened
//   node tools/check-start.mjs <game dir> [--root public] [--path dot-fps/] [--throttle 1] [--seconds 10] [--url http://...] [--json out.json]
//   (exit 1 on an error). Needs a real GPU: on a machine without one (GF_SOFTWARE_GL=1) it only runs the static part and says so.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { launch } from './cdp.mjs';

export const LIMITS = { PLAY_TASK_MS: 200, PLAY_FPS: 30, TITLE_TASK_MS: 2000, TITLE_WARN_MS: 500, BUTTON_WARN_MS: 30000 };

/** the static part: files of a game's own code (js/ext, dot/js, js/*.js outside js/kit) that force a program link */
export function staticLinkFindings(dir) {
  const out = [];
  const roots = ['js/ext', 'dot/js', 'js'].map((r) => path.join(dir, r)).filter((r) => fs.existsSync(r));
  const seen = new Set();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (!/^(kit|vendor|node_modules)$/.test(e.name)) walk(f); continue; }
      if (!/\.m?js$/.test(e.name) || seen.has(f)) continue;
      seen.add(f);
      const src = fs.readFileSync(f, 'utf8').split('\n');
      src.forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, '');
        if (/\.getUniforms\s*\(|getProgramInfoLog\s*\(/.test(code)) out.push(`${path.relative(dir, f).replace(/\\/g, '/')}:${i + 1} forces a shader link on the page (${code.trim().slice(0, 90)})`);
      });
    }
  };
  for (const r of roots) walk(r);
  return out;
}

/** judge one run's numbers (exported for the tests) */
export function judgeStart(m, L = LIMITS) {
  const errors = [], warnings = [];
  const play = m.tasks.filter((t) => t.at >= m.startAt);
  const bad = play.filter((t) => t.ms > L.PLAY_TASK_MS);
  if (bad.length) errors.push(`after the start: ${bad.length} long task(s) over ${L.PLAY_TASK_MS} ms (${bad.slice(0, 6).map((t) => `+${((t.at - m.startAt) / 1000).toFixed(1)}s ${t.ms} ms`).join(', ')})`);
  for (const w of m.fpsWindows || []) if (w.fps < L.PLAY_FPS) errors.push(`after the start: ${w.fps.toFixed(1)} fps in ${w.from}-${w.to} s (under ${L.PLAY_FPS})`);
  if (m.linksAfterStart > 0) errors.push(`after the start: ${m.linksAfterStart} shader program(s) linked in play (the warm-up behind the title missed them)`);
  const title = m.tasks.filter((t) => t.at < m.startAt && t.at + t.ms > (m.titleAt || 0));
  const tbad = title.filter((t) => t.ms > L.TITLE_TASK_MS), twarn = title.filter((t) => t.ms > L.TITLE_WARN_MS && t.ms <= L.TITLE_TASK_MS);
  if (tbad.length) errors.push(`the title froze: ${tbad.length} long task(s) over ${L.TITLE_TASK_MS} ms (${tbad.slice(0, 6).map((t) => `${(t.at / 1000).toFixed(1)}s ${t.ms} ms`).join(', ')})`);
  if (twarn.length) warnings.push(`the title: ${twarn.length} long task(s) over ${L.TITLE_WARN_MS} ms (${twarn.slice(0, 6).map((t) => `${(t.at / 1000).toFixed(1)}s ${t.ms} ms`).join(', ')})`);
  if (m.buttonAt > L.BUTTON_WARN_MS) warnings.push(`the start button opened ${(m.buttonAt / 1000).toFixed(1)} s after the page (over ${L.BUTTON_WARN_MS / 1000} s)`);
  return { errors, warnings };
}

const INIT = `(() => {
  const M = window.__gfStart = { tasks: [], frames: [], links: 0, titleAt: 0 };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) M.tasks.push({ at: Math.round(e.startTime), ms: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  let last = 0; const f = (t) => { if (last) M.frames.push([Math.round(t), Math.round(t - last)]); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
  for (const P of [self.WebGL2RenderingContext, self.WebGLRenderingContext].filter(Boolean).map((c) => c.prototype)) { const ol = P.linkProgram; P.linkProgram = function (p) { M.links++; return ol.call(this, p); }; }
  const tw = () => { const e = document.getElementById('title'); if (e && !e.classList.contains('hidden') && e.getBoundingClientRect().width > 0 && +getComputedStyle(e).opacity > 0.5) M.titleAt = performance.now(); else setTimeout(tw, 50); }; setTimeout(tw, 50);
})();`;

async function main() {
  const argv = process.argv.slice(2);
  const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
  const dir = path.resolve(argv.find((a, i) => !a.startsWith('--') && !(argv[i - 1] || '').startsWith('--')) || '.');
  const THR = Number(opt('--throttle', 1)), SEC = Number(opt('--seconds', 10)), sub = opt('--path', ''), root = opt('--root', null);
  const stat = staticLinkFindings(dir);
  const errors = [...stat.map((s) => `static: ${s}`)], warnings = [];
  let m = null, server = null;
  if (process.env.GF_SOFTWARE_GL === '1') warnings.push('no GPU (GF_SOFTWARE_GL=1): only the static part ran');
  else {
    let url = opt('--url', null);
    if (!url) {
      const port = await new Promise((ok, no) => { const q = net.createServer(); q.once('error', no); q.listen(0, '127.0.0.1', () => { const n = q.address().port; q.close(() => ok(n)); }); });   // a free one (a random 8600-8899 could be another local service's page)
      const serve = fs.existsSync(path.join(dir, 'tools/serve.js')) ? path.join(dir, 'tools/serve.js') : path.join(import.meta.dirname, 'serve.js');
      server = spawn(process.execPath, [serve, '--port', String(port), ...(root ? ['--root', path.resolve(dir, root)] : [])], { cwd: dir, stdio: 'ignore' });
      url = `http://127.0.0.1:${port}/${sub}`;
      for (let i = 0; i < 50; i++) { if (await fetch(url).then((r) => r.ok).catch(() => false)) break; await new Promise((r) => setTimeout(r, 100)); }
    }
    const p = await launch({ width: 1280, height: 720 });
    try {
      await p.send('Page.addScriptToEvaluateOnNewDocument', { source: INIT });
      if (THR > 1) await p.send('Emulation.setCPUThrottlingRate', { rate: THR });
      // 1.46.3: the browser was started a moment ago with a new profile; its own start (accounts, the system font list, the audio service) held
      // the page's first text layout for 5 s, which no visitor with an open browser meets. It settles on a page of text from the same place
      // (no WebGL: the shader cache stays cold, as on a first visit)
      const settle = Number(opt('--settle', 8));
      if (settle > 0) { await p.goto(new URL('/game.json', url).href).catch(() => {}); await p.sleep(settle * 1000); }
      await p.goto(url);
      await p.waitFor(`(() => { const b = document.getElementById('start-btn'); return b && !b.disabled; })()`, 240000).catch(async (e) => { const st = await p.eval(`JSON.stringify({ button: (document.getElementById('start-btn') || {}).textContent, status: (document.getElementById('boot-status') || {}).textContent, booted: !!(window.__game && window.__game.booted) })`).catch(() => '?'); throw new Error(`${e.message} ${st}`); });
      const r0 = await p.eval(`({ t: performance.now(), links: window.__gfStart.links, titleAt: window.__gfStart.titleAt })`);
      await p.eval(`(window.__gfStart.startAt = performance.now(), document.getElementById('start-btn').click(), 1)`);
      // 1.46.4: a game in blocks (js/block-loader.js, 夜勤明けの街) does its warm-up behind an opaque loading card that the start button opens:
      // the card is a loading screen (the title's limits), and play begins with the card's own button
      let card = 0;
      await p.sleep(250);
      if (await p.eval(`!!document.querySelector('.gf-block-load.on')`)) {
        await p.waitFor(`(() => { const b = document.querySelector('.gf-block-load.on .gf-bl-go'); return b && !b.disabled; })()`, 240000);
        const r1 = await p.eval(`({ t: performance.now(), links: window.__gfStart.links, was: window.__gfStart.startAt })`);
        card = r1.t - r1.was; r0.links = r1.links;
        await p.eval(`(window.__gfStart.startAt = performance.now(), document.querySelector('.gf-block-load.on .gf-bl-go').click(), 1)`);
      }
      await p.sleep(SEC * 1000);
      const M = await p.eval(`window.__gfStart`);
      const fpsWindows = [];
      for (let w = 0; w + 2 <= SEC; w += 2) { const n = M.frames.filter(([t]) => t - M.startAt >= w * 1000 && t - M.startAt < (w + 2) * 1000).length; fpsWindows.push({ from: w, to: w + 2, fps: n / 2 }); }
      m = { url, throttle: THR, buttonAt: Math.round(r0.t), titleAt: Math.round(r0.titleAt), startAt: M.startAt, cardMs: Math.round(card), tasks: M.tasks, linksBefore: r0.links, linksAfterStart: M.links - r0.links, fpsWindows };
      const j = judgeStart(m);
      errors.push(...j.errors); warnings.push(...j.warnings);
      const play = M.tasks.filter((t) => t.at >= M.startAt), title = M.tasks.filter((t) => t.at < M.startAt && t.at + t.ms > r0.titleAt);
      console.log(`check-start ${url} (CPU x${THR}): title at ${(r0.titleAt / 1000).toFixed(1)} s, start button at ${(r0.t / 1000).toFixed(1)} s${card ? `, then a loading card of ${(card / 1000).toFixed(1)} s` : ''}; title long tasks ${title.length} (max ${Math.max(0, ...title.map((t) => t.ms))} ms); after the start ${play.length} (max ${Math.max(0, ...play.map((t) => t.ms))} ms), fps ${fpsWindows.map((w) => w.fps.toFixed(0)).join(' / ')}, programs linked in play ${m.linksAfterStart}`);
    } catch (e) { errors.push(`the game did not start: ${e.message}`); }
    finally { await p.close().catch(() => {}); if (server) server.kill(); }
  }
  for (const w of warnings) console.log(`WARN  P79 ${w}`);
  for (const e of errors) console.log(`ERROR P79 ${e}`);
  console.log(`check-start: ${errors.length} error(s), ${warnings.length} warning(s)`);
  const out = opt('--json', null);
  if (out) fs.writeFileSync(out, JSON.stringify({ errors, warnings, m }, null, 1));
  process.exit(errors.length ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) main();
