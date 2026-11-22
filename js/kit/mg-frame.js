/* game-kit f89b1fcd: js/mg-frame.js — edit in game-kit and run tools/kit-sync.js */
// The frame of the library mini games (js/mg-*.js): a top-anchored panel (title, close, help, the stage, a message line) inside the host
// the game gives. Esc and the close button end without penalty. Style: css/kit.css "mini game library" block (.mgx-*, theme tokens).
//   const f = mgFrame(host, { title, help, cfg, ctx }, (ok) => done(ok));
//   f.body / f.say(text) / f.on(type, fn) / f.end(ok)
//   standard 1.8.3 (feedback "もっとバリエーション増やしてアニメーションやユーアイもよくして"):
//   f.win(ms)            the clear: the panel glows, a stamp (cfg.stamp, '完了') presses down, then the player's 「次へ」 (cfg.next; no timed close: no-auto-advance rule, standard 1.13). cfg.autoNext, ?qa: f.end(true) after ms (at least 0.7 s)
//   f.miss()             a short shake of the stage (no penalty - it only says "not yet")
//   f.progress(n, total) pips in the head (found 2 of 3, step 1 of 4 ...)
//   cfg.skin             the look of the panel: 'paper' (the theme's, default) | 'metal' | 'wood' | 'crt' | 'night' | 'washi'
//   ctx.calm / the OS "reduce motion": no shake, no pop, the stamp just appears
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const SKINS = ['paper', 'metal', 'wood', 'crt', 'night', 'washi'];
export const skinOf = (cfg = {}) => (SKINS.includes(cfg.skin) ? cfg.skin : 'paper');

export function mgFrame(host, { title = '', help = '', cfg = {}, ctx = {} } = {}, done = () => {}) {
  const calm = !!ctx.calm || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  host.innerHTML = `<div class="mgx mgx--skin-${skinOf(cfg)}${calm ? ' mgx--calm' : ''}" role="dialog" aria-label="${esc(title)}"><div class="mgx-head"><b>${esc(title)}</b><span class="mgx-pips" aria-hidden="true"></span><button type="button" class="btn mgx-close" data-close>閉じる</button></div>${help ? `<p class="mgx-help" title="${esc(help)}">${esc(help)}</p>` : ''}<div class="mgx-body"></div><p class="mgx-msg" aria-live="polite"></p></div>`;
  const root = host.querySelector('.mgx'), msg = host.querySelector('.mgx-msg'), body = host.querySelector('.mgx-body'), pips = host.querySelector('.mgx-pips');
  // 1.26.0 (鏡屋 「横向きのスマホでスクロールなし」): on a short landscape screen the help is one line (css); a tap shows all of it
  const helpEl = host.querySelector('.mgx-help'); if (helpEl) helpEl.addEventListener('click', () => helpEl.classList.toggle('mgx-help--open'));
  let finished = false, winning = false;
  // 1.29.2 (夜勤明けの街 P44: search-dark, pump-gauge, code-drums, steady-hand, rotate-pipes, tape-splice scrolled 14-78 px at 844x390,
  // 667x375, 844x340): on a short landscape screen a panel that still does not fit scales its stage down (to 60 % at most) instead of
  // scrolling. The stage keeps its layout and its pointer maths (getBoundingClientRect follows the scale).
  const fit = () => {
    if (finished || !body.isConnected) return;
    body.style.transform = ''; body.style.marginBottom = '';
    if (typeof innerHeight === 'undefined' || !(innerHeight <= 500 && innerWidth > innerHeight)) return;
    const over = root.scrollHeight - root.clientHeight, h = body.offsetHeight;
    if (over <= 1 || !h) return;
    const k = Math.max(0.6, (h - over - 2) / h);
    body.style.transformOrigin = 'top center'; body.style.transform = `scale(${k.toFixed(3)})`; body.style.marginBottom = `${-Math.ceil(h * (1 - k))}px`;
  };
  const refit = () => requestAnimationFrame(() => requestAnimationFrame(fit));
  let ro = null;
  if (typeof requestAnimationFrame !== 'undefined') {
    refit(); setTimeout(refit, 400);
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => refit()); ro.observe(body); }
  }
  const offs = [];
  if (typeof addEventListener !== 'undefined' && typeof requestAnimationFrame !== 'undefined') { addEventListener('resize', refit); offs.push(() => removeEventListener('resize', refit), () => ro && ro.disconnect()); }
  const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  const f = {
    body,
    root,
    say: (t) => { if (msg.textContent === (t || '')) return; msg.textContent = t || ''; if (t) replay(msg, 'in'); },
    // a window listener that lives until the game ends
    on: (type, fn) => { addEventListener(type, fn); offs.push(() => removeEventListener(type, fn)); },
    end: (ok) => { if (finished) return; finished = true; offs.forEach((o) => o()); done(!!ok); },
    win: (ms = 650) => {
      if (finished || winning) return; winning = true;
      root.classList.add('mgx--win');
      const st = document.createElement('div');
      st.className = 'mgx-stamp'; st.setAttribute('aria-hidden', 'true');
      st.innerHTML = `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/><path d="M14 25l7 7 13-15"/></svg><span>${esc(cfg.stamp || '完了')}</span>`;
      body.appendChild(st);
      if (cfg.autoNext || ctx.qa || (typeof window !== 'undefined' && window.__gfTest) || (typeof location !== 'undefined' && /[?&]qa\b/.test(location.search))) { setTimeout(() => f.end(true), Math.max(ms, calm ? 300 : 700)); return; }
      // the result stays until the player presses (a key held from the last move does not press it: 0.35 s)
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn primary mgx-next'; b.textContent = cfg.next || '次へ';
      b.style.cssText = 'display:block;position:relative;z-index:2;min-height:48px;min-width:10rem;margin:10px auto 0';
      const after = host.querySelector('.mgx-msg') || body;
      after.parentNode.insertBefore(b, after.nextSibling);
      refit();
      const t0 = Date.now(), press = () => { if (Date.now() - t0 >= 350) f.end(true); };
      b.onclick = press;
      f.on('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') { e.preventDefault(); press(); } });
      setTimeout(() => { if (!finished) { b.focus({ preventScroll: true }); if (b.scrollIntoView) b.scrollIntoView({ block: 'nearest' }); } }, 350);
    },
    miss: () => { if (!calm && !finished) replay(body, 'mgx-shake'); },
    progress: (n, total) => { pips.innerHTML = Array.from({ length: total }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join(''); },
    get done() { return finished || winning; },
  };
  host.querySelector('[data-close]').onclick = () => f.end(winning);   // during the clear the answer is already yes
  f.on('keydown', (e) => { if (e.code === 'Escape') f.end(winning); });
  return f;
}

/** a seeded random 0..1 (the same deal for the same seed: the playtests and the docs rely on it) */
export const rng = (seed = 1) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
