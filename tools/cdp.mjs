// A tiny headless Edge / Chrome driver over the DevTools protocol (no dependencies; Node 22+).
// Used by tools/shot.mjs (screenshots) and tools/playthrough.mjs (every ending through the real game).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
// a long page sweep (check-select-range) runs inside one call: 未然調書 needs about 77 s, more on a busy machine
const CDP_LIMIT_MS = 300000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EXES = [process.env.BROWSER, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean);

// Throwaway profiles: every launch makes one (cdp-*) in the temp folder. They go on close, when node exits (also on a crash or
// Ctrl+C), and old ones left by a killed run are swept at the next launch (a running browser keeps its profile locked, so a sweep
// cannot take a profile in use). 2026-11-29: 386 left-over profiles (~58 MB each) had filled the disk and no browser could start.
const LIVE = new Map(); // dir -> browser process
const STALE_MS = 2 * 3600 * 1000;
function dropProfile(dir) { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch {} LIVE.delete(dir); }
function dropAll() { const all = [...LIVE]; killByProfile(all.filter(([, p]) => p).map(([d]) => d)); for (const [dir, proc] of all) { try { proc && proc.kill(); } catch {} dropProfile(dir); } }

// 2026-12-07: Edge on Windows hands over to a second process and the one node started ends, so proc.kill() reached nobody: 11 headless
// browsers were left running in two days (two of them at 40 % CPU, beside the fps measurements). The browser that counts is the one that
// uses this run's own profile folder (a random name), never "an msedge.exe": the owner of the PC runs Edge too.
/** end every process whose command line names one of these profile folders, and wait for it (sync: it also runs in an exit handler) */
export function killByProfile(dirs) {
  const names = [].concat(dirs).filter(Boolean).map((d) => path.basename(d)).filter((n) => /^[a-z-]+-[A-Za-z0-9]{6}$/.test(n));   // only a tempProfile's own random name
  if (!names.length) return;
  if (process.platform === "win32") {
    // the names go through the environment: on the command line this query would find itself
    // again until none runs: a helper can start in the middle of the kill; one that has ended but is still being cleared away counts as gone
    const q = "for ($i = 0; $i -lt 6; $i++) { $run = @(Get-CimInstance Win32_Process | Where-Object { $c = $_.CommandLine; if (-not $c -or -not $c.Contains('--user-data-dir')) { return $false }; foreach ($n in $env:GF_PROFILES.Split(',')) { if ($n.Length -gt 8 -and $c.Contains($n)) { return $true } }; $false } | ForEach-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue } | Where-Object { -not $_.HasExited }); if (-not $run.Count) { break }; $run | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 300 }";
    spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", q], { stdio: "ignore", windowsHide: true, timeout: 60000, env: { ...process.env, GF_PROFILES: names.join(",") } });
  } else for (const n of names) spawnSync("pkill", ["-KILL", "-f", "--", `--user-data-dir=.*${n}`], { stdio: "ignore", timeout: 10000 });
}
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code !== "ESRCH"; } };
/** the process id of the browser that answers on this profile's own DevTools port (null: none does) */
async function browserPid(dir) {
  let ws = null;
  try {
    const [port, p] = fs.readFileSync(path.join(dir, "DevToolsActivePort"), "utf8").split("\n").map((x) => x.trim());
    ws = new WebSocket(`ws://127.0.0.1:${port}${p}`);
    return await Promise.race([new Promise((ok) => {
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "SystemInfo.getProcessInfo" }));
      ws.onmessage = (m) => ok(((JSON.parse(m.data).result || {}).processInfo || []).find((x) => x.type === "browser")?.id || null);
      ws.onerror = ws.onclose = () => ok(null);
    }), sleep(4000).then(() => null)]);
  } catch { return null; } finally { try { ws && ws.close(); } catch {} }
}
/** end the browser of a tempProfile, wait until it is gone, remove the profile (a throwaway one: nothing to save, so it is not asked politely) */
export async function endBrowser(dir, proc = LIVE.get(dir)) {
  const pid = await browserPid(dir);
  if (pid) {
    if (process.platform === "win32") spawnSync("taskkill", ["/F", "/T", "/PID", String(pid)], { stdio: "ignore", windowsHide: true, timeout: 20000 });   // its helpers with it (the crash handler outlives it else)
    try { process.kill(pid, "SIGKILL"); } catch {}
    const t0 = Date.now(); while (alive(pid) && Date.now() - t0 < 10000) await sleep(50);
  }
  if (!pid || alive(pid)) killByProfile(dir);
  try { proc && proc.kill(); } catch {}
  // its helper processes end with it, a moment later, and hold files until then
  for (let i = 0; i < 30; i++) { try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch { await sleep(100); } }
  if (fs.existsSync(dir)) killByProfile(dir);
  dropProfile(dir);   // (still locked on a busy PC: the watcher removes it)
}
// a script that is killed from outside (a timeout, a stopped task) runs no handler: a small detached watcher waits for the end of this
// process and ends the browser then. It goes away by itself once the profile has been removed
const WATCH = `const [,u,d,o]=process.argv;import(u).then(async(m)=>{const fs=await import('node:fs');for(;;){await new Promise(r=>setTimeout(r,1500));if(!fs.existsSync(d))process.exit(0);try{process.kill(+o,0)}catch(e){if(e.code==='ESRCH')break}}for(let i=0;i<60&&fs.existsSync(d);i++){if(i%15===0)m.killByProfile(d);try{fs.rmSync(d,{recursive:true,force:true})}catch{}await new Promise(r=>setTimeout(r,1000))}process.exit(0)})`;
function watchOwner(dir) { try { spawn(process.execPath, ["-e", WATCH, import.meta.url, dir, String(process.pid)], { detached: true, stdio: "ignore", windowsHide: true, cwd: os.tmpdir() }).unref(); } catch {} }
let hooked = false;
function hookExit() {
  if (hooked) return; hooked = true;
  process.on("exit", dropAll);
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(sig, () => { dropAll(); process.exit(130); });
  process.on("uncaughtException", (e) => { dropAll(); console.error(e); process.exit(1); });
}
export function sweepProfiles(maxAgeMs = STALE_MS) {
  let n = 0;
  try {
    for (const name of fs.readdirSync(os.tmpdir())) {
      if (!PREFIXES.some((x) => name.startsWith(x))) continue;
      const dir = path.join(os.tmpdir(), name);
      if (LIVE.has(dir)) continue;
      try { if (Date.now() - fs.statSync(dir).mtimeMs < maxAgeMs) continue; fs.rmSync(dir, { recursive: true, force: true }); n++; } catch {} // locked: a browser still uses it
    }
  } catch {}
  return n;
}
let swept = false;
// every kit tool that starts its own browser takes its profile here, so the same clean-up covers it
const PREFIXES = ["cdp-", "budget-", "aligncheck-", "layoutcheck-", "layoutpng-", "lf-", "check-textures-", "perf-probe-"];
/** a throwaway browser profile: removed when node exits (crash and Ctrl+C too); old ones are swept the first time */
export function tempProfile(prefix = "cdp-") {
  if (!swept) { swept = true; sweepProfiles(); }
  hookExit();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  LIVE.set(dir, null);
  return dir;
}
/** the browser that uses a tempProfile: killed before its profile is removed at exit */
export function trackBrowser(dir, proc) { LIVE.set(dir, proc); watchOwner(dir); return proc; }

