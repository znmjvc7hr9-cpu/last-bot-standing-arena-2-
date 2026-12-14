// Closed testing: every page, file and online room on the site needs the admin / tester password first.
// The gate itself lives in gate/gate.js (the local dev server uses it too: GATE=1 node dev/server.mjs).
import { gate } from '../gate/gate.js';
export async function onRequest(ctx) {
  const stop = await gate(ctx.request);
  return stop || ctx.next();
}
