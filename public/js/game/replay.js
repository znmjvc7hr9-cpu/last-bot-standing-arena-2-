// Replays: the recorder keeps the last seconds of the fight (views at 30 Hz + effects) and cuts clips:
// the biggest hit of the fight and the finish. The player shows a clip in slow motion from 3 cameras
// (orbit around the hit, low at floor level, high above), and can record it to a video file.
import { lerpView } from './net.js';

const KEEP = 24;           // seconds of fight kept in the rolling buffer (the 10 s count-out + the hit before it)
const PRE = 3.2, POST = 2.6;

function slim(v) {
  return {
    t: v.t, st: v.st, ft: v.ft, tl: v.tl, intro: v.intro, ar: v.ar, hz: v.hz,
    r: v.r.map((s) => ({ ...s, tm: s.tm ? { m: s.tm.m, wr: s.tm.wr, wb: s.tm.wb, c: s.tm.c, out: s.tm.out } : null })),
    d: v.d,
  };
}

export class Recorder {
  constructor() { this.buf = []; this.lastT = -1; this.pend = []; this.deform = []; this.best = null; this.finish = null; this.ko = null; this.keys = null; this.wait = []; this.logs = []; this.hits = []; }
  // effects that happened this frame (local match or from the network)
  addFx(list, t) {
    for (const e of list) {
      if (e.k === 'dent' || e.k === 'crack') this.deform.push({ ...e, at: t });
      if (e.k === 'log' && e.level === 'bad') this.logs.push({ t, r: e.r, text: e.text });
      if (e.k === 'hit' && e.p && e.E >= 2) this.hits.push({ t, E: e.E, kind: e.kind, p: e.p, by: e.by, tgt: e.t });
      if (e.k === 'hit' || e.k === 'dent' || e.k === 'crack' || e.k === 'zap') this.pend.push(e);
      const sc = e.k === 'hit' && e.p ? e.E * (e.kind === 'wall' ? 0.4 : 1) : 0;   // robot-on-robot hits make better replays than wall bumps
      if (sc >= 8 && (!this.best || sc > this.best.sc)) {
        this.best = { sc, t, E: e.E, kind: e.kind, p: e.p, by: e.by, tgt: e.t, clip: null };
      }
    }
  }
  frame(view) {
    if (!this.keys) this.keys = view.r.map((s) => s.k);
    if (view.st === 'intro') return;
    if (view.t - this.lastT >= 1 / 30 - 1e-4) {
      this.lastT = view.t;
      this.buf.push({ ...slim(view), fx: this.pend }); this.pend = [];
      while (this.buf.length && this.buf[0].t < view.t - KEEP) this.buf.shift();
    }
    if (this.best && !this.best.clip && view.t >= this.best.t + POST) this.best.clip = this.cut(this.best, 'BIGGEST HIT');
  }
  cut(h, title) {
    const frames = this.buf.filter((f) => f.t >= h.t - PRE && f.t <= h.t + POST);
    if (frames.length < 10) return null;
    return { title, E: h.E, kind: h.kind, p: h.p, tgt: h.tgt, hitT: h.t, t0: frames[0].t, t1: frames[frames.length - 1].t, frames, keys: this.keys,
      before: this.deform.filter((d) => d.at < frames[0].t) };
  }
  // the match is over: find the moment that decided it. For a knockout that is the hit that broke the robot:
  // the last hit on the loser before (or just as) the thing that finished it broke, or before its final 10 s count began.
  close(view, res) {
    if (this.best && !this.best.clip) this.best.clip = this.cut(this.best, 'BIGGEST HIT');
    const B = this.buf; if (B.length < 10) return;
    const tEnd = B[B.length - 1].t;
    const loser = res && res.winner >= 0 && B[0].r.length === 2 ? 1 - res.winner : -1;
    if (loser >= 0 && res.how === 'ko') {
      // when did it stop being able to drive? (the match records it; otherwise: when its last count-out started)
      let tc = tEnd;
      if (Number.isFinite(res.since)) tc = res.since;
      else for (let i = B.length - 1; i >= 0; i--) { const tm = B[i].r[loser].tm; if (!tm || !(tm.c > 0)) break; tc = B[i].t; }
      // what broke: the last serious damage to the loser up to that moment (never what happened to the wreck afterwards);
      // prefer the damage that matches why it lost (a battery fire starts with a punctured battery, and so on)
      const why = res.text || '', mine = this.logs.filter((l) => l.r === loser && l.t <= tc + 0.3 && l.t >= tc - 18);
      const re = /LIPO|FIRE|BATTERY|POWER/.test(why) ? /BATTER|LIPO|PUNCTUR|POWER|LEAD/ : /RECEIVER|RADIO/.test(why) ? /RECEIVER|ANTENNA|RADIO/ : /DRIVE|WHEEL|MOTOR/.test(why) ? /MOTOR|WHEEL|SIGNAL|DRIVE|FRAME/ : null;
      const brk = (re && mine.filter((l) => re.test(l.text)).pop()) || mine.filter((l) => l.t >= tc - 12).pop();
      const tKill = brk ? brk.t : tc;
      // the hit that did it: the hit at that very moment (the damage is logged in the same step as the hit),
      // else the last real hit on it just before
      const onLoser = this.hits.filter((h) => h.tgt === loser && h.t <= tKill + 0.3 && h.t >= tKill - 6 && h.t >= B[0].t + 0.5);
      const now = onLoser.filter((h) => Math.abs(h.t - tKill) <= 0.3).sort((a, b) => b.E - a.E)[0];
      const h = now || onLoser.filter((x) => x.E > 2).pop() || onLoser.pop();
      const at = h ? h : { t: tKill, E: 0, kind: 'none', p: this.posOf(loser, tKill), tgt: loser };
      this.ko = this.cut(at, 'THE KNOCKOUT');
      if (this.ko) this.ko.why = brk ? brk.text : res.text;
    }
    // the finish: the last 7 s, centred on the last real hit if there was one
    const last = B.filter((f) => f.t >= tEnd - 7);
    if (last.length > 10) {
      let hit = null; for (const f of last) for (const e of f.fx) if (e.k === 'hit' && e.E > 3 && e.p) hit = { t: f.t, E: e.E, p: e.p, kind: e.kind };
      const c = hit || { t: tEnd - 2, E: 0, p: { x: (last[0].r[0].p[0] + last[0].r[1].p[0]) / 2, y: 0.03, z: (last[0].r[0].p[2] + last[0].r[1].p[2]) / 2 }, kind: 'none' };
      this.finish = { title: 'THE FINISH', E: c.E, kind: c.kind, p: c.p, hitT: c.t, t0: last[0].t, t1: tEnd, frames: last, keys: this.keys, before: this.deform.filter((d) => d.at < last[0].t) };
    }
  }
  posOf(i, t) { const f = this.buf.find((x) => x.t >= t) || this.buf[this.buf.length - 1]; return { x: f.r[i].p[0], y: 0.03, z: f.r[i].p[2] }; }
  // the clip to show after the fight: the knockout if there was one, else the biggest hit
  get mainClip() { return this.ko || this.bestClip; }
  get bestClip() { return this.best && this.best.clip; }
}

