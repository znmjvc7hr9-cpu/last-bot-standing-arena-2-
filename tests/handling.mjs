// handling metric: slalom with weapon on. Lower tracking error = more controllable.
import { Match } from '../public/js/sim/match.js';
export function handling(key, weapon = true) {
  const m = new Match({ robots: [key, 'doorstop'], intro: 0 }); m.rules = () => {};
  const r = m.robots[0]; m.robots[1].body.pos = { x: 1.0, y: 0.03, z: 1.0 };
  r.body.pos.x = -0.6; r.body.pos.z = 0;
  r.input.weapon = weapon; for (let i = 0; i < 240 * 2.5; i++) m.step();
  let err = 0, n = 0, slip = 0, speed = 0, maxTilt = 0;
  let wall = 0; for (let i = 0; i < 240 * 2.1; i++) {
    const t = i / 240; r.input.thr = 0.5; if (Math.max(Math.abs(r.body.pos.x), Math.abs(r.body.pos.z)) > 1.0) wall = 1; r.input.turn = Math.floor(t / 0.7) % 2 ? 1 : -1;
    m.step();
    const want = -r.sTurn * r.d.yawMax;
    err += Math.abs(r.body.w.y - want); n++;
    const f = r.body.dirWorld({ x: 1, y: 0, z: 0 }), side = { x: -f.z, z: f.x };
    slip += Math.abs(r.body.v.x * side.x + r.body.v.z * side.z); speed += Math.hypot(r.body.v.x, r.body.v.z);
    maxTilt = Math.max(maxTilt, Math.acos(Math.min(1, Math.abs(r.up.y))));
  }
  const lw = r.wheels.map((w) => w.load.toFixed(1)).join('/');
  return `${key.padEnd(8)} weapon ${weapon ? 'ON ' : 'OFF'} yaw-track err ${(err / n).toFixed(2)} rad/s | side slip ${(slip / n).toFixed(2)} m/s | speed ${(speed / n).toFixed(2)} | max tilt ${(maxTilt * 57.3).toFixed(0)}° | wheel loads ${lw}${wall ? ' (HIT WALL)' : ''}`;
}
if (process.argv[1].endsWith('handling.mjs')) for (const k of ['fang', 'thumper', 'doorstop']) for (const w of [false, true]) console.log(handling(k, w));
