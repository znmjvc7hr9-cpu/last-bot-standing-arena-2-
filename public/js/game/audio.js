// All sounds are synthesised with WebAudio (no files): motor whine, weapon hum, impacts, countdown.
export class Sound {
  constructor() { this.ctx = null; this.on = true; this.vol = 0.8; this.r = []; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.on ? this.vol : 0; this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.connect(this.master); this.out = comp;
    const len = c.sampleRate * 1.5, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    // hall ambience (low rumble)
    const n = c.createBufferSource(); n.buffer = buf; n.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
    const g = c.createGain(); g.gain.value = 0.05; n.connect(lp).connect(g).connect(this.out); n.start();
  }
  setOn(v) { this.on = v; if (this.master) this.master.gain.value = v ? this.vol : 0; }
  robots(n) {
    if (!this.ctx) return;
    for (const r of this.r) { try { r.d.stop(); r.w.stop(); r.w2.stop(); } catch (e) { /* */ } }
    const c = this.ctx;
    this.r = [];
    for (let i = 0; i < n; i++) {
      const pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
      pan.connect(this.out);
      const d = c.createOscillator(); d.type = 'sawtooth'; const dl = c.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 900; const dg = c.createGain(); dg.gain.value = 0;
      d.connect(dl).connect(dg).connect(pan); d.start();
      const w = c.createOscillator(); w.type = 'triangle'; const w2 = c.createOscillator(); w2.type = 'sawtooth';
      const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.Q.value = 2; const wg = c.createGain(); wg.gain.value = 0;
      w.connect(wf); w2.connect(wf); wf.connect(wg).connect(pan); w.start(); w2.start();
      this.r.push({ pan, d, dg, w, w2, wf, wg });
    }
  }
  // per frame: state from the view
  update(view) {
    if (!this.ctx || !this.r.length) return;
    const t = this.ctx.currentTime;
    view.r.forEach((s, i) => {
      const R = this.r[i]; if (!R) return;
      const tm = s.tm, cur = tm.m.reduce((a, m) => a + Math.abs(m[3]), 0);
      const ws = s.wa ? Math.abs((s.cmd[0] + s.cmd[1]) / 2) : 0;
      R.d.frequency.setTargetAtTime(70 + ws * 260 + cur * 30, t, 0.05);
      R.dg.gain.setTargetAtTime(Math.min(0.09, cur * 0.018), t, 0.05);
      if (tm.w) {
        const rpm = tm.w[0];
        R.w.frequency.setTargetAtTime(30 + rpm / 60 * 2, t, 0.03);
        R.w2.frequency.setTargetAtTime(30 + rpm / 60, t, 0.03);
        R.wf.frequency.setTargetAtTime(200 + rpm / 60 * 4, t, 0.05);
        R.wg.gain.setTargetAtTime(Math.min(0.16, rpm / 60000), t, 0.05);
      }
      if (R.pan.pan) R.pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, s.p[0] / 1.4)), t, 0.1);
    });
  }
  hit(E, kind) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noise;
    const bp = c.createBiquadFilter(); bp.type = kind === 'wall' ? 'lowpass' : 'bandpass'; bp.frequency.value = kind === 'wall' ? 500 : 1800 + Math.random() * 2500; bp.Q.value = 1.2;
    const g = c.createGain(); const a = Math.min(1, 0.12 + E / 40);
    g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12 + Math.min(0.5, E / 80));
    src.connect(bp).connect(g).connect(this.out); src.start(t); src.stop(t + 0.8);
    // metallic ring
    if (kind !== 'wall') for (const f of [1210, 2730, 4180]) {
      const o = c.createOscillator(); o.frequency.value = f * (0.9 + Math.random() * 0.2); const og = c.createGain();
      og.gain.setValueAtTime(a * 0.12, t); og.gain.exponentialRampToValueAtTime(0.0005, t + 0.35);
      o.connect(og).connect(this.out); o.start(t); o.stop(t + 0.4);
    }
    // thump
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    const og = c.createGain(); og.gain.setValueAtTime(a * 0.6, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(og).connect(this.out); o.start(t); o.stop(t + 0.25);
  }
  beep(f = 880, d = 0.12, v = 0.2) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + d + 0.05);
  }
  horn() { this.beep(220, 0.7, 0.25); this.beep(330, 0.7, 0.18); }
  stopRobots() { if (this.r) for (const R of this.r) { R.dg.gain.value = 0; R.wg.gain.value = 0; } }
}
