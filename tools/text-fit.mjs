// P73 (1.42.0, 出口はこちらです 2026-11-29 #4 「文字が枠からはみ出す場所がいくつかある」): text that does not fit where it is written.
//   canvasHookSource(): installed before the page's own scripts (Page.addScriptToEvaluateOnNewDocument). It wraps fillText / strokeText of
//     every 2D canvas (the signs, tags, plates, boards, screens of the 3D world and the kit's picture cards) and records a line that
//       - runs past the canvas's edge (cut off on the texture), or
//       - runs past the smallest plate under it: the smallest rectangle drawn before it (fillRect / strokeRect / rect) that holds the
//         line's anchor point and is not the whole canvas - a label box, a name plate, a sign's panel.
//     (2 px of slack; maxWidth is honoured; the canvas transform is applied.)  window.__textFit = [{ text, why, over, canvas: [w, h] }]
//   domSource(): a drawn element of the page whose own text runs past its box (its scrollWidth / scrollHeight over its client size with
//     overflow not scroll / auto), or a text line wider than the element's parent panel when the element itself is not clipped.
//     -> [{ text, why, over, sel }]
export function canvasHookSource() {
  return `(() => {
    if (window.__textFitOn) return; window.__textFitOn = true; window.__textFit = [];
    const C = CanvasRenderingContext2D.prototype, rects = new WeakMap(), seen = new Set();
    const keep = (ctx, r) => { let a = rects.get(ctx.canvas); if (!a) { a = []; rects.set(ctx.canvas, a); } const t = ctx.getTransform(); const p0 = t.transformPoint({ x: r[0], y: r[1] }), p1 = t.transformPoint({ x: r[0] + r[2], y: r[1] + r[3] }); a.push([Math.min(p0.x, p1.x), Math.min(p0.y, p1.y), Math.max(p0.x, p1.x), Math.max(p0.y, p1.y)]); if (a.length > 400) a.shift(); };
    for (const k of ['fillRect', 'strokeRect', 'rect']) { const o = C[k]; C[k] = function (x, y, w, h) { try { keep(this, [x, y, w, h]); } catch {} return o.apply(this, arguments); }; }
    const cr = C.clearRect; C.clearRect = function (x, y, w, h) { try { if (x <= 0 && y <= 0 && w >= this.canvas.width && h >= this.canvas.height) rects.set(this.canvas, []); } catch {} return cr.apply(this, arguments); };
    const check = (ctx, s, x, y, mw) => {
      const cv = ctx.canvas, W = cv.width, H = cv.height; if (!s || !String(s).trim() || W < 16 || H < 8) return;
      const m = ctx.measureText(s); let w = m.width; if (mw != null && mw < w) w = mw;
      const al = ctx.textAlign, dir = ctx.direction === 'rtl'; let x0 = x; if (al === 'center') x0 = x - w / 2; else if (al === 'right' || (al === 'end' && !dir) || (al === 'start' && dir)) x0 = x - w;
      const asc = m.actualBoundingBoxAscent || 0, desc = m.actualBoundingBoxDescent || 0;
      const t = ctx.getTransform(), a = t.transformPoint({ x: x0, y: y - asc }), b = t.transformPoint({ x: x0 + w, y: y + desc }), L = Math.min(a.x, b.x), R = Math.max(a.x, b.x), T = Math.min(a.y, b.y), B = Math.max(a.y, b.y), ax = t.transformPoint({ x, y }).x, ay = (T + B) / 2;
      const rec = (why, over) => { const k = s + '|' + why + '|' + W + 'x' + H; if (seen.has(k)) return; seen.add(k); window.__textFit.push({ text: String(s).slice(0, 60), why, over: +over.toFixed(1), canvas: [W, H], font: ctx.font }); };
      const sl = 2, over = Math.max(-L, R - W);
      if (over > sl && Math.abs(t.b) < 1e-6 && Math.abs(t.c) < 1e-6) { rec('canvas', over); return; }
      const rs = (rects.get(cv) || []).filter((r) => !(r[0] <= 1 && r[1] <= 1 && r[2] >= W - 1 && r[3] >= H - 1) && r[2] - r[0] >= 8 && r[3] - r[1] >= 8 && ax >= r[0] && ax <= r[2] && ay >= r[1] && ay <= r[3] && (B - T) <= (r[3] - r[1]) * 1.6);
      if (!rs.length) return; rs.sort((p, q) => (p[2] - p[0]) * (p[3] - p[1]) - (q[2] - q[0]) * (q[3] - q[1])); const r = rs[0];
      const o2 = Math.max(r[0] - L, R - r[2]); if (o2 > sl) rec('plate', o2);
    };
    for (const k of ['fillText', 'strokeText']) { const o = C[k]; C[k] = function (s, x, y, mw) { try { check(this, s, x, y, mw); } catch {} return o.apply(this, arguments); }; }
  })();`;
}

export function domSource() {
  return `(() => {
    const out = [], seen = new Set();
    const vis = (e) => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4; };
    const sel = (e) => (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '') || e.tagName.toLowerCase();
    for (const e of document.querySelectorAll('body *')) {
      if (!vis(e) || ['SCRIPT', 'STYLE', 'CANVAS', 'SVG', 'svg', 'IMG', 'VIDEO', 'INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName)) continue;
      const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()); if (!own.length) continue;
      const s = getComputedStyle(e); if (/(scroll|auto)/.test(s.overflowX + s.overflowY)) continue;
      const r = e.getBoundingClientRect(); let worst = 0;
      for (const n of own) { const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) worst = Math.max(worst, r.left - q.left, q.right - r.right); }
      const ellip = s.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1;
      if (worst > 2 || ellip) { const t = own.map((n) => n.textContent.trim()).join(' ').slice(0, 60); const k = sel(e) + t; if (seen.has(k)) continue; seen.add(k); out.push({ text: t, why: ellip ? 'cut (…)' : 'past its box', over: +worst.toFixed(1), sel: sel(e) }); }
    }
    return out;
  })()`;
}
