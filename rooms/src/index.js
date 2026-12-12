// Cloudflare Worker "lbs-arena2-rooms": one Durable Object class, Room (one per room code).
// It introduces the two players (WebRTC signalling) and relays game messages if they can't connect directly.
// The physics runs on the host player's computer, so this costs almost nothing on the free plan.
import { DurableObject } from 'cloudflare:workers';
import { RoomCore } from './core.js';

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.wraps = new WeakMap();
    const wrap = (ws) => {
      let w = this.wraps.get(ws);
      if (!w) {
        w = { get attach() { return ws.deserializeAttachment(); }, set attach(v) { ws.serializeAttachment(v); }, send: (s) => ws.send(s), close: (c, r) => ws.close(c, r) };
        this.wraps.set(ws, w);
      }
      return w;
    };
    this.wrap = wrap;
    this.core = new RoomCore({
      sockets: () => ctx.getWebSockets().map(wrap),
      getLocked: async () => !!(await ctx.storage.get('locked')),
      setLocked: (v) => ctx.storage.put('locked', !!v),
      clear: () => ctx.storage.deleteAll(),
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const url = new URL(request.url);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    await this.core.join(this.wrap(server), { name: url.searchParams.get('name'), create: url.searchParams.get('create') === '1' });
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, data) { await this.core.message(this.wrap(ws), data); }
  async webSocketClose(ws) { await this.core.leave(this.wrap(ws)); }
  async webSocketError(ws) { await this.core.leave(this.wrap(ws)); }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/room/')) {
      const code = url.pathname.slice(10).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      if (code.length < 4) return new Response('Bad room code', { status: 400 });
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
    }
    return new Response('Last Bot Standing: Arena 2 — rooms worker is running.', { headers: { 'content-type': 'text/plain' } });
  },
};
