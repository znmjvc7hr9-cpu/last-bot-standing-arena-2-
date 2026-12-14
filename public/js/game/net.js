// Online for two: the host (room creator) runs the physics and sends what it sees 30 times a second.
// Connection: WebRTC data channels straight between the two computers (Cloudflare only introduces them).
// If a direct link can't be made (strict NAT), the same messages go through the room WebSocket instead.
const ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }];

export class Net {
  // o: { code, create, name, onApp(msg), onStatus(text), onPeer(join, info), onClose(reason) }
  constructor(o) {
    Object.assign(this, o);
    this.isHost = !!o.create; this.peer = null; this.pc = null; this.dcU = null; this.dcR = null; this.mode = 'none';
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/api/room/${encodeURIComponent(o.code)}?name=${encodeURIComponent(o.name || 'PLAYER')}${o.create ? '&create=1' : ''}`;
    this.ws = new WebSocket(url);
    this.ws.onopen = () => this.status('CONNECTED TO ROOM SERVER');
    this.ws.onerror = () => this.status('ROOM SERVER NOT REACHABLE');
    this.ws.onclose = () => { this.closed = true; this.onClose && this.onClose(this.why || 'closed'); };
    this.ws.onmessage = (ev) => { if (ev.data === 'pong') return; try { this.onWs(JSON.parse(ev.data)); } catch (e) { /* */ } };
    this.ping = setInterval(() => { if (this.ws.readyState === 1) this.ws.send('ping'); }, 20000);
  }
  status(t) { this.onStatus && this.onStatus(t); }
  wsSend(to, d) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 'msg', to, d })); }
  onWs(m) {
    if (m.t === 'error') { this.why = m.reason; this.status(m.reason === 'noroom' ? 'NO ROOM WITH THAT CODE' : m.reason === 'taken' ? 'CODE TAKEN, TRY AGAIN' : m.reason === 'full' ? 'ROOM IS FULL' : 'ERROR: ' + m.reason); return; }
    if (m.t === 'welcome') {
      this.id = m.id; this.hostId = m.host;
      if (this.isHost) this.status('ROOM OPEN · WAITING FOR A FRIEND');
      else { this.peer = m.host; this.status('JOINED · CONNECTING TO HOST…'); this.armFallback(); }
      return;
    }
    if (m.t === 'peer') {
      if (this.isHost && m.join && !this.peer) { this.peer = m.id; this.onPeer && this.onPeer(true, m); this.startRtc(); }
      if (this.isHost && !m.join && m.id === this.peer) { this.peer = null; this.dropRtc(); this.onPeer && this.onPeer(false, m); this.status('FRIEND LEFT · WAITING'); }
      return;
    }
    if (m.t === 'hostleft') { this.why = 'host left'; this.status('HOST LEFT THE ROOM'); return; }
    if (m.t === 'msg') {
      const d = m.d || {};
      if (d.sig) return this.onSig(m.from, d);
      if (d.app) this.onApp && this.onApp(d.app);
    }
  }
  armFallback() {
    clearTimeout(this.fb);
    this.fb = setTimeout(() => { if (this.mode !== 'rtc') { this.mode = 'relay'; this.status('CONNECTED (THROUGH SERVER)'); this.onLink && this.onLink('relay'); } }, 7000);
  }
  dropRtc() { try { this.pc && this.pc.close(); } catch (e) { /* */ } this.pc = null; this.dcU = this.dcR = null; this.mode = 'none'; }
  newPc() {
    const pc = this.pc = new RTCPeerConnection({ iceServers: ICE });
    pc.onicecandidate = (e) => { if (e.candidate) this.wsSend(this.peer, { sig: 'ice', c: e.candidate }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && this.mode !== 'relay') { this.mode = 'relay'; this.status('CONNECTED (THROUGH SERVER)'); this.onLink && this.onLink('relay'); } };
    return pc;
  }
  bindDc(dc) {
    dc.onopen = () => {
      if (this.dcU && this.dcU.readyState === 'open' && this.dcR && this.dcR.readyState === 'open') { this.mode = 'rtc'; clearTimeout(this.fb); this.status('CONNECTED (DIRECT)'); this.onLink && this.onLink('rtc'); }
    };
    dc.onmessage = (e) => { try { this.onApp && this.onApp(JSON.parse(e.data)); } catch (err) { /* */ } };
  }
  async startRtc() {
    this.dropRtc(); this.armFallback();
    const pc = this.newPc();
    this.dcU = pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 });
    this.dcR = pc.createDataChannel('r', { ordered: true });
    this.bindDc(this.dcU); this.bindDc(this.dcR);
    await pc.setLocalDescription(await pc.createOffer());
    this.wsSend(this.peer, { sig: 'offer', sdp: pc.localDescription });
  }
  async onSig(from, d) {
    try {
      if (d.sig === 'offer' && !this.isHost) {
        this.dropRtc(); this.armFallback();
        const pc = this.newPc();
        pc.ondatachannel = (e) => { if (e.channel.label === 'u') this.dcU = e.channel; else this.dcR = e.channel; this.bindDc(e.channel); };
        await pc.setRemoteDescription(d.sdp);
        await pc.setLocalDescription(await pc.createAnswer());
        this.wsSend(from, { sig: 'answer', sdp: pc.localDescription });
      } else if (d.sig === 'answer' && this.pc) await this.pc.setRemoteDescription(d.sdp);
      else if (d.sig === 'ice' && this.pc) await this.pc.addIceCandidate(d.c);
    } catch (e) { console.warn('rtc', e); }
  }
  get linked() { return this.mode === 'rtc' || this.mode === 'relay'; }
  // reliable = true for game events, false for snapshots / inputs (latest wins)
  send(obj, reliable = true) {
    if (!this.peer) return;
    if (this.mode === 'rtc') {
      const dc = reliable ? this.dcR : this.dcU;
      // a snapshot that can't go out at once is dropped (a newer one follows); queueing them is what makes lag grow
      if (dc && dc.readyState === 'open') { if (dc.bufferedAmount > (reliable ? 200000 : 12000)) { if (!reliable) return; if (obj.k === 'snap') return; } dc.send(JSON.stringify(obj)); return; }
    }
    if (this.mode === 'relay') { if (!reliable && this.ws.bufferedAmount > 12000) return; this.wsSend(this.peer, { app: obj }); }
  }
  close() { clearInterval(this.ping); clearTimeout(this.fb); this.dropRtc(); try { this.ws.close(); } catch (e) { /* */ } }
}

export const newCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; };

// guest side: keeps the last snapshots and gives back a smoothly interpolated view ~100 ms behind
export class SnapBuffer {
  constructor() { this.b = []; this.offset = null; this.dm = new Map(); this.jit = 0.01; this.lastRx = 0; }
  push(v) {
    const now = performance.now() / 1000;
    const prev = this.b[this.b.length - 1];
    if (prev && v.t <= prev.t) return;                 // arrived late, out of order: a newer one is already here
    // debris comes as changes only (see slimView): rebuild the full list
    if (v.di) {
      if (v.dk) this.dm = new Map();
      for (const d of v.d) this.dm.set(d.id, d);
      const keep = new Set(v.di); for (const id of this.dm.keys()) if (!keep.has(id)) this.dm.delete(id);
      v.d = v.di.map((id) => this.dm.get(id)).filter(Boolean);
    }
    // how uneven the arrivals are: the picture waits only as long as needed to smooth that out
    if (this.lastRx) { const gap = now - this.lastRx, dv = prev ? v.t - prev.t : gap; this.jit = this.jit * 0.95 + Math.abs(gap - dv) * 0.05; }
    this.lastRx = now;
    const off = now - v.t;
    this.offset = this.offset === null ? off : Math.min(off, this.offset * 0.98 + off * 0.02 + 0.0005);
    this.b.push(v); if (this.b.length > 30) this.b.shift();
  }
  get(delay) {
    if (!this.b.length) return null;
    if (delay === undefined) delay = Math.min(0.12, Math.max(0.045, this.jit * 2.5 + 0.035));
    const t = performance.now() / 1000 - this.offset - delay;
    let a = this.b[0], c = this.b[this.b.length - 1];
    if (t <= a.t) return a;
    if (t >= c.t) return c;
    for (let i = 1; i < this.b.length; i++) if (this.b[i].t >= t) { a = this.b[i - 1]; c = this.b[i]; break; }
    const k = (t - a.t) / Math.max(1e-6, c.t - a.t);
    return lerpView(a, c, k);
  }
}
const L = (x, y, k) => x + (y - x) * k;
function lerpQ(a, b, k) { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = d < 0 ? -1 : 1; const q = [0, 1, 2, 3].map((i) => L(a[i], b[i] * s, k)); const n = Math.hypot(...q) || 1; return q.map((x) => x / n); }
export function lerpView(a, b, k) {
  const out = { ...b, t: L(a.t, b.t, k), ft: L(a.ft, b.ft, k) };
  out.r = b.r.map((rb, i) => {
    const ra = a.r[i]; if (!ra) return rb;
    return { ...rb, p: rb.p.map((x, j) => L(ra.p[j], x, k)), q: lerpQ(ra.q, rb.q, k), wa: rb.wa.map((x, j) => L(ra.wa[j] ?? x, x, k)), wpa: Math.abs(rb.wpw) > 200 ? rb.wpa + Math.random() * 6 : L(ra.wpa, rb.wpa, k) };
  });
  const da = new Map((a.d || []).map((d) => [d.id, d]));
  out.d = (b.d || []).map((d) => { const x = da.get(d.id); return x ? { ...d, p: d.p.map((v, j) => L(x.p[j], v, k)), q: lerpQ(x.q, d.q, k) } : d; });
  return out;
}
