// Last Bot Standing: Arena 2 — menus and game loop.
import { Match, DT } from './sim/match.js';
import { Bot } from './sim/ai.js';
import { DESIGNS, DESIGN_KEYS, ARENAS, ARENA_KEYS } from './sim/designs.js';
import { View3D } from './game/render.js';
import { Hud, shortMsg } from './game/hud.js';
import { Sound } from './game/audio.js';
import * as input from './game/input.js';
import * as touch from './game/touch.js';
import { Net, SnapBuffer, newCode } from './game/net.js';
import * as GR from './sim/garage.js';
import { Recorder, ReplayPlayer, recordCanvas } from './game/replay.js';
import * as CA from './sim/career.js';
import * as WR from './sim/wear.js';

const $ = (s, r = document) => r.querySelector(s);
const ui = $('#ui');
const store = { get(k, d) { try { const v = localStorage.getItem('lbs2.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('lbs2.' + k, JSON.stringify(v)); } catch (e) { /* */ } } };

const params = new URLSearchParams(location.search);
// garage: 3 slots of your own builds, registered as designs my0..my2
const SLOT_NAMES = ['MY BAR', 'MY DRUM', 'MY FLIPPER'];
function slots() {
  const s = store.get('garage', null);
  // builds from older versions of the garage (other part names) start again from the stock robot
  if (Array.isArray(s) && s.length === 3) return s.map((b, i) => (GR.validShape(b) ? b : { ...GR.stock(b && GR.LAYOUTS[b.layout] ? b.layout : ['bar', 'drum', 'wedge'][i]), name: (b && b.name) || SLOT_NAMES[i] }));
  return ['bar', 'drum', 'wedge'].map((l, i) => ({ ...GR.stock(l), name: SLOT_NAMES[i] }));
}
function registerSlots() { slots().forEach((b, i) => { try { GR.register('my' + i, b); DESIGNS['my' + i].set = 3; DESIGNS['my' + i].valid = GR.validBuild(b); } catch (e) { console.warn('bad garage slot', i, e); } }); }
registerSlots();
const MY_KEYS = ['my0', 'my1', 'my2'];
const buildOf = (k) => (/^my\d$/.test(k) ? slots()[+k[2]] : null);
const isOk = (k) => DESIGNS[k] && (!DESIGNS[k].custom || DESIGNS[k].valid !== false);
let view3d;
// phones and tablets: touch controls, lighter graphics by default
const TOUCH = touch.isTouch(); if (TOUCH) document.body.classList.add('touch');
try { view3d = new View3D($('#cv'), { quality: params.get('q') || store.get('quality', TOUCH ? 'low' : 'high') }); }
catch (e) { ui.innerHTML = '<div class="screen dim"><div class="panel"><h2>WEBGL IS <span>OFF</span></h2><p>This game needs a browser with WebGL (3D graphics). Try Chrome, Edge, Firefox or Safari, and turn on hardware acceleration.</p></div></div>'; throw e; }
const hud = new Hud($('#hud'));
view3d.xrayRects = () => hud.xrayRects();
const sound = new Sound(); sound.setOn(store.get('sound', true));
window.addEventListener('pointerdown', () => sound.start(), { capture: true });
window.addEventListener('keydown', () => sound.start(), { capture: true });

// ------------------------------------------------------------------ game state
const G = {
  mode: 'demo',          // demo | bot | duo | host | guest
  match: null, bots: [], ctrl: [], you: [], names: [],
  paused: false, acc: 0, slow: 0, lastSnap: 0, buf: null, net: null, guestIn: { thr: 0, turn: 0, weapon: false },
  setup: null, overShown: false, lastIntro: -1, view: null,
};
window.__G = G;   // for tests
// tests: run the simulation n steps without waiting for frames (software GL in CI is very slow)
window.__Bot = Bot; window.__V = () => view3d; window.__inpRead = () => input.read('solo');
window.__step = (n) => { const m = G.match; if (!m) return; for (let i = 0; i < n; i++) { if (i % 8 === 7) { handleFx(m.takeFx()); const v = m.view(); G.view = v; if (G.rec) G.rec.frame(v); } G.ctrl.forEach((c, k) => { if (c === 'net') Object.assign(m.robots[k].input, G.guestIn); else if (c !== 'bot' && window.__in) Object.assign(m.robots[k].input, window.__in[k] || {}); }); G.bots.forEach((b) => b && b.update(DT)); m.step(); } };

function startMatch(setup) {
  dFullT = 0;
  // setup: { robots:[k,k], names:[a,b], ctrl:['p1'|'solo'|'p2'|'bot'|'net'], level, seed, you:[idx] }
  G.setup = setup;
  G.match = new Match({ robots: setup.robots, names: setup.names, seed: setup.seed || (Math.random() * 1e9) | 0, intro: setup.intro ?? 3, arena: setup.arena || 'box' });
  G.ctrl = setup.ctrl; G.you = setup.you || []; G.names = setup.names; G.careerFight = !!setup.career;
  if (setup.wear) WR.applyWear(G.match.robots[0], setup.wear);
  G.bots = setup.ctrl.map((c, i) => (c === 'bot' ? new Bot(G.match, i, setup.level || 'normal') : null));
  G.acc = 0; G.slow = 0; G.paused = false; G.overShown = false; G.lastIntro = -1; G.buf = null;
  G.rec = G.mode === 'demo' ? null : new Recorder(); stopReplay();
  view3d.setRobots(setup.robots.map((k, i) => ({ k, team: i })));
  view3d.camMode = G.mode === 'demo' ? 'tv' : store.get('cam', 'tv');
  hud.clear(); hud.root.classList.toggle('hidden', G.mode === 'demo');
  input.resetWeapons();
  input.setEnabled(G.mode !== 'demo');
  if (G.mode !== 'demo') sound.robots(2); else sound.stopRobots();
  helpText();
}
function guestStart(setup) {
  G.guestT0 = performance.now(); G.guestAsk = 0; G.guestSnaps = 0; G.setup = setup; G.match = null; G.buf = new SnapBuffer(); G.you = [1]; G.names = setup.names; G.overShown = false; G.lastIntro = -1;
  G.rec = new Recorder(); stopReplay();
  view3d.setRobots(setup.robots.map((k, i) => ({ k, team: i })));
  hud.clear(); hud.root.classList.remove('hidden');
  input.resetWeapons(); input.setEnabled(true); sound.robots(2); helpText();
}
function helpText() {
  const c = G.mode;
  const k1 = '<b>W A S D</b> DRIVE · <b>SPACE</b> WEAPON ON/OFF', k2 = '<b>ARROWS</b> DRIVE · <b>ENTER</b> WEAPON';
  hud.setHelp(c === 'duo' ? `RED: ${k1}<br>BLUE: ${k2}<br><b>C</b> CAMERA · <b>M</b> SLOW-MO · <b>F</b> FULL SCREEN · <b>P</b> PAUSE` : c === 'demo' ? '' : `${k1} (OR ARROWS + ENTER)<br><b>C</b> CAMERA · <b>M</b> SLOW-MO · <b>F</b> FULL SCREEN · ${c === 'bot' ? '<b>P</b> PAUSE' : '<b>P</b> LEAVE'}`);
}

function handleFx(list) {
  if (G.rec && list.length) G.rec.addFx(list, G.match ? G.match.t : G.view ? G.view.t : 0);
  for (const e of list) {
    if (e.k === 'hit' && e.t !== undefined && e.E > 2 && G.mode !== 'demo') hud.xrayInfo(e.t, (e.kind === 'weapon' ? 'WEAPON HIT ' : e.kind === 'ram' ? 'RAMMED ' : 'HIT THE WALL ') + Math.round(e.E) + ' J', 'hit');
    if (e.k === 'hit') {
      view3d.fxEvent(e); if (G.mode !== 'demo') sound.hit(e.E, e.kind);
      // slow motion on hits (setting), so there is time to read the damage view
      const sm = store.get('slowmo', 'big');
      if ((G.mode === 'bot' || G.mode === 'duo') && e.kind !== 'wall' && ((sm === 'big' && e.E > 28) || (sm === 'every' && e.E > 6))) G.slow = Math.max(G.slow, sm === 'every' ? 1.0 : 1.3);
    }
    else if (e.k === 'log') { if (G.mode !== 'demo') { hud.log(e, G.names); if (e.r >= 0 && (e.level === 'bad' || e.level === 'warn')) { const sm = shortMsg(e); hud.xrayInfo(e.r, sm.s, sm.c); } } }
    else if (e.k === 'dent' || e.k === 'crack' || e.k === 'zap') view3d.fxEvent(e);
    else if (e.k === 'go') { hud.big('FIGHT!', '', 900); if (G.mode !== 'demo') sound.horn(); }
    else if (e.k === 'over') { if (G.mode === 'demo') setTimeout(() => G.mode === 'demo' && demo(), 4000); else setTimeout(() => afterFight(e), 1800); }
  }
}

// ------------------------------------------------------------------ loop
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  const m = G.match;
  let view = null;
  if (G.replay) {
    const v = G.replay.tick(dt * (window.__rpSpeed || 1));
    if (v) { view3d.apply(v); view3d.frame(v, dt, 0); if (G.clipRec) G.clipRec.draw(); }
    const lbl = document.querySelector('.rp .slow'); if (lbl) lbl.style.opacity = G.replay.slow ? 1 : 0;
    if (G.replay.done) endReplay();
    return;
  }
  if (G.mode !== 'guest' && G.diagWait) { G.diagWait = 0; diag(''); }
  if (G.mode === 'guest') {
    view = G.buf && G.buf.get();
    // no picture from the host yet: ask it to send the snapshots the safe (reliable) way, and say so on screen
    const wait = (now - G.guestT0) / 1000;
    if (!view && wait > 4 && !G.guestAsk) { G.guestAsk = 1; G.net && G.net.send({ k: 'snapr' }, true); }
    if (!view && wait > 3) diag('WAITING FOR THE PICTURE FROM THE HOST… (' + Math.round(wait) + ' s, link: ' + (G.net ? G.net.mode : '-') + ')');
    else if (view && G.diagWait) { G.diagWait = 0; diag(''); }
    if (!view && wait > 3) G.diagWait = 1;
    if (view) {
      // send my stick 30 times a second
      if (now - G.lastSnap > 33) { G.lastSnap = now; const i = input.read('solo'); G.net && G.net.send({ k: 'in', ...i }, false); }
      // ping to the host once a second, shown under the clock
      if (now - (G.pingT || 0) > 1000) { G.pingT = now; G.net && G.net.send({ k: 'pi', t: now }, false); }
    }
  } else if (m) {
    if (!G.paused) {
      // read players
      G.ctrl.forEach((c, i) => {
        if (c === 'p1' || c === 'p2' || c === 'solo') Object.assign(m.robots[i].input, input.read(c === 'p1' ? 0 : c === 'p2' ? 1 : 'solo'));
        else if (c === 'net') Object.assign(m.robots[i].input, G.guestIn);
      });
      let scale = 1; if (G.slow > 0) { G.slow -= dt; scale = 0.22; }
      G.acc += dt * scale;
      let n = 0;
      while (G.acc >= DT && n < 14) { G.bots.forEach((b) => b && b.update(DT)); m.step(); G.acc -= DT; n++; }
      if (n >= 14) G.acc = 0;
    }
    view = m.view();
    const fx = m.takeFx();
    handleFx(fx);
    if (G.mode === 'host' && G.net) {
      if (fx.length) G.net.send({ k: 'fx', l: fx.map(slimFx) }, true);
      if (now - G.lastSnap > 33) { G.lastSnap = now; G.net.send({ k: 'snap', v: slimView(view, now) }, !!G.snapReliable); }
    }
  }
  if (TOUCH && now - (G.lastTouchUi || 0) > 150) { G.lastTouchUi = now; touch.setWeaponOn(input.weaponOn()); }
  if (view) try {
    G.view = view; perfTick(dt);
    if (G.rec) G.rec.frame(view);
    if (view.st === 'intro') { const n = Math.ceil(view.intro - view.t); if (n !== G.lastIntro && n > 0) { G.lastIntro = n; if (G.mode !== 'demo') sound.beep(660, 0.12, 0.15); } }
    view3d.apply(view);
    view3d.frame(view, dt, G.you[0] ?? 0);
    if (G.mode !== 'demo') { hud.update(view, G.you); sound.update(view); }
  } catch (e) { diagErr(e); }
  else view3d.frame({ r: [] }, dt, 0);
}
// problems shown on screen (a short line at the bottom), so a screenshot tells what went wrong
let diagEl = null, lastErr = '';
function diag(t) {
  if (!diagEl) { diagEl = document.createElement('div'); diagEl.id = 'diag'; document.body.appendChild(diagEl); }
  diagEl.textContent = t; diagEl.style.display = t ? 'block' : 'none';
}
function diagErr(e) {
  const t = 'ERROR: ' + ((e && (e.message || e.reason && e.reason.message || e.reason)) || e) + (e && e.stack ? ' @ ' + String(e.stack).split('\n').slice(1, 2).join('').trim().replace(/^at /, '').replace(location.origin, '') : '');
  clearTimeout(diagErr.tm); diagErr.tm = setTimeout(() => { lastErr = ''; diag(''); }, 15000);
  if (t === lastErr) return; lastErr = t; console.error(e); diag(t.slice(0, 220));
}
window.addEventListener('error', (e) => diagErr(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => diagErr(e.reason));
$('#cv').addEventListener('webglcontextlost', (e) => { e.preventDefault(); diag('THE GRAPHICS CARD DROPPED THE 3D PICTURE (WEBGL CONTEXT LOST). RELOAD THE PAGE; IF IT KEEPS HAPPENING, SET GRAPHICS TO LOW.'); });
const r4 = (x) => Math.round(x * 1e4) / 1e4;
// Snapshots for the guest. Debris is most of the bytes (PLA chips!), and most of it lies still: send only the
// pieces that moved, plus the list of ids that exist; a full set once a second in case a packet was lost.
const r3 = (x) => Math.round(x * 1e3) / 1e3;
let dSent = new Map(), dFullT = 0;
function slimView(v, now) {
  const full = now - dFullT > 1000; if (full) { dFullT = now; dSent = new Map(); }
  const d = [];
  for (const x of v.d) {
    const o = dSent.get(x.id), p = x.p.map(r3), q = x.q.map(r3);
    if (!full && o && Math.abs(o.p[0] - p[0]) + Math.abs(o.p[1] - p[1]) + Math.abs(o.p[2] - p[2]) < 0.002 && Math.abs(o.q[0] - q[0]) + Math.abs(o.q[1] - q[1]) + Math.abs(o.q[2] - q[2]) + Math.abs(o.q[3] - q[3]) < 0.01) continue;
    dSent.set(x.id, { p, q });
    d.push({ ...x, p, q, s: x.s && x.s.map(r3) });
  }
  return { ...v, r: v.r.map((s) => ({ ...s, p: s.p.map(r4), q: s.q.map(r4), wa: s.wa.map((a) => Math.round(a * 100) / 100), wpa: Math.round(s.wpa * 100) / 100 })), d, di: v.d.map((x) => x.id), dk: full ? 1 : 0 };
}
function slimFx(e) { const o = { ...e }; if (o.p) o.p = { x: r4(o.p.x), y: r4(o.p.y), z: r4(o.p.z) }; if (o.n) o.n = { x: r4(o.n.x), y: r4(o.n.y), z: r4(o.n.z) }; return o; }

// ------------------------------------------------------------------ menus
function screen(html, cls = 'dim') { ui.innerHTML = `<div class="screen ${cls}">${html}</div>`; const b = ui.querySelector('[autofocus]') || ui.querySelector('.btn.y'); if (b) setTimeout(() => b.focus(), 30); return ui.firstChild; }
function closeUi() { ui.innerHTML = ''; }

function demo() {
  G.mode = 'demo'; if (G.net) { G.net.close(); G.net = null; }
  const pick = () => DESIGN_KEYS[Math.floor(Math.random() * DESIGN_KEYS.length)];
  let a = pick(), b = pick(); if (a === 'doorstop' && b === 'doorstop') b = 'fang';
  startMatch({ robots: [a, b], names: [DESIGNS[a].name, DESIGNS[b].name], ctrl: ['bot', 'bot'], level: 'hard', intro: 1.5, arena: ARENA_KEYS[Math.floor(Math.random() * ARENA_KEYS.length)] });
  view3d.camMode = 'tv';
}

function home() {
  stopReplay();
  if (G.mode !== 'demo') demo();
  input.setEnabled(false);
  const el = screen(`
    <div class="home">
      <div class="logo"><span class="a">LAST BOT STANDING</span><span class="b">ARENA 2</span><span class="c">REAL PHYSICS · NO HIT POINTS</span></div>
      <div class="stripes" style="width:220px"></div>
      <div class="menu">
        <button class="btn y big" data-go="bot">FIGHT A BOT <small>1 PLAYER</small></button>
        <button class="btn red" data-go="duo">2 PLAYERS <small>ONE KEYBOARD</small></button>
        <button class="btn blue" data-go="online">ONLINE <small>WITH A FRIEND</small></button>
        <button class="btn y" data-go="career">CAREER <small>THE TOURNAMENT</small></button>
        <button class="btn ghost" data-go="garage">GARAGE <small>BUILD YOUR OWN</small></button>
        <button class="btn ghost" data-go="how">HOW IT WORKS</button>
      </div>
      <div class="tag">PROTOTYPE v0.1 · BACKGROUND: TWO BOTS FIGHTING LIVE</div>
    </div>
    <div class="corner"><button class="btn ghost sm" data-fs>FULL SCREEN (F)</button><button class="btn ghost sm" data-q>GRAPHICS: ${view3d.quality.toUpperCase()}</button><button class="btn ghost sm" data-s>SOUND: ${sound.on ? 'ON' : 'OFF'}</button></div>`, 'left');
  el.querySelector('[data-fs]').onclick = toggleFull;
  el.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => ({ bot: pickBot, duo: pickDuo, online, how, career, garage: () => garage(0) })[b.dataset.go]()));
  el.querySelector('[data-q]').onclick = (e) => { const q = view3d.quality === 'high' ? 'low' : 'high'; view3d.setQuality(q); store.set('quality', q); e.target.textContent = 'GRAPHICS: ' + q.toUpperCase(); store.set('qualityPicked', true); };
  el.querySelector('[data-s]').onclick = (e) => { sound.setOn(!sound.on); store.set('sound', sound.on); e.target.textContent = 'SOUND: ' + (sound.on ? 'ON' : 'OFF'); };
}

function stats(k) {
  // the same sums as the garage (garage.js analyze), so a robot shows the same numbers everywhere
  const d = DESIGNS[k], V = 3.8 * (d.battery ? d.battery.cells : 2);
  const speed = (V / d.drive.K) * d.wheelR * 0.94;
  const I = Math.min(V / d.drive.R, d.drive.Imax || 99);
  const push = Math.min(d.wheels.length * d.drive.K * I * d.drive.eta / d.wheelR, (d.mu || 0.95) * d.mass * 9.81);
  const E = d.weapon ? 0.5 * d.weapon.I * Math.pow(d.weapon.wFree * 0.95, 2) : 0;
  const arm = Object.values(d.armor).reduce((a, b) => a + b, 0);
  return [['TOP SPEED', speed / 4, speed.toFixed(1) + ' m/s'], ['PUSH', push / 5, push.toFixed(1) + ' N'], ['WEAPON', E / 110, d.weapon ? Math.round(E) + ' J' : '—'], ['ARMOR', arm / 600, Math.round(arm) + ' J'], ['DRIVE', d.wheels.length / 4, d.wheels.length + 'WD']];
}
function cardSets(sel) {
  const sets = [[1, 'SET 1 · FACTORY BUILDS · METAL'], [2, 'SET 2 · GARAGE BUILDS · 3D-PRINTED, BITS FLY OFF']];
  return sets.map(([n, t]) => `<div class="setlbl">${t}</div><div class="cards">${DESIGN_KEYS.filter((k) => (DESIGNS[k].set || 1) === n).map((k) => card(k, sel(k))).join('')}</div>`).join('')
    + `<div class="setlbl">YOUR GARAGE · BUILT BY YOU (EDIT IN GARAGE)</div><div class="cards">${MY_KEYS.map((k) => card(k, sel(k) + (isOk(k) ? '' : ' bad'))).join('')}</div>`;
}
function card(k, sel) {
  const d = DESIGNS[k];
  const blurb = d.custom ? (isOk(k) ? 'Your build. ' + (DESIGNS[k].mass * 1000).toFixed(0) + ' g.' : 'Over the weight or budget limit: fix it in the GARAGE.') : d.blurb;
  return `<button class="card ${sel || ''}" data-k="${k}"${d.custom && !isOk(k) ? ' disabled' : ''}><div class="who"></div><div class="wn">${d.weaponName}</div><div class="nm">${d.name}</div><p>${blurb}</p>${stats(k).map(([l, f, t]) => `<div class="stat"><span>${l}</span><div class="bar"><i style="width:${Math.round(Math.min(1, f) * 100)}%"></i></div><b>${t}</b></div>`).join('')}</button>`;
}

function arenaRow() {
  const cur = store.get('arena', 'box');
  return `<h3>ARENA</h3><div class="row" data-arena>${ARENA_KEYS.map((k) => `<button class="chip ${k === cur ? 'on' : ''}" data-k="${k}" title="${ARENAS[k].blurb}">${ARENAS[k].name}</button>`).join('')}</div><p class="g-note" data-arena-note>${ARENAS[cur].blurb}</p>`;
}
function bindArena(el) {
  el.querySelectorAll('[data-arena] [data-k]').forEach((b) => (b.onclick = () => { el.querySelectorAll('[data-arena] [data-k]').forEach((x) => x.classList.remove('on')); b.classList.add('on'); store.set('arena', b.dataset.k); const n = el.querySelector('[data-arena-note]'); if (n) n.textContent = ARENAS[b.dataset.k].blurb; }));
}
function slowmoRow() {
  const sm = store.get('slowmo', 'big');
  return `<h3>SLOW MOTION ON HITS <span class="tag">· TIME TO READ THE DAMAGE VIEW · KEY M IN THE FIGHT</span></h3><div class="row" data-sm>${[['off', 'OFF'], ['big', 'BIG HITS'], ['every', 'EVERY HIT']].map(([k, t]) => `<button class="chip ${k === sm ? 'on' : ''}" data-k="${k}">${t}</button>`).join('')}</div>`;
}
function pickBot() {
  let me = store.get('robot', 'fang'), foe = store.get('foe', 'thumper'), lvl = store.get('level2', 'easy');
  if (!isOk(me)) me = 'fang';
  const el = screen(`<div class="panel"><div class="spread"><h2>FIGHT A <span>BOT</span></h2><button class="btn ghost sm" data-back>← BACK</button></div>
    <h3>YOUR ROBOT</h3><div data-me>${cardSets((k) => (k === me ? 'on' : ''))}</div>
    <h3>BOT ROBOT</h3><div class="row" data-foe>${DESIGN_KEYS.map((k) => `<button class="chip ${k === foe ? 'on' : ''}" data-k="${k}">${DESIGNS[k].name}</button>`).join('')}<button class="chip" data-k="random">RANDOM</button></div>
    <h3>BOT LEVEL</h3><div class="row" data-lvl>${[['dummy', 'TARGET · DOESN’T FIGHT BACK'], ['easy', 'EASY'], ['normal', 'NORMAL'], ['hard', 'HARD']].map(([k, t]) => `<button class="chip ${k === lvl ? 'on' : ''}" data-k="${k}">${t}</button>`).join('')}</div>
    ${arenaRow()}
    ${slowmoRow()}
    <div class="row end" style="margin-top:18px"><button class="btn y big" data-go>FIGHT</button></div></div>`);
  bindArena(el);
  const group = (sel, set) => el.querySelectorAll(sel + ' [data-k]').forEach((b) => (b.onclick = () => { el.querySelectorAll(sel + ' [data-k]').forEach((x) => x.classList.remove('on')); b.classList.add('on'); set(b.dataset.k); }));
  group('[data-me]', (k) => (me = k)); group('[data-foe]', (k) => (foe = k)); group('[data-lvl]', (k) => (lvl = k)); group('[data-sm]', (k) => store.set('slowmo', k));
  el.querySelector('[data-back]').onclick = home;
  el.querySelector('[data-go]').onclick = () => {
    store.set('robot', me); store.set('foe', foe); store.set('level2', lvl);
    const f = foe === 'random' ? DESIGN_KEYS[Math.floor(Math.random() * 3)] : foe;
    G.mode = 'bot'; closeUi();
    startMatch({ robots: [me, f], names: ['YOU', (lvl === 'dummy' ? 'TARGET · ' : 'BOT · ') + DESIGNS[f].name], ctrl: ['solo', 'bot'], level: lvl, you: [0], arena: store.get('arena', 'box') });
  };
}

function pickDuo() {
  let a = store.get('robot', 'fang'), b = store.get('robot2', 'thumper');
  if (!isOk(a)) a = 'fang'; if (!isOk(b)) b = 'thumper';
  const el = screen(`<div class="panel"><div class="spread"><h2>2 PLAYERS · <span>ONE KEYBOARD</span></h2><button class="btn ghost sm" data-back>← BACK</button></div>
    <p>RED drives with <b>W A S D</b> and switches the weapon with <b>SPACE</b>. BLUE drives with the <b>ARROWS</b> and uses <b>ENTER</b>. Two gamepads work too.</p>
    <h3 style="color:var(--red)">RED · PLAYER 1</h3><div data-a>${cardSets((k) => (k === a ? 'on' : ''))}</div>
    <h3 style="color:var(--blue)">BLUE · PLAYER 2</h3><div data-b>${cardSets((k) => (k === b ? 'on p2' : ''))}</div>
    ${arenaRow()}
    ${slowmoRow()}
    <div class="row end" style="margin-top:18px"><button class="btn y big" data-go>FIGHT</button></div></div>`);
  el.querySelectorAll('[data-sm] [data-k]').forEach((b) => (b.onclick = () => { el.querySelectorAll('[data-sm] [data-k]').forEach((x) => x.classList.remove('on')); b.classList.add('on'); store.set('slowmo', b.dataset.k); }));
  bindArena(el);
  const group = (sel, set, cls) => el.querySelectorAll(sel + ' [data-k]').forEach((x) => (x.onclick = () => { el.querySelectorAll(sel + ' [data-k]').forEach((y) => y.classList.remove('on', 'p2')); x.classList.add('on'); if (cls) x.classList.add(cls); set(x.dataset.k); }));
  group('[data-a]', (k) => (a = k)); group('[data-b]', (k) => (b = k), 'p2');
  el.querySelector('[data-back]').onclick = home;
  el.querySelector('[data-go]').onclick = () => { store.set('robot', a); store.set('robot2', b); G.mode = 'duo'; closeUi(); startMatch({ robots: [a, b], names: ['RED', 'BLUE'], ctrl: ['p1', 'p2'], you: [0, 1], arena: store.get('arena', 'box') }); };
}

// ---------------------------------------------------------------- GARAGE: your own robot from real parts
const GTUT = [
  ['FRAME LAYOUT', 'Start with the frame: a BAR SPINNER, a DRUM or a FLIPPER. Each one needs different things: the GUIDE tab tells you what.'],
  ['WEIGHT AND BUDGET', 'The two bars on the right must stay green: 500 g and the parts budget. You can’t have the best of everything, so decide what your robot is good at.'],
  ['REAL PARTS', 'Every part has its real datasheet numbers. Press ? next to a section to learn what RPM, stall current, KV, mAh and C mean.'],
  ['INSIDE: PARTS AND WIRES', 'In the INSIDE tab drag the battery and the boards where you want them, and drag the round handles to route the wires. Heavy parts move the balance; a wire close to a panel can be cut by a dent; a part close to the edge gets hit first.'],
  ['CHECKLIST', 'The checklist shows what your robot still needs. When it’s green: SAVE + TEST FIGHT.'],
];
function garage(slot, tab, opt) {
  const all = slots(); let b = GR.clone(opt ? opt.build : all[slot]); GR.autoPlace(b);
  const usd0 = opt ? GR.analyze(opt.build).usd : 0;
  let curTab = tab || store.get('garageTab', 'parts'), sel = 'battery', help = {};
  const P = GR.PARTS;
  const chips = (key, opts, cur) => `<div class="row g-row" data-opt="${key}">${opts.map(([k, t]) => `<button class="chip ${String(k) === String(cur) ? 'on' : ''}" data-k="${k}">${t}</button>`).join('')}</div>`;
  const pick = (key, list, cur, cols) => `<table class="pick" data-opt="${key}"><tr>${cols.map((c) => `<th>${c[0]}</th>`).join('')}<th>g</th><th>$</th></tr>${Object.entries(list).map(([k, x]) => `<tr class="${String(k) === String(cur) ? 'on' : ''}" data-k="${k}">${cols.map((c) => `<td>${c[1](x)}</td>`).join('')}<td>${x.g}</td><td>${x.usd}</td></tr>`).join('')}</table>${list[cur] && list[cur].note ? `<p class="g-note">${list[cur].note}</p>` : ''}`;
  const sec = (title, hk, body) => `<h3>${title}${hk ? ` <button class="qm" data-help="${hk}">?</button>` : ''}</h3>${hk && help[hk] ? `<p class="g-help">${GR.SPEC_HELP[hk]}</p>` : ''}${body}`;
  const partsTab = () => {
    const L = b.layout, spin = L !== 'wedge';
    const armorRows = Object.keys(GR.GROUPS).map((g) => { const [m, t] = b.armor[g]; return `<h4>${GR.GROUP_NAMES[g]}</h4>${chips('mat:' + g, Object.entries(GR.MATERIALS).map(([k, x]) => [k, x.short]), m)}${chips('t:' + g, GR.MATERIALS[m].t.map((x) => [x, x + ' mm']), t)}`; }).join('');
    return `<h3>NAME</h3><input class="txt" data-nm maxlength="12" value="${(b.name || '').toUpperCase()}">`
      + sec('FRAME LAYOUT', null, chips('layout', Object.entries(GR.LAYOUTS).map(([k, x]) => [k, x.name]), L))
      + sec('FRAME MATERIAL', 'frame', chips('frame', Object.entries(GR.FRAMES).map(([k, x]) => [k, x.name]), b.frame) + `<p class="g-note">${GR.FRAMES[b.frame].note}</p>`)
      + sec('ARMOR', 'armor', armorRows)
      + sec('DRIVE MOTORS', 'drive', pick('drive', P.DRIVE_MOTORS, b.drive, [['MOTOR', (x) => x.name], ['RPM', (x) => x.rpm], ['STALL', (x) => x.stall + ' A'], ['RATED', (x) => x.v + ' V']]))
      + sec('DRIVE ESC', 'desc', pick('desc', P.DRIVE_ESCS, b.desc, [['ESC', (x) => x.name], ['PER SIDE', (x) => x.amps + ' A']]))
      + sec('WHEELS', 'wheels', pick('wheels', P.WHEELS, b.wheels, [['WHEEL', (x) => x.name], ['GRIP', (x) => x.mu]]))
      + sec('BATTERY', 'battery', pick('battery', P.BATTERIES, b.battery, [['PACK', (x) => x.name], ['VOLTS', (x) => (x.s * 3.7).toFixed(1)], ['MAX A', (x) => Math.round(x.mah * x.c / 1000)]]))
      + (spin ? sec('WEAPON MOTOR', 'wmotor', pick('wmotor', P.WEAPON_MOTORS, b.wmotor, [['MOTOR', (x) => x.name], ['KV', (x) => x.kv], ['Ω', (x) => x.rm], ['MAX A', (x) => x.imax]]))
        + sec('WEAPON ESC', 'wesc', pick('wesc', P.WEAPON_ESCS, b.wesc, [['ESC', (x) => x.name], ['AMPS', (x) => x.amps]]))
        + sec('BELT', 'belt', chips('belt', Object.entries(P.BELTS).map(([k, x]) => [k, x.name]), b.belt))
        + sec('WEAPON', 'weapon', chips('wmat', Object.entries(P.WEAPON_MATS).map(([k, x]) => [k, x.name]), b.wmat)
          + (L === 'bar' ? `<h4>LENGTH</h4>${chips('bar.len', P.BAR_LEN.map((x) => [x, x + ' mm']), b.bar.len)}<h4>THICKNESS</h4>${chips('bar.t', P.BAR_T.map((x) => [x, x + ' mm']), b.bar.t)}`
            : `<h4>DIAMETER</h4>${chips('drum.d', P.DRUM_D.map((x) => [x, 'Ø' + x + ' mm']), b.drum.d)}<h4>WIDTH</h4>${chips('drum.w', P.DRUM_W.map((x) => [x, x + ' mm']), b.drum.w)}<h4>WALL</h4>${chips('drum.wall', P.DRUM_WALL.map((x) => [x, x + ' mm']), b.drum.wall)}`))
        : sec('FLIPPER', null, pick('flip', P.FLIPPERS, b.flip, [['FLIPPER', (x) => x.name], ['FORCE', (x) => x.torque + ' N·m']])));
  };
  // ---- the INSIDE tab: a top view of the frame in mm (robot front up)
  const layoutSvg = (a) => {
    const G = GR.frameGeom(b), X = (x) => (-x * 1000).toFixed(1), Z = (z) => (z * 1000).toFixed(1);
    const rect = (x0, x1, z0, z1, attrs) => `<rect x="${Z(z0)}" y="${X(x1)}" width="${((z1 - z0) * 1000).toFixed(1)}" height="${((x1 - x0) * 1000).toFixed(1)}" ${attrs}/>`;
    let s = '';
    const d0 = DESIGNS[GR.LAYOUTS[b.layout].base], ch = d0.shapes.find((q) => q.tag === 'chassis');
    // weapon
    if (b.layout === 'bar') { const r = b.bar.len / 2000; s += `<circle cx="0" cy="${X(0.085)}" r="${(r * 1000).toFixed(1)}" class="sweep"/>` + rect(0.085 - 0.01, 0.085 + 0.01, -r, r, 'class="wpn"'); }
    if (b.layout === 'drum') { const ro = b.drum.d / 2000, W = b.drum.w / 2000, c = 0.051 + ro; s += rect(c - ro, c + ro, -W, W, 'class="wpn"'); }
    if (b.layout === 'wedge') { const h = d0.wedge.hinge[0]; s += rect(h, d0.wedge.tip[0], -ch.h[2], ch.h[2], 'class="wpn"'); }
    // rails and wheels
    for (const q of d0.shapes.filter((q) => q.tag === 'rail')) s += rect(q.c[0] - q.h[0], q.c[0] + q.h[0], q.c[2] - q.h[2], q.c[2] + q.h[2], 'class="rail"');
    for (const w of G.wheels) s += rect(w.x - w.r, w.x + w.r, w.z - w.w / 2, w.z + w.w / 2, 'class="whl"');
    // frame
    s += rect(G.cx - G.hx, G.cx + G.hx, -G.hz, G.hz, 'class="frm"') + rect(G.room.x0, G.room.x1, G.room.z0, G.room.z1, 'class="room"');
    for (const k of G.keep) s += rect(k.x0, k.x1, k.z0, k.z1, 'class="keep"') + `<text x="${Z((k.z0 + k.z1) / 2)}" y="${X((k.x0 + k.x1) / 2)}" class="kl">${k.name.replace(' MOTOR', '').replace('WEAPON ', 'WPN ').replace('FLIPPER ', 'FLIP ')}</text>`;
    // wires (under the parts), then the parts, then the wire handles on top
    const risk = Object.fromEntries(GR.wireRisk(b).map((r) => [r.id, r])), WL = GR.wireList(b), dang = (w) => risk[w.id] && risk[w.id].gap < 0.009 && risk[w.id].face;
    for (const w of WL) s += `<polyline points="${w.pts.map((p) => Z(p[1]) + ',' + X(p[0])).join(' ')}" class="wire w-${w.kind} ${dang(w) ? 'risk' : ''}"/>`;
    const bad = new Set(GR.placeIssues(b).map((i) => i.k));
    for (const k of GR.compList(b)) {
      const r = GR.rectOf(b, k);
      s += `<g class="comp c-${k} ${bad.has(k) ? 'bad' : ''} ${sel === k ? 'sel' : ''}" data-drag="comp:${k}">` + rect(r.x0, r.x1, r.z0, r.z1, '') + `<text x="${Z((r.z0 + r.z1) / 2)}" y="${X((r.x0 + r.x1) / 2)}">${{ battery: 'LIPO', esc: 'ESC', wesc: 'W-ESC', rx: 'RX' }[k]}</text></g>`;
    }
    for (const w of WL) {
      const h = w.kind === 'antenna' ? w.b : w.mid, dg = dang(w);
      s += `<circle cx="${Z(h[1])}" cy="${X(h[0])}" r="2.4" class="hdl ${dg ? 'risk' : ''}" data-drag="${w.kind === 'antenna' ? 'ant' : 'wire:' + w.id}"><title>${w.name}${dg ? ' — ' + Math.round(risk[w.id].gap * 1000) + ' mm from the ' + risk[w.id].face + ' panel' : ''}</title></circle>`;
    }
    // centre of mass (the simulation's body origin) and the axle
    const cg = a.shift;
    if (G.wheels.length === 2) s += `<line x1="-80" x2="80" y1="${X(G.wheels[0].x)}" y2="${X(G.wheels[0].x)}" class="axle"/>`;
    s += `<g class="cog" transform="translate(${Z(cg[1])},${X(cg[0])})"><circle r="4"/><path d="M-4 0H4M0 -4V4"/></g>`;
    const front = b.layout === 'bar' ? 0.085 + b.bar.len / 2000 : b.layout === 'drum' ? 0.051 + b.drum.d / 1000 : d0.wedge.tip[0];
    const back = Math.min(G.cx - G.hx, ...G.wheels.map((w) => w.x - w.r)) - 0.008, top = -(front * 1000 + 14);
    return `<svg class="g-svg" viewBox="-100 ${top.toFixed(0)} 200 ${(-back * 1000 - top).toFixed(0)}" data-svg>${s}<text x="0" y="${(top + 8).toFixed(0)}" class="front">▲ FRONT</text></svg>`;
  };
  const insideTab = (a) => `<div class="g-inside">${layoutSvg(a)}<div class="g-legend">
      <p><b>DRAG</b> the battery and the boards. <b>DOUBLE-CLICK</b> one to turn it 90°. Drag the <b>round handles</b> to route the wires.</p>
      <p><span class="lgs l-power"></span>POWER <span class="lgs l-motor"></span>MOTORS <span class="lgs l-signal"></span>SIGNAL <span class="lgs l-antenna"></span>ANTENNA <span class="lgs l-risk"></span>CLOSE TO A PANEL</p>
      <p>⊕ = CENTRE OF MASS${b.layout === 'bar' ? ' · the line is the wheel axle: keep ⊕ just in front of it' : ''}. A dent pushes panels in by up to ~18 mm: what sits close to a panel gets crushed or cut first.</p>
      <div class="row" style="gap:6px"><button class="btn ghost sm" data-rot>TURN ${GR.COMP_NAMES[sel]} 90°</button><button class="btn ghost sm" data-unroute>STRAIGHTEN ALL WIRES</button><button class="btn ghost sm" data-autoplace>DEFAULT LAYOUT</button></div></div></div>`;
  const guideTab = (a) => `<h3>WHAT A ${GR.LAYOUTS[b.layout].short} NEEDS</h3><ul class="g-guide">${GR.LAYOUTS[b.layout].guide.map((t) => `<li>${t}</li>`).join('')}</ul>
      <h3>YOUR CHECKLIST</h3><ul class="g-check">${a.checks.map((c) => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '✗'} ${c.t}</li>`).join('')}</ul>
      <h3>WHAT THE NUMBERS MEAN</h3><dl class="g-dl">${Object.entries(GR.SPEC_HELP).map(([k, t]) => `<dt>${{ drive: 'DRIVE MOTORS', desc: 'DRIVE ESC', wheels: 'WHEELS', battery: 'BATTERY', wmotor: 'WEAPON MOTOR', wesc: 'WEAPON ESC', belt: 'BELT', weapon: 'WEAPON', armor: 'ARMOR', frame: 'FRAME' }[k]}</dt><dd>${t}</dd>`).join('')}</dl>
      <button class="btn ghost sm" data-tut>SHOW THE TUTORIAL AGAIN</button>`;
  let el, a;
  const sideHtml = () => {
    const bar = (v, max, unit, bad) => `<div class="g-meter ${bad ? 'over' : ''}"><i style="width:${Math.min(100, (v / max) * 100)}%"></i><b>${v} ${unit} / ${max} ${unit}</b></div>`;
    const spin = b.layout !== 'wedge';
    const st = [['TOP SPEED', a.speed / 3, a.speed.toFixed(2) + ' m/s'], ['PUSH', a.push / 6, a.push.toFixed(1) + ' N'], ['WEAPON', a.wpnE / 110, spin ? Math.round(a.wpnE) + ' J' : 'FLIPPER'], ['SPIN-UP', spin ? 1 - Math.min(1, a.spin / 3.5) : 0, spin ? a.spin.toFixed(1) + ' s' : '—'], ['ARMOR', a.armorJ / 600, a.armorJ + ' J'], ['BATTERY', a.minutes / 8, a.minutes.toFixed(1) + ' min']];
    const nOk = a.checks.filter((c) => c.ok).length;
    const cost = opt ? Math.max(0, a.usd - usd0) : 0;
    return `${opt ? `<div class="g-money">CAREER MONEY <b>$${opt.money}</b> · THESE CHANGES COST <b class="${cost > opt.money ? 'no' : ''}">$${cost}</b><small>New parts cost the difference in price; parts you take out are not refunded.</small></div>` : ''}<h3>WEIGHT</h3>${bar(a.g, GR.MAX_G, 'g', a.g > GR.MAX_G)}<h3>PARTS BUDGET</h3>${bar(a.usd, GR.BUDGET, '$', a.usd > GR.BUDGET)}
      <div class="g-stats">${st.map(([l, f, t]) => `<div class="stat"><span>${l}</span><div class="bar"><i style="width:${Math.round(Math.max(0, Math.min(1, f)) * 100)}%"></i></div><b>${t}</b></div>`).join('')}</div>
      <div class="g-cl ${nOk === a.checks.length ? 'all' : ''}" data-gotab="guide">CHECKLIST ${nOk}/${a.checks.length}${a.checks.filter((c) => !c.ok).slice(0, 3).map((c) => `<div>✗ ${c.t}</div>`).join('')}</div>
      <div class="g-warn">${a.warnings.map((w) => `<div class="${w.lvl}">${w.t}</div>`).join('') || '<div class="ok">READY TO FIGHT</div>'}</div>
      <details class="g-bill"><summary>PARTS LIST</summary>${a.lines.map((l) => `<div><span>${l.name}</span><b>${Math.round(l.g)} g · $${Math.round(l.usd)}</b></div>`).join('')}</details>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn ghost sm" data-reset>RESET TO STOCK</button><button class="btn y" data-save ${a.ok ? '' : 'disabled'}>${opt ? 'BUY + SAVE' : 'SAVE'}</button>${opt ? '' : `<button class="btn red" data-test ${a.ok ? '' : 'disabled'}>SAVE + TEST FIGHT</button>`}</div>`;
  };
  const save = () => { const s2 = slots(); s2[slot] = { ...GR.clone(b), name: (b.name || SLOT_NAMES[slot]).toUpperCase() }; store.set('garage', s2); registerSlots(); };
  const bindSide = () => {
    const sd = el.querySelector('.g-side');
    sd.querySelector('[data-reset]').onclick = () => { b = { ...GR.stock(b.layout), name: b.name }; draw(); };
    sd.querySelector('[data-save]').onclick = () => { const an = GR.analyze(b); if (!an.ok) return; if (opt) { opt.save({ ...GR.clone(b), name: (b.name || 'MY ROBOT').toUpperCase() }, Math.max(0, an.usd - usd0)); return; } save(); hud.toast('SAVED'); garage(slot, curTab); };
    const tb = sd.querySelector('[data-test]'); if (tb) tb.onclick = () => {
      if (!GR.analyze(b).ok) return; save(); const k = 'my' + slot; store.set('robot', k);
      G.mode = 'bot'; closeUi(); startMatch({ robots: [k, 'thumper'], names: ['YOU', 'TARGET · THUMPER'], ctrl: ['solo', 'bot'], level: 'dummy', you: [0] });
    };
    sd.querySelector('[data-gotab]').onclick = () => { curTab = 'guide'; draw(); };
  };
  const refreshInside = () => { a = GR.analyze(b); el.querySelector('[data-svg]').outerHTML = layoutSvg(a); el.querySelector('.g-side').innerHTML = sideHtml(); bindSide(); bindSvg(); };
  const bindSvg = () => {
    const svg = el.querySelector('[data-svg]'); if (!svg) return;
    svg.querySelectorAll('[data-drag]').forEach((n) => {
      n.onpointerdown = (ev) => {
        ev.preventDefault();
        const what = n.dataset.drag, m = svg.getScreenCTM().inverse();
        const pt = (e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(m); return [-q.y / 1000, q.x / 1000]; };
        const p0 = pt(ev);
        let orig = null;
        if (what.startsWith('comp:')) { sel = what.slice(5); orig = b.place[sel].slice(); }
        const mv = (e) => {
          const p = pt(e), sn = (x) => Math.round(x * 1000) / 1000;
          const R = GR.frameGeom(b).room, cl = (q) => [sn(Math.max(R.x0, Math.min(R.x1, q[0]))), sn(Math.max(R.z0, Math.min(R.z1, q[1])))];
          if (what.startsWith('comp:')) b.place[sel] = [sn(orig[0] + p[0] - p0[0]), sn(orig[1] + p[1] - p0[1]), orig[2] || 0];
          else if (what === 'ant') b.ant = cl(p);
          else { b.wires = b.wires || {}; b.wires[what.slice(5)] = cl(p); }
          refreshInside();
        };
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); refreshInside(); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
        if (what.startsWith('comp:')) refreshInside();
      };
      if (n.dataset.drag.startsWith('comp:')) n.ondblclick = () => { const k = n.dataset.drag.slice(5); b.place[k][2] = b.place[k][2] ? 0 : 1; sel = k; refreshInside(); };
    });
  };
  const draw = () => {
    store.set('garageTab', curTab);
    a = GR.analyze(b);
    const sc = el ? (el.querySelector('.g-main') || {}).scrollTop || 0 : 0;
    el = screen(`<div class="panel garage"><div class="spread"><h2>GARAGE · <span>BUILD YOUR OWN</span></h2><div class="row" style="gap:8px"><button class="btn ghost sm" data-tut>? HOW TO BUILD</button><button class="btn ghost sm" data-back>← BACK</button></div></div>
      ${opt ? '<p class="g-note">CAREER: you are changing your tournament robot.</p>' : `<div class="row" data-slot>${all.map((x, i) => `<button class="chip ${i === slot ? 'on' : ''}" data-k="${i}">SLOT ${i + 1} · ${(x.name || '').toUpperCase()}</button>`).join('')}</div>`}
      <div class="g-grid"><div><div class="g-tabs">${[['parts', 'PARTS'], ['inside', 'INSIDE: LAYOUT + WIRING'], ['guide', 'GUIDE + CHECKLIST']].map(([k, t]) => `<button class="chip ${k === curTab ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>
        <div class="g-main">${curTab === 'parts' ? partsTab() : curTab === 'inside' ? insideTab(a) : guideTab(a)}</div></div>
      <div class="g-side">${sideHtml()}</div></div></div>`);
    el.querySelector('.g-main').scrollTop = sc;
    el.querySelector('[data-back]').onclick = opt ? opt.back : home;
    el.querySelectorAll('[data-tut]').forEach((x) => (x.onclick = () => tutorial(0)));
    el.querySelectorAll('[data-slot] [data-k]').forEach((x) => (x.onclick = () => garage(+x.dataset.k, curTab)));
    el.querySelectorAll('[data-tab]').forEach((x) => (x.onclick = () => { curTab = x.dataset.tab; el.querySelector('.g-main').scrollTop = 0; draw(); }));
    if (opt) { const r2 = el.querySelector('[data-opt="layout"]'); if (r2) r2.insertAdjacentHTML('afterend', '<p class="g-note">Changing the frame builds a fresh robot (no damage), at the price difference.</p>'); }
    el.querySelectorAll('[data-help]').forEach((x) => (x.onclick = () => { help[x.dataset.help] = !help[x.dataset.help]; draw(); }));
    const nm = el.querySelector('[data-nm]'); if (nm) nm.oninput = (e) => (b.name = e.target.value.toUpperCase().replace(/[^A-Z0-9 _-]/g, '').slice(0, 12));
    el.querySelectorAll('[data-opt]').forEach((row) => row.querySelectorAll('[data-k]').forEach((x) => (x.onclick = () => {
      const [what, g] = row.dataset.opt.split(':'), v = x.dataset.k;
      if (what === 'layout') { if (v !== b.layout) b = { ...GR.stock(v), name: b.name, armor: b.armor }; }
      else if (what === 'mat') { const ts = GR.MATERIALS[v].t; const cur = b.armor[g][1]; b.armor[g] = [v, ts.reduce((p, q) => (Math.abs(q - cur) < Math.abs(p - cur) ? q : p), ts[0])]; }
      else if (what === 't') b.armor[g][1] = +v;
      else if (what.includes('.')) { const [o, f] = what.split('.'); b[o][f] = +v; }
      else if (what === 'belt') b.belt = +v;
      else b[what] = v;
      GR.autoPlace(b);
      draw();
    })));
    const ins = el.querySelector('.g-inside');
    if (ins) {
      ins.querySelector('[data-rot]').onclick = () => { b.place[sel][2] = b.place[sel][2] ? 0 : 1; refreshInside(); };
      ins.querySelector('[data-unroute]').onclick = () => { b.wires = {}; delete b.ant; refreshInside(); };
      ins.querySelector('[data-autoplace]').onclick = () => { b.place = null; b.wires = {}; delete b.ant; GR.autoPlace(b); refreshInside(); };
      bindSvg();
    }
    bindSide();
  };
  const tutorial = (i) => {
    const old = document.querySelector('.g-tut'); if (old) old.remove();
    if (i >= GTUT.length) { store.set('garageTut', true); return; }
    const t = document.createElement('div'); t.className = 'g-tut';
    t.innerHTML = `<div class="box"><div class="n">${i + 1} / ${GTUT.length}</div><h3>${GTUT[i][0]}</h3><p>${GTUT[i][1]}</p><div class="row end" style="gap:8px"><button class="btn ghost sm" data-skip>SKIP</button><button class="btn y sm" data-next>${i === GTUT.length - 1 ? 'GOT IT' : 'NEXT'}</button></div></div>`;
    ui.appendChild(t);
    if (i === 3 && curTab !== 'inside') { curTab = 'inside'; draw(); ui.appendChild(t); }
    if (i === 4 && curTab !== 'guide') { curTab = 'guide'; draw(); ui.appendChild(t); }
    t.querySelector('[data-next]').onclick = () => tutorial(i + 1);
    t.querySelector('[data-skip]').onclick = () => tutorial(GTUT.length);
    t.querySelector('[data-next]').focus();
  };
  draw();
  if (!store.get('garageTut', false)) tutorial(0);
}

// ---------------------------------------------------------------- CAREER: tournament with repairs
function careerGet() { const c = store.get('career', null); return c && c.v === 1 ? c : null; }
function careerSet(c) { store.set('career', c); }
function careerReg(c) { CA.registerField(c); if (c.build) { const d = GR.register('cr', c.build); d.name = (c.build.name || 'MY ROBOT').toUpperCase(); } }
function careerPrices(c) {
  if (!c.build) return {};
  const L = GR.bill(GR.autoPlace(GR.clone(c.build))), find = (re) => { const l = L.find((x) => re.test(x.name)); return l ? l.usd : undefined; };
  const panels = {}; for (const f of ['top', 'bottom', 'front', 'back', 'left', 'right']) { const l = L.find((x) => x.name.startsWith(f.toUpperCase() + ' ARMOR')); if (l) panels[f] = Math.max(3, l.usd + 3); }
  return { motor: find(/ MOTOR: /), battery: find(/LIPO/), wmotor: find(/OUTRUNNER/), weapon: find(/ BAR | DRUM /), panels };
}
function career() {
  const c = careerGet();
  if (!c) return careerNew();
  careerReg(c);
  if (!c.alive) return careerEnd(c);
  pitStop(c);
}
function careerNew() {
  let me = isOk(store.get('robot', 'fang')) ? store.get('robot', 'fang') : 'fang', lvl = 'normal';
  const el = screen(`<div class="panel"><div class="spread"><h2>CAREER · <span>THE TOURNAMENT</span></h2><button class="btn ghost sm" data-back>← BACK</button></div>
    <p>Eight robots, three knockout rounds: quarter-final, semi-final, final. <b>Your robot keeps its damage between fights.</b> Prize money pays for repairs and for better parts in the garage. Lose once and the season is over.</p>
    <h3>YOUR ROBOT</h3><div data-me>${cardSets((k) => (k === me ? 'on' : ''))}</div>
    <h3>OPPONENTS</h3><div class="row" data-lvl>${[['easy', 'EASY'], ['normal', 'NORMAL'], ['hard', 'HARD']].map(([k, t]) => `<button class="chip ${k === lvl ? 'on' : ''}" data-k="${k}">${t}</button>`).join('')}</div>
    <p class="g-note">You start with $${CA.START_MONEY}. Wins pay $${CA.PRIZE.win.join(' / $')} (+$${CA.PRIZE.ko} for a knockout), a loss pays $${CA.PRIZE.lose}.</p>
    <div class="row end" style="margin-top:18px"><button class="btn y big" data-go>START THE SEASON</button></div></div>`);
  el.querySelectorAll('[data-me] [data-k]').forEach((b) => (b.onclick = () => { el.querySelectorAll('[data-me] [data-k]').forEach((x) => x.classList.remove('on')); b.classList.add('on'); me = b.dataset.k; }));
  el.querySelectorAll('[data-lvl] [data-k]').forEach((b) => (b.onclick = () => { el.querySelectorAll('[data-lvl] [data-k]').forEach((x) => x.classList.remove('on')); b.classList.add('on'); lvl = b.dataset.k; }));
  el.querySelector('[data-back]').onclick = home;
  el.querySelector('[data-go]').onclick = () => {
    const bld = buildOf(me), c = CA.newCareer(bld ? 'cr' : me, lvl);
    if (bld) c.build = GR.clone(bld);
    careerSet(c); career();
  };
}
function bracketHtml(c) {
  const R = [c.order, ...c.rounds], nm = (i) => `<span class="${i === 0 ? 'you' : ''}">${c.field[i].name}</span>`;
  const cols = [0, 1, 2, 3].map((r) => {
    const ids = R[r]; if (!ids) return `<div class="bcol"><h4>${['QUARTER-FINALS', 'SEMI-FINALS', 'FINAL', 'CHAMPION'][r]}</h4><div class="tbd">…</div></div>`;
    const out = []; if (r === 3) out.push(`<div class="bm champ">${nm(ids[0])}</div>`); else for (let i = 0; i < ids.length; i += 2) out.push(`<div class="bm">${nm(ids[i])}<i>vs</i>${nm(ids[i + 1])}</div>`);
    return `<div class="bcol"><h4>${['QUARTER-FINALS', 'SEMI-FINALS', 'FINAL', 'CHAMPION'][r]}</h4>${out.join('')}</div>`;
  });
  return `<div class="bracket">${cols.join('')}</div>`;
}
function pitStop(c) {
  hud.root.classList.add('hidden'); input.setEnabled(false); sound.stopRobots();
  const d = DESIGNS[c.robot], opp = CA.opponent(c), ar = CA.arenaFor(c), lvl = CA.botLevel(c);
  const list = c.wear ? WR.repairList(d, c.wear, careerPrices(c)) : [];
  const sel = new Set(list.filter((r) => r.must).map((r) => r.id));
  const draw = () => {
    const cost = list.filter((r) => sel.has(r.id)).reduce((s, r) => s + r.cost, 0);
    const el = screen(`<div class="panel career"><div class="spread"><h2>PIT STOP · <span>SEASON ${c.season}</span></h2><div class="row" style="gap:8px"><span class="money">$${c.money}</span><button class="btn ghost sm" data-menu>MENU</button></div></div>
      ${bracketHtml(c)}
      <div class="g-grid"><div>
        <h3>YOUR ROBOT · ${d.name}</h3>
        ${list.length ? `<p class="g-note">Tick what you want fixed. Whatever you don’t fix goes into the next fight as it is.</p><div class="rep">${list.map((r) => `<label class="${r.must ? 'must' : ''}"><input type="checkbox" data-r="${r.id}" ${sel.has(r.id) ? 'checked' : ''} ${r.must ? 'disabled' : ''}> <span>${r.name}</span><b>$${r.cost}</b></label>`).join('')}</div>
          <div class="row" style="gap:8px;margin-top:8px"><button class="btn ghost sm" data-all>SELECT ALL ($${list.reduce((s, r) => s + r.cost, 0)})</button><button class="btn y sm" data-fix ${cost ? '' : 'disabled'}>REPAIR SELECTED · $${cost}</button></div>` : '<p class="g-note">Nothing to fix: the robot is as good as new.</p>'}
        ${c.build ? '<div class="row" style="margin-top:12px"><button class="btn ghost" data-gar>UPGRADE IN THE GARAGE</button></div>' : ''}
      </div><div class="g-side">
        <h3>NEXT: ${CA.ROUND_NAMES[c.round]}</h3>
        <div class="nextf"><div class="nm">${opp.name}</div><div class="sub">${DESIGNS[opp.key].weaponName} · ${opp.build ? 'GARAGE BUILD' : 'FACTORY ' + DESIGNS[opp.key].name} · DRIVER: ${lvl.toUpperCase()}</div><div class="sub">ARENA: ${ARENAS[ar].name}</div></div>
        <p class="g-note">Win: $${CA.PRIZE.win[c.round]} (+$${CA.PRIZE.ko} for a KO). Lose: $${CA.PRIZE.lose} and the season is over.</p>
        ${list.some((r) => r.must && !sel.has(r.id)) ? '' : ''}
        <div class="row end" style="margin-top:14px"><button class="btn y big" data-go>FIGHT</button></div>
        ${c.log.length ? `<h3>THIS SEASON</h3><div class="slog">${c.log.map((l) => `<div>${CA.ROUND_NAMES[l.round]} vs ${l.opp}: <b class="${l.won ? 'w' : 'l'}">${l.won ? 'WON' : 'LOST'}${l.ko ? ' BY KO' : ''}</b> +$${l.prize}</div>`).join('')}</div>` : ''}
        <button class="btn ghost sm" data-quit style="margin-top:14px">ABANDON THE CAREER</button>
      </div></div></div>`);
    el.querySelector('[data-menu]').onclick = home;
    el.querySelectorAll('[data-r]').forEach((x) => (x.onchange = () => { if (x.checked) sel.add(x.dataset.r); else sel.delete(x.dataset.r); draw(); }));
    const all = el.querySelector('[data-all]'); if (all) all.onclick = () => { list.forEach((r) => sel.add(r.id)); draw(); };
    const fix = el.querySelector('[data-fix]');
    if (fix) fix.onclick = () => {
      const items = list.filter((r) => sel.has(r.id)), sum = items.reduce((s, r) => s + r.cost, 0);
      if (sum > c.money && !items.every((r) => r.must)) { hud.toast('NOT ENOUGH MONEY'); return; }
      c.money -= sum; for (const r of items) r.fix(c.wear); careerSet(c); hud.toast('REPAIRED · −$' + sum); pitStop(c);
    };
    const gar = el.querySelector('[data-gar]');
    if (gar) gar.onclick = () => garage(0, 'parts', {
      build: c.build, money: c.money,
      back: () => pitStop(c),
      save: (nb, cost) => {
        if (cost > c.money) { hud.toast('NOT ENOUGH MONEY'); return false; }
        if (nb.layout !== c.build.layout) c.wear = null;      // a new frame: a fresh robot
        c.money -= cost; c.build = GR.clone(nb); careerSet(c); careerReg(c); hud.toast(cost ? 'BOUGHT · −$' + cost : 'SAVED'); pitStop(c); return true;
      },
    });
    el.querySelector('[data-quit]').onclick = () => { if (confirmQuit(el)) { store.set('career', null); home(); } };
    el.querySelector('[data-go]').onclick = () => {
      // repairs the robot can't fight without are paid for automatically (on credit if need be)
      const must = list.filter((r) => r.must && !sel.has(r.id));
      if (must.length) { const s = must.reduce((t, r) => t + r.cost, 0); c.money -= s; for (const r of must) r.fix(c.wear); hud.toast('MUST-FIX REPAIRS · −$' + s); }
      careerSet(c);
      G.mode = 'bot'; closeUi();
      startMatch({ robots: [c.robot, opp.key], names: ['YOU', opp.name], ctrl: ['solo', 'bot'], level: lvl, you: [0], arena: ar, wear: c.wear, career: true });
    };
  };
  draw();
}
function confirmQuit(el) { const b = el.querySelector('[data-quit]'); if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = 'SURE? PRESS AGAIN: THE SEASON IS LOST'; return false; }
function careerAfter(r) {
  const c = careerGet(); if (!c || !G.match) return home();
  const won = r.winner === 0, ko = r.how === 'ko';
  c.wear = WR.wearOf(G.match.robots[0]);
  const prize = CA.finishRound(c, won, ko);
  careerSet(c);
  hud.toast((won ? 'WON · +$' : 'PRIZE · +$') + prize);
  if (!c.alive) careerEnd(c); else pitStop(c);
}
function careerEnd(c) {
  hud.root.classList.add('hidden'); input.setEnabled(false); sound.stopRobots();
  const last = c.log[c.log.length - 1];
  const el = screen(`<div class="panel career"><div class="win" style="color:${c.champion ? 'var(--y)' : 'var(--text)'}">${c.champion ? 'CHAMPION' : 'KNOCKED OUT'}</div>
    <p>${c.champion ? `You won season ${c.season}.` : `Out in the ${CA.ROUND_NAMES[last.round].toLowerCase()} against ${last.opp}.`} Money: <b>$${c.money}</b>. Your robot keeps its damage into the next season: fix it in the pit stop.</p>
    ${bracketHtml(c)}
    <div class="row end" style="margin-top:16px;gap:8px"><button class="btn ghost" data-menu>MENU</button><button class="btn y" data-next>NEXT SEASON</button></div></div>`);
  el.querySelector('[data-menu]').onclick = home;
  el.querySelector('[data-next]').onclick = () => {
    const n = CA.newCareer(c.robot, c.level, (Math.random() * 1e9) | 0, c.season + 1, c.money);
    n.build = c.build; n.wear = c.wear; careerSet(n); career();
  };
}

function how() {
  const el = screen(`<div class="panel how"><div class="spread"><h2>HOW IT <span>WORKS</span></h2><button class="btn ghost sm" data-back>← BACK</button></div>
    <p>Arena 2 simulates a real 500 g combat robot fight, like Season 01 of Last Bot Standing. There are <b>no hit points</b>. A robot loses when it can’t move under its own control for <b>10 seconds</b>.</p>
    <ul>
      <li><b>Battery.</b> 2S LiPo, 650 mAh. Voltage drops under load (watch it sag when the weapon spins up) and as the charge runs out. Below ~6 V the speed controllers throttle back, below 5 V the receiver browns out. A punctured or overheated pack vents smoke and catches fire.</li>
      <li><b>Drive motors.</b> One gearmotor per wheel. Pushing at stall pulls lots of current and heats them up. Hot motors lose torque; at ~165 °C they burn out.</li>
      <li><b>Weapon.</b> A brushless motor spins a bar or drum up to tens of thousands of rpm. The energy stored (in joules) is what hits the other robot. Every hit costs weapon speed; spinning up again costs battery and heat. Switch it off to save power.</li>
      <li><b>Hits.</b> Faster approach = deeper “bite” = bigger hit. Armor panels soak energy and can be torn off. What gets through breaks what is near the hit: wheels, motors, the battery, the receiver.</li>
      <li><b>Physics.</b> Grip, weight transfer, wedges getting under each other, robots flipping and driving upside down (controls invert by themselves), gyroscopic tilt from spinning weapons.</li>
      <li><b>Steering gyro.</b> Like the heading gyro in an RC receiver: left/right asks for a turn <i>rate</i>, and the gyro holds it. It also fights the twist when a spinner spins up, so the robot stays drivable.</li>
      <li><b>DOORSTOP’s flipper.</b> Each press of the weapon button fires the wedge up once. Get under the other robot first, then fire.</li>
      <li><b>Time.</b> 3 minutes. If both still move, the judges decide on damage and aggression.</li>
    </ul>
    <h3>CONTROLS</h3><p><b>W A S D</b> or <b>ARROWS</b> drive · <b>SPACE</b> / <b>ENTER</b> weapon on/off · <b>C</b> camera (TV / overhead / chase) · <b>P</b> pause (ESC too, outside full screen) · gamepads: left stick + A.</p></div>`);
  el.querySelector('[data-back]').onclick = home;
}

// ------------------------------------------------------------------ online
function online() {
  let me = store.get('robot', 'fang');
  if (!isOk(me)) me = 'fang';
  const el = screen(`<div class="panel"><div class="spread"><h2>ONLINE · <span>WITH A FRIEND</span></h2><button class="btn ghost sm" data-back>← BACK</button></div>
    <h3>YOUR ROBOT</h3><div data-me>${cardSets((k) => (k === me ? 'on' : ''))}</div>
    <h3>YOUR NAME</h3><input class="txt" data-name maxlength="12" value="${store.get('name', '')}" placeholder="PLAYER">
    <div class="row" style="margin-top:18px;gap:14px"><button class="btn y big" data-create>CREATE ROOM</button><span class="tag">OR</span><input class="txt" data-code maxlength="5" placeholder="CODE"><button class="btn blue big" data-join>JOIN</button></div>
    <p style="margin-top:12px">One of you creates a room and tells the other the 5-letter code. The room creator’s computer runs the physics.</p></div>`);
  el.querySelectorAll('[data-me] [data-k]').forEach((b) => (b.onclick = () => { el.querySelectorAll('[data-me] [data-k]').forEach((x) => x.classList.remove('on')); b.classList.add('on'); me = b.dataset.k; }));
  el.querySelector('[data-back]').onclick = home;
  const name = () => (el.querySelector('[data-name]').value.trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, '') || 'PLAYER').slice(0, 12);
  el.querySelector('[data-create]').onclick = () => { store.set('robot', me); store.set('name', name()); lobby({ create: true, code: newCode(), robot: me, build: buildOf(me), name: name() }); };
  el.querySelector('[data-join]').onclick = () => { const c = el.querySelector('[data-code]').value.trim().toUpperCase(); if (c.length < 4) return; store.set('robot', me); store.set('name', name()); lobby({ create: false, code: c, robot: me, build: buildOf(me), name: name() }); };
}

function lobby(o) {
  if (G.net) G.net.close();
  const L = { friend: null };
  const el = screen(`<div class="panel"><div class="spread"><h2>ROOM</h2><button class="btn ghost sm" data-back>← LEAVE</button></div>
    <div class="code">${o.code}</div><div class="status" data-st>CONNECTING…</div>
    <table class="tbl"><tr><th>PLAYER</th><th>ROBOT</th><th>CORNER</th></tr>
      <tr><td data-p0>${o.create ? o.name : '…'}</td><td data-r0>${o.create ? DESIGNS[o.robot].name : ''}</td><td style="color:var(--red)">RED</td></tr>
      <tr><td data-p1>${o.create ? '…' : o.name}</td><td data-r1>${o.create ? '' : DESIGNS[o.robot].name}</td><td style="color:var(--blue)">BLUE</td></tr></table>
    ${o.create ? arenaRow() : '<p class="g-note" data-arena-guest></p>'}
    <div class="row end" style="margin-top:16px">${o.create ? '<button class="btn y big" data-go disabled>START FIGHT</button>' : '<span class="tag">THE HOST STARTS THE FIGHT</span>'}</div></div>`);
  if (o.create) bindArena(el);
  const st = (t) => { const s = $('[data-st]'); if (s) s.textContent = t; };
  el.querySelector('[data-back]').onclick = () => { G.net && G.net.close(); G.net = null; home(); };
  G.net = new Net({
    code: o.code, create: o.create, name: o.name, onStatus: st,
    onPeer: (join) => { if (!join) { L.friend = null; const b = $('[data-go]'); if (b) b.disabled = true; $('[data-p1]') && ($('[data-p1]').textContent = '…'); $('[data-r1]') && ($('[data-r1]').textContent = ''); if (G.mode === 'host') { endOnline('YOUR FRIEND LEFT'); } } },
    onLink: () => { if (!o.create) G.net.send({ k: 'hello', name: o.name, robot: o.robot, build: o.build }); },
    onClose: (why) => { if (G.net && G.net.closed) { if (G.mode === 'guest' || G.mode === 'host') endOnline(why === 'host left' ? 'THE HOST LEFT' : 'CONNECTION LOST'); else st(why === 'noroom' ? 'NO ROOM WITH THAT CODE' : why === 'taken' ? 'CODE TAKEN' : 'DISCONNECTED'); } },
    onApp: (m) => {
      if (o.create) {
        if (m.k === 'hello') {
          if (m.build) { if (!GR.validBuild(m.build)) return; GR.register('net1', { ...m.build, name: m.build.name }); m.robot = 'net1'; } else if (!DESIGN_KEYS.includes(m.robot)) return;
          L.friend = m; $('[data-p1]').textContent = m.name; $('[data-r1]').textContent = DESIGNS[m.robot] ? DESIGNS[m.robot].name : '?'; const b = $('[data-go]'); if (b) b.disabled = false; G.net.send({ k: 'lobby', host: o.name, robot: o.robot, rname: DESIGNS[o.robot].name }); }
        else if (m.k === 'snapr') G.snapReliable = true;   // the guest gets no snapshots over the fast channel
        else if (m.k === 'pi') G.net.send({ k: 'po', t: m.t }, false);
        else if (m.k === 'in') G.guestIn = { thr: +m.thr || 0, turn: +m.turn || 0, weapon: !!m.weapon };
        else if (m.k === 'rematch' && G.mode === 'host' && G.match && G.match.state === 'over') hostStart();
      } else {
        if (m.k === 'lobby') { $('[data-p0]') && ($('[data-p0]').textContent = m.host); $('[data-r0]') && ($('[data-r0]').textContent = m.rname || (DESIGNS[m.robot] ? DESIGNS[m.robot].name : '?')); }
        else if (m.k === 'setup') {
          if (m.builds) m.builds.forEach((b, i) => { if (b) { if (!GR.validBuild(b)) return; GR.register('net' + i, b); m.robots[i] = 'net' + i; } });
          if (!m.robots.every((k) => DESIGNS[k])) return;
          G.mode = 'guest'; closeUi(); guestStart(m);
        }
        else if (m.k === 'po' && G.mode === 'guest') { const rtt = performance.now() - m.t; G.rtt = G.rtt ? G.rtt * 0.7 + rtt * 0.3 : rtt; hud.net((G.net.mode === 'rtc' ? 'DIRECT' : 'VIA SERVER') + ' · PING ' + Math.round(G.rtt) + ' MS'); }
        else if (m.k === 'snap' && G.mode === 'guest' && G.buf) G.buf.push(m.v);
        else if (m.k === 'fx' && G.mode === 'guest') handleFx(m.l);
      }
    },
  });
  const hostStart = () => {
    if (!L.friend) return;
    const mine = o.build ? 'net0' : o.robot; if (o.build) GR.register('net0', o.build);
    const setup = { robots: [mine, L.friend.robot], names: [o.name, L.friend.name], seed: (Math.random() * 1e9) | 0, builds: [o.build || null, L.friend.build || null], arena: store.get('arena', 'box') };
    G.mode = 'host'; closeUi();
    G.net.send({ k: 'setup', ...setup }, true);
    startMatch({ ...setup, ctrl: ['solo', 'net'], you: [0] });
  };
  G.hostStart = hostStart;
  const go = el.querySelector('[data-go]'); if (go) go.onclick = hostStart;
}
function endOnline(text) {
  if (G.net) { G.net.close(); G.net = null; }
  const el = screen(`<div class="panel"><h2>${text}</h2><div class="row end"><button class="btn y" data-ok>MENU</button></div></div>`);
  el.querySelector('[data-ok]').onclick = home;
  G.match = null; G.mode = 'menu'; input.setEnabled(false); sound.stopRobots();
}

// ------------------------------------------------------------------ replays
function afterFight(e) {
  if (G.overShown || G.mode === 'demo') return;
  if (G.rec) G.rec.close(G.view, e);
  const clip = G.rec && G.rec.mainClip;
  if (clip && store.get('autoReplay', true)) playClip(clip, () => showResult(e)); else showResult(e);
}
function stopReplay() { if (G.replay) { G.replay.stop(); G.replay = null; } if (G.clipRec) { G.clipRec.cancel(); G.clipRec = null; } }
function playClip(clip, cb, record) {
  stopReplay();
  hud.root.classList.add('hidden'); input.setEnabled(false);
  const what = (clip.E >= 1 ? `${clip.title} · ${Math.round(clip.E)} J` : clip.title) + (clip.why ? ' · ' + shortMsg({ text: clip.why, level: 'bad' }).s : '');
  const el = screen(`<div class="rp"><i class="bar t"></i><i class="bar b"></i><div class="rpl"><b>REPLAY</b> ${what}</div><div class="slow">SLOW MOTION</div>
    <div class="rps">${record ? '<span class="rec">● REC</span> SAVING VIDEO…' : 'SPACE / CLICK TO SKIP'}</div></div>`, 'rpw');
  G.replay = new ReplayPlayer(clip, view3d, { onFx: (x) => { if (x.k === 'hit') sound.hit(x.E, x.kind); } });
  G.replay.cb = cb; G.replay.clip = clip;
  if (record) G.clipRec = clipRecorder(what);
  if (!record) { const skip = () => { if (G.replay) G.replay.stop(); }; el.onclick = skip; G.replay.skipKey = skip; }
}
function endReplay() {
  const R = G.replay; G.replay = null;
  // back to the real end of the fight: models with all their damage
  const keys = R.clip.keys; view3d.setRobots(keys.map((k, i) => ({ k, team: i })));
  if (G.rec) for (const d of G.rec.deform) view3d.fxEvent(d);
  view3d.camMode = store.get('cam', 'tv');
  if (G.clipRec) { const cr = G.clipRec; G.clipRec = null; cr.finish(); }
  R.cb && R.cb();
}
// draws each replay frame into a 1280x720 canvas with the logo and the hit, and records that
function clipRecorder(what) {
  const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720;
  const g = cv.getContext('2d'), src = view3d.canvas;
  const rec = recordCanvas(cv);
  if (!rec) { hud.toast('THIS BROWSER CAN’T RECORD VIDEO'); return { draw() {}, finish() {}, cancel() {} }; }
  let off = false;
  return {
    draw() {
      if (off) return;
      const sw = src.width, sh = src.height, k = Math.max(1280 / sw, 720 / sh), w = sw * k, h = sh * k;
      g.drawImage(src, (1280 - w) / 2, (720 - h) / 2, w, h);
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, 1280, 64); g.fillRect(0, 656, 1280, 64);
      g.fillStyle = '#ffd400'; g.font = 'bold 30px Anton, Impact, sans-serif'; g.textBaseline = 'middle'; g.fillText('LAST BOT STANDING · ARENA 2', 26, 33);
      g.fillStyle = '#e9ecef'; g.font = 'bold 22px "Chakra Petch", sans-serif'; g.textAlign = 'right'; g.fillText(what, 1254, 33);
      g.fillStyle = '#9aa2ac'; g.font = '18px "Chakra Petch", sans-serif'; g.fillText((G.names || []).join(' vs ') + '  ·  lbs-arena2.pages.dev', 1254, 688); g.textAlign = 'left';
      if (G.replay && G.replay.slow) { g.fillStyle = '#ffd400'; g.font = 'bold 18px "Chakra Petch", sans-serif'; g.fillText('SLOW MOTION', 26, 688); }
    },
    finish() { off = true; rec.stop().then((blob) => { if (!blob || !blob.size) { hud.toast('VIDEO FAILED'); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'last-bot-standing-clip.' + rec.ext; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); G.lastClip = blob; hud.toast('VIDEO SAVED: ' + a.download); }); },
    cancel() { off = true; rec.stop(); },
  };
}

// ------------------------------------------------------------------ result, pause
function showResult(r) {
  if (G.mode === 'demo') return; G.overShown = true; G.lastResult = r;
  input.setEnabled(false); sound.stopRobots();
  const names = G.names, w = r.winner;
  const youWon = G.you.length === 1 ? w === G.you[0] : null;
  const title = w < 0 ? 'DRAW' : G.mode === 'duo' ? `${names[w]} <span>WINS</span>` : youWon ? 'YOU <span>WIN</span>' : 'YOU <span>LOSE</span>';
  const s = r.stats;
  const el = screen(`<div class="panel res"><div class="win" style="color:${w === 0 ? 'var(--red)' : w === 1 ? 'var(--blue)' : 'var(--text)'}">${title}</div>
    <p style="font-weight:700;letter-spacing:1px;color:var(--text)">${r.text} · ${Math.floor(r.t / 60)}:${String(Math.floor(r.t % 60)).padStart(2, '0')}</p>
    <table class="tbl"><tr><th></th><th>WEAPON HITS</th><th>BIGGEST HIT</th><th>DAMAGE DEALT</th><th>AGGRESSION</th></tr>
    ${[0, 1].map((i) => `<tr><td style="color:${i ? 'var(--blue)' : 'var(--red)'};font-weight:700">${names[i]}</td><td>${s[i].hits}</td><td>${s[i].best} J</td><td>${s[i].dealt} J</td><td>${Math.round(s[i].aggr)} s</td></tr>`).join('')}</table>
    <h3>WHAT HAPPENED</h3><p>${(G.match ? G.match.logs : []).filter((l) => l.level === 'bad').slice(-5).map((l) => `<b style="color:${l.r ? 'var(--blue)' : 'var(--red)'}">${names[l.r] || ''}</b> ${l.text}`).join('<br>') || 'Clean fight.'}</p>
    <div class="row" style="margin-top:14px;gap:8px">${G.rec && G.rec.ko ? '<button class="btn ghost sm" data-rp="ko">▶ THE KNOCKOUT</button>' : ''}${G.rec && G.rec.bestClip ? `<button class="btn ghost sm" data-rp="best">▶ BIGGEST HIT (${Math.round(G.rec.bestClip.E)} J)</button>` : ''}${G.rec && G.rec.finish ? '<button class="btn ghost sm" data-rp="finish">▶ THE FINISH</button>' : ''}${G.rec && (G.rec.mainClip || G.rec.finish) ? '<button class="btn ghost sm" data-rp="save">⬇ SAVE CLIP AS VIDEO</button>' : ''}
      <label class="tag chk"><input type="checkbox" data-auto ${store.get('autoReplay', true) ? 'checked' : ''}> REPLAY THE BIGGEST HIT AFTER EVERY FIGHT</label></div>
    <div class="row end" style="margin-top:16px">${G.careerFight ? '<button class="btn y" data-career>CONTINUE TO THE PIT STOP</button>' : `<button class="btn ghost" data-menu>MENU</button>${G.mode === 'guest' ? '<button class="btn y" data-again>ASK FOR REMATCH</button>' : '<button class="btn y" data-again>REMATCH</button>'}`}</div></div>`);
  if (G.careerFight) { el.querySelector('[data-career]').onclick = () => { G.careerFight = false; careerAfter(r); }; }
  const mb = el.querySelector('[data-menu]'); if (mb) mb.onclick = () => { if (G.net) { G.net.close(); G.net = null; } home(); };
  el.querySelector('[data-auto]').onchange = (ev) => store.set('autoReplay', ev.target.checked);
  el.querySelectorAll('[data-rp]').forEach((b) => (b.onclick = () => {
    const c = b.dataset.rp === 'finish' ? G.rec.finish : b.dataset.rp === 'best' ? G.rec.bestClip : b.dataset.rp === 'ko' ? G.rec.ko : G.rec.mainClip || G.rec.finish;
    playClip(c, () => showResult(r), b.dataset.rp === 'save');
  }));
  const ag = el.querySelector('[data-again]'); if (ag) ag.onclick = () => {
    if (G.mode === 'host') { G.hostStart && G.hostStart(); }
    else if (G.mode === 'guest') { G.net && G.net.send({ k: 'rematch' }, true); el.querySelector('[data-again]').textContent = 'WAITING FOR HOST…'; }
    else { closeUi(); startMatch(G.setup); }
  };
}
function pause() {
  if (G.mode === 'demo' || !G.match && G.mode !== 'guest') return;
  if (G.mode === 'host' || G.mode === 'guest') {
    const el = screen(`<div class="panel"><h2>LEAVE THE <span>FIGHT?</span></h2><p>The fight keeps going while this is open.</p><div class="row end"><button class="btn ghost" data-no>STAY</button><button class="btn red" data-yes>LEAVE</button></div></div>`);
    el.querySelector('[data-no]').onclick = closeUi; el.querySelector('[data-yes]').onclick = () => { if (G.net) { G.net.close(); G.net = null; } home(); };
    return;
  }
  G.paused = true; input.setEnabled(false);
  const el = screen(`<div class="panel"><h2>PAUSED</h2><div class="row"><button class="btn y" data-r>RESUME</button><button class="btn" data-re>RESTART</button><button class="btn ghost" data-q>QUIT TO MENU</button></div></div>`);
  el.querySelector('[data-r]').onclick = () => { closeUi(); G.paused = false; input.setEnabled(true); };
  el.querySelector('[data-re]').onclick = () => { closeUi(); startMatch(G.setup); };
  el.querySelector('[data-q]').onclick = home;
}
window.addEventListener('keydown', (e) => {
  if (G.replay) { if (G.replay.skipKey && ['Space', 'Enter', 'Escape', 'NumpadEnter'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); G.replay.skipKey(); } return; }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (ui.innerHTML && G.paused) { closeUi(); G.paused = false; input.setEnabled(true); return; }
    if (!ui.innerHTML) pause();
  }
  if (e.code === 'KeyM' && !ui.innerHTML && (G.mode === 'bot' || G.mode === 'duo')) {
    const order = ['off', 'big', 'every'], cur = store.get('slowmo', 'big'), nx = order[(order.indexOf(cur) + 1) % 3];
    store.set('slowmo', nx); hud.toast('SLOW-MO: ' + { off: 'OFF', big: 'BIG HITS', every: 'EVERY HIT' }[nx]);
  }
  if (e.code === 'KeyC' && !ui.innerHTML) cycleCam();
});
function cycleCam() {
  const order = ['tv', 'corner', 'driver', 'top', 'chase'], names = { tv: 'TV CAMERA', corner: 'CORNER CAMERA', driver: 'DRIVER’S BOOTH', top: 'OVERHEAD', chase: 'CHASE CAM' };
  view3d.camMode = order[(order.indexOf(view3d.camMode) + 1) % order.length];
  hud.toast(names[view3d.camMode]); store.set('cam', view3d.camMode);
}
if (TOUCH) {
  touch.mount({
    fire: () => { input.pressWeapon(); touch.setWeaponOn(input.weaponOn()); },
    cam: () => { if (!ui.innerHTML) cycleCam(); },
    pause: () => { if (G.replay) { G.replay.skipKey && G.replay.skipKey(); return; } if (!ui.innerHTML) pause(); },
  });
  // Android: go full screen on the first touch of a fight (iPhones can't; they get the browser bars)
  window.addEventListener('pointerdown', () => { if (document.body.classList.contains('playing') && !document.fullscreenElement && store.get('autoFull', true) && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); }, { capture: true });
}

// ------------------------------------------------------------------ full screen, menu keys, automatic graphics level
// in full screen ESC would throw the player out of it: Chrome / Edge / Brave can keep ESC for the game
// (then you hold ESC to leave full screen); P pauses everywhere
document.addEventListener('fullscreenchange', () => { try { if (document.fullscreenElement && navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(() => {}); else if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); } catch (e) { /* not supported */ } });
function toggleFull() {
  const d = document;
  if (!d.fullscreenElement) (d.documentElement.requestFullscreen || d.documentElement.webkitRequestFullscreen || (() => {})).call(d.documentElement);
  else (d.exitFullscreen || d.webkitExitFullscreen).call(d);
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyF' && !(e.target && e.target.tagName === 'INPUT')) { toggleFull(); return; }
  if (!ui.innerHTML || (e.target && e.target.tagName === 'INPUT' && e.code !== 'Enter' && e.code !== 'Escape')) return;
  const items = [...ui.querySelectorAll('.btn:not(:disabled), .chip, .card, input')].filter((x) => x.offsetParent !== null);
  if (!items.length) return;
  const i = items.indexOf(document.activeElement);
  const step = (k) => { e.preventDefault(); const n = items[(Math.max(0, i) + k + items.length) % items.length]; n.focus(); };
  if (e.code === 'ArrowDown' || e.code === 'ArrowRight') step(i < 0 ? 0 : 1);
  else if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') step(i < 0 ? 0 : -1);
  else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && document.activeElement && document.activeElement.tagName === 'INPUT') { const go = ui.querySelector('[data-join], [data-go]'); if (go && document.activeElement.matches('[data-code]')) { e.preventDefault(); go.click(); } }
  else if ((e.code === 'Escape' || e.code === 'Backspace') && !G.paused) { const back = ui.querySelector('[data-back], [data-menu], [data-no]'); if (back) { e.preventDefault(); back.click(); } }
});
// graphics: if a fight runs below ~35 fps on HIGH, drop to LOW once (unless the player picked a level)
const perf = { n: 0, t: 0, done: !!store.get('qualityPicked', false) || params.has('q') };
function perfTick(dt) {
  if (perf.done || G.mode === 'demo' || view3d.quality !== 'high') return;
  perf.n++; perf.t += dt;
  if (perf.t > 4) {
    perf.done = true;
    if (perf.n / perf.t < 35) { view3d.setQuality('low'); store.set('quality', 'low'); hud.big('', ''); hud.log({ r: -1, text: 'SLOW FRAME RATE: GRAPHICS SET TO LOW (MENU → GRAPHICS TO CHANGE)', level: 'warn' }, G.names); }
  }
}
window.__perfTick = perfTick;

demo();
home();
requestAnimationFrame(loop);
