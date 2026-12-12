// Pages Function: /api/room/CODE (WebSocket) -> Durable Object "Room" in the "lbs-arena2-rooms" Worker.
// Needs one Durable Object binding on the Pages project: ROOMS (class Room). See README.
export async function onRequest({ request, env, params }) {
  if (!env.ROOMS) return new Response(JSON.stringify({ error: 'Online is not set up yet (missing ROOMS binding).' }), { status: 503, headers: { 'content-type': 'application/json' } });
  const code = String(params.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  if (code.length < 4) return new Response('Bad room code', { status: 400 });
  return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
}
