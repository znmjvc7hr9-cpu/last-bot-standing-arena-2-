// Local test server: serves public/ and the online rooms (/api/room/CODE WebSocket) with the same RoomCore
// as the Cloudflare Worker. No packages needed (tiny built-in WebSocket).  Run: node dev/server.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { RoomCore } from '../rooms/src/core.js';
import { gate } from '../gate/gate.js';
const GATE = !!process.env.GATE;     // GATE=1: the password page, like on the real site

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PORT = +(process.argv[2] || 8790);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff': 'font/woff', '.ttf': 'font/ttf', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };

// run the site's gate on a node request (only with GATE=1)
async function gated(req, res) {
  const body = req.method === 'POST' ? await new Promise((ok) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => ok(b)); }) : undefined;
  const r = await gate(new Request('http://localhost' + req.url, { method: req.method, headers: req.headers, body }));
  if (!r) return false;
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  return true;
}
const server = http.createServer(async (req, res) => {
  if (GATE && await gated(req, res)) return;
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
});

// ---- minimal WebSocket (RFC 6455): text frames, ping/pong, close
const rooms = new Map();
function wsAccept(req, sock) {
  const key = req.headers['sec-websocket-key'];
  const acc = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acc}\r\n\r\n`);
  const ws = { attach: undefined, open: true, onmsg: null, onclose: null };
  const frame = (op, payload) => {
    const len = payload.length; let head;
    if (len < 126) head = Buffer.from([0x80 | op, len]);
    else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    if (ws.open) sock.write(Buffer.concat([head, payload]));
  };
  ws.send = (s) => frame(1, Buffer.from(s));
  ws.close = () => { if (!ws.open) return; frame(8, Buffer.alloc(0)); ws.open = false; sock.end(); };
  let buf = Buffer.alloc(0), parts = [];
  sock.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return;
      const fin = buf[0] & 0x80, op = buf[0] & 15, masked = buf[1] & 0x80; let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const mOff = off; if (masked) off += 4;
      if (buf.length < off + len) return;
      let pl = buf.subarray(off, off + len);
      if (masked) { const mk = buf.subarray(mOff, mOff + 4); pl = Buffer.from(pl.map((b, i) => b ^ mk[i & 3])); }
      buf = buf.subarray(off + len);
      if (op === 8) { ws.close(); return; }
      if (op === 9) { frame(10, pl); continue; }
      if (op === 10) continue;
      parts.push(pl);
      if (fin) { const msg = Buffer.concat(parts).toString(); parts = []; if (msg === 'ping') ws.send('pong'); else ws.onmsg && ws.onmsg(msg); }
    }
  });
  const done = () => { if (ws.gone) return; ws.gone = true; ws.open = false; ws.onclose && ws.onclose(); };
  sock.on('close', done); sock.on('error', done);
  return ws;
}
server.on('upgrade', async (req, sock) => {
  const u = new URL(req.url, 'http://x');
  const m = u.pathname.match(/^\/api\/room\/([A-Za-z0-9]{4,8})$/);
  if (!m) { sock.destroy(); return; }
  if (GATE && await gate(new Request('http://localhost' + req.url, { headers: req.headers }))) { sock.destroy(); return; }
  const code = m[1].toUpperCase();
  let room = rooms.get(code);
  if (!room) {
    const sockets = new Set();
    room = { sockets, core: new RoomCore({ sockets: () => [...sockets], getLocked: async () => false, setLocked: async () => {}, clear: async () => { rooms.delete(code); } }) };
    rooms.set(code, room);
  }
  const ws = wsAccept(req, sock);
  room.sockets.add(ws);
  ws.onmsg = (s) => room.core.message(ws, s);
  ws.onclose = () => { room.core.leave(ws); room.sockets.delete(ws); if (!room.sockets.size) rooms.delete(code); };
  await room.core.join(ws, { name: u.searchParams.get('name'), create: u.searchParams.get('create') === '1' });
});
server.listen(PORT, () => console.log(`Arena 2 dev server: http://localhost:${PORT}`));