export async function launch(o = {}) {
  const exe = EXES.find((b) => fs.existsSync(b));
  if (!exe) throw new Error("no Edge / Chrome");
  const W = o.width || 1280, H = o.height || 720;
  const dir = tempProfile("cdp-");
  const flags = [`--user-data-dir=${dir}`, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--autoplay-policy=no-user-gesture-required", "--ignore-gpu-blocklist", `--window-size=${W},${H}`, "--headless=new"];
  // Explicit opt-in for the trusted local pages on GPU-less CI runners.
  if (process.env.GF_SOFTWARE_GL === '1') flags.push('--use-gl=angle', '--use-angle=swiftshader');
  else if (process.platform === "win32") flags.push("--use-angle=d3d11");
  const proc = spawn(exe, [...flags, "about:blank"], { stdio: "ignore", windowsHide: true });
  trackBrowser(dir, proc);
  let port = null;
  for (let i = 0; i < 150 && !port; i++) {
    const f = path.join(dir, "DevToolsActivePort");
    try {
      if (fs.existsSync(f)) port = fs.readFileSync(f, "utf8").split("\n")[0].trim();
    } catch {} // still being written by the browser (EBUSY on Windows): try again
    if (!port) await sleep(100);
  }
  let wsUrl = null;
  for (let i = 0; i < 50 && !wsUrl; i++) {
    const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).catch(() => []);
    wsUrl = list.find((t) => t.type === "page")?.webSocketDebuggerUrl;
    if (!wsUrl) await sleep(100);
  }
  if (!wsUrl) { await endBrowser(dir, proc); throw new Error(`the browser did not start (${exe}; no DevTools ${port ? "page" : "port"}) - is the disk full?`); }
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => ((ws.onopen = res), (ws.onerror = rej)));
  let seq = 0;
  const waits = new Map();
  const errors = [];
  const logs = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waits.has(msg.id)) {
      const [res, rej, timer] = waits.get(msg.id);
      clearTimeout(timer);
      waits.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails?.exception?.description?.split("\n").slice(0, 3).join(" ") || "exception");
    else if (msg.method === "Runtime.consoleAPICalled") {
      const t = msg.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300);
      if (msg.params.type === "error") errors.push(t);
      else logs.push(`${msg.params.type}: ${t}`);
    } else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") errors.push(`${msg.params.entry.text} ${msg.params.entry.url || ""}`.slice(0, 300));
  };
  ws.onclose = () => {
    for (const [, reject, timer] of waits.values()) { clearTimeout(timer); reject(new Error('browser disconnected')); }
    waits.clear();
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const id = ++seq;
      const timer = setTimeout(() => { waits.delete(id); rej(new Error(`CDP timeout: ${method}`)); }, CDP_LIMIT_MS);
      waits.set(id, [res, rej, timer]);
      try { ws.send(JSON.stringify({ id, method, params })); }
      catch (e) { clearTimeout(timer); waits.delete(id); rej(e); }
    });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: o.dpr || 1, mobile: !!o.mobile });
  if (o.mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  const page = {
    errors,
    logs,
    send,
    sleep,
    async goto(url) {
      await send("Page.navigate", { url });
      await sleep(500);
    },
    async eval(expr) {
      const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async waitFor(expr, ms = 60000) {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        if (await page.eval(`!!(${expr})`).catch(() => false)) return true;
        await sleep(200);
      }
      throw new Error(`timeout: ${expr}`);
    },
    async shot(file) {
      const r = await send("Page.captureScreenshot", { format: file.endsWith(".png") ? "png" : "jpeg", quality: 80 });
      fs.writeFileSync(file, Buffer.from(r.data, "base64"));
    },
    async key(code, type = "both") {
      const k = { KeyE: "e", KeyG: "g", Tab: "Tab", Escape: "Escape", KeyW: "w" }[code] || code;
      if (type !== "up") await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k });
      if (type !== "down") await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k });
    },
    async tap(x, y) {   // a real touch (touchstart / touchend, then the browser's own click), as a finger on a phone (1.21.1, P32)
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, radiusX: 4, radiusY: 4, force: 1, id: 1 }] });
      await new Promise((r) => setTimeout(r, 60));
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    },
    async touch(type, x, y) {   // one step of a finger drag: type "start" | "move" | "end" (1.21.1, mini-game drags on a phone)
      const t = { start: "touchStart", move: "touchMove", end: "touchEnd" }[type];
      await send("Input.dispatchTouchEvent", { type: t, touchPoints: type === "end" ? [] : [{ x, y, radiusX: 4, radiusY: 4, force: 1, id: 1 }] });
    },
    async click(x, y) {
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    },
    async close() {
      // the whole browser ends, the one Edge handed over to as well, before this returns (a socket left alive would also hang node --test)
      await endBrowser(dir, proc);
      try { ws.close(); } catch {}
    },
  };
  return page;
}