// camera shots for a clip: [camera kind, from (relative to the hit), to, playback speed]
const SHOTS = [['orbit', -2.4, 0.9, 0.3, 1.0], ['low', -0.45, 0.9, 0.22], ['high', -0.35, 2.2, 0.55]];

export class ReplayPlayer {
  constructor(clip, view3d, opt = {}) {
    this.c = clip; this.v3 = view3d; this.opt = opt; this.shot = -1; this.done = false; this.i = 0; this.real = 0;
    this.next();
  }
  next() {
    this.shot++;
    if (this.shot >= SHOTS.length) { this.done = true; return; }
    const [cam, a, b] = SHOTS[this.shot], c = this.c;
    this.from = Math.max(c.t0, c.hitT + a); this.to = Math.min(c.t1, c.hitT + b); this.t = this.from; this.i = 0;
    // fresh robot models, then the damage they already had before this moment
    this.v3.setRobots(c.keys.map((k, i) => ({ k, team: i })));
    for (const d of c.before) this.v3.fxEvent(d);
    for (const f of c.frames) if (f.t < this.from) for (const e of f.fx) if (e.k === 'dent' || e.k === 'crack') this.v3.fxEvent(e);
    // camera
    const f0 = this.at(c.hitT), r = f0.r;
    const ax = r.length > 1 ? Math.atan2(r[1].p[2] - r[0].p[2], r[1].p[0] - r[0].p[0]) : 0;
    let focus = c.tgt;
    if (focus === undefined || focus === null) { let bd = 9; r.forEach((s, i) => { const d = Math.hypot(s.p[0] - c.p.x, s.p[2] - c.p.z); if (d < bd) { bd = d; focus = i; } }); }
    this.v3.replayCam = { kind: cam, p: c.p, focus, ang: ax + Math.PI / 2 + (this.shot === 0 ? -0.7 : 0), t: 0 };
    this.v3.camMode = 'replay'; this.v3.snapCam = true;
    this.lastT = this.from;
  }
  at(t) {
    const F = this.c.frames;
    let i = 0; while (i < F.length - 2 && F[i + 1].t < t) i++;
    const a = F[i], b = F[Math.min(F.length - 1, i + 1)];
    return lerpView(a, b, Math.max(0, Math.min(1, (t - a.t) / Math.max(1e-6, b.t - a.t))));
  }
  // advance by real time dt; returns the view to draw (null when finished)
  tick(dt) {
    if (this.done) return null;
    const [, , , slow, fast] = SHOTS[this.shot];
    // first shot: real speed up to just before the hit, then slow
    const sp = fast && this.t < this.c.hitT - 0.35 ? fast : slow;
    this.t += dt * sp; this.real += dt;
    if (this.v3.replayCam) this.v3.replayCam.t += dt;
    for (const f of this.c.frames) if (f.t > this.lastT && f.t <= this.t) for (const e of f.fx) { this.v3.fxEvent(e); if (this.opt.onFx) this.opt.onFx(e); }
    this.lastT = this.t;
    const v = this.at(Math.min(this.t, this.to));
    this.slow = sp < 0.9;
    if (this.t >= this.to) { this.next(); }
    return v;
  }
  stop() { this.done = true; }
}

// record the canvas while a clip plays; resolves with a Blob (or null if the browser can't)
export function recordCanvas(canvas) {
  if (!canvas.captureStream || typeof MediaRecorder === 'undefined') return null;
  // MP4 (H.264) first: plays everywhere (phones, Telegram, Instagram, Windows). Chrome/Brave/Edge 126+ and Safari
  // record it directly; older browsers fall back to WebM
  const types = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const type = types.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
  if (!type) return null;
  const stream = canvas.captureStream(30), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6 }), parts = [];
  rec.ondataavailable = (e) => e.data && e.data.size && parts.push(e.data);
  const done = new Promise((res) => (rec.onstop = () => res(new Blob(parts, { type: type.split(';')[0] }))));
  rec.start(250);
  return { stop: () => { if (rec.state !== 'inactive') rec.stop(); stream.getTracks().forEach((t) => t.stop()); return done; }, ext: type.includes('mp4') ? 'mp4' : 'webm' };
}
