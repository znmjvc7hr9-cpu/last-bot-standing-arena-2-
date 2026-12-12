// Logic shared by the Cloudflare Durable Object (index.js) and the local dev server (dev/server.mjs).
// RoomCore: one online room. It only passes messages between the people in it (WebRTC signalling, and the
// game itself if a direct link between the two computers can't be made). The first one in is the host.

export const MAX_PEERS = 2;        // arena 2: one on one (spectators later)
const clean = (s, n = 16) => String(s || '').replace(/[^\w \-.!]/g, '').trim().slice(0, n) || 'PLAYER';
const rid = () => Math.random().toString(36).slice(2, 8);

export class RoomCore {
  // io = { sockets(): [{ attach, send(str), close() }], getLocked(), setLocked(v), clear() }
  constructor(io) { this.io = io; }
  peers() { return this.io.sockets().map((s) => s.attach).filter((a) => a && !a.gone); }
  async join(sock, { name, create }) {
    const peers = this.peers(), host = peers.find((p) => p.host);
    const fail = (reason) => { sock.send(JSON.stringify({ t: 'error', reason })); sock.close(1000, reason); return false; };
    if (create && host) return fail('taken');
    if (!create && !host) return fail('noroom');
    if (peers.length >= MAX_PEERS) return fail('full');
    const me = { id: (create ? 'h' : 'p') + rid(), name: clean(name), host: !!create };
    sock.attach = me;
    if (create) await this.io.setLocked(false);
    sock.send(JSON.stringify({ t: 'welcome', id: me.id, host: create ? me.id : host.id, peers: peers.map((p) => ({ id: p.id, name: p.name })) }));
    this.broadcast({ t: 'peer', id: me.id, name: me.name, join: true }, sock);
    return true;
  }
  broadcast(obj, except) {
    const out = JSON.stringify(obj);
    for (const s of this.io.sockets()) { if (s === except || !s.attach || s.attach.gone) continue; try { s.send(out); } catch (e) { /* closed */ } }
  }
  async message(sock, data) {
    const me = sock.attach;
    if (!me || me.gone || typeof data !== 'string' || data.length > 20000) return;
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    if (m.t === 'lock') { if (me.host) await this.io.setLocked(!!m.v); return; }
    if (m.t !== 'msg') return;
    const out = JSON.stringify({ t: 'msg', from: me.id, d: m.d });
    for (const s of this.io.sockets()) {
      const p = s.attach; if (s === sock || !p || p.gone) continue;
      if (m.to === 'all' || (m.to === 'host' && p.host) || m.to === p.id) { try { s.send(out); } catch (e) { /* closed */ } }
    }
  }
  async leave(sock) {
    const me = sock.attach; if (!me || me.gone) return;
    sock.attach = { ...me, gone: true };
    if (me.host) {
      this.broadcast({ t: 'hostleft' });
      for (const s of this.io.sockets()) { if (s !== sock) { try { s.close(1000, 'host left'); } catch (e) { /* */ } } }
      await this.io.clear();
    } else this.broadcast({ t: 'peer', id: me.id, name: me.name, join: false });
  }
}
