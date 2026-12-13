// Career: a season is an 8-robot knockout tournament (quarter-final, semi-final, final).
// Your robot keeps its damage between fights (wear.js); prize money pays for repairs and garage upgrades.
// The other bracket fights are decided from the robots' numbers plus luck (a full simulation would take too long).
import { DESIGNS } from './designs.js';
import * as GR from './garage.js';
import { ARENA_KEYS } from './designs.js';

export const ROUND_NAMES = ['QUARTER-FINAL', 'SEMI-FINAL', 'FINAL'];
export const PRIZE = { win: [60, 90, 150], lose: 30, ko: 20 };
export const START_MONEY = 120;
const NAMES = ['TIN CAN', 'SAWBLADE SALLY', 'LITTLE TERROR', 'BENT SPOON', 'DUST DEVIL', 'GREMLIN', 'HAMSTER WHEEL', 'MOLAR', 'PIZZA CUTTER', 'TOASTER', 'SNAPPER', 'RIVET', 'BRICK', 'NIBBLER', 'WASP', 'LOOSE SCREW', 'GRUDGE', 'PAPERCUT'];
const FACTORY = ['fang', 'thumper', 'doorstop', 'shredder', 'rattle', 'scrapper'];

function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// a random legal garage robot (for opponents): start from a stock frame and swap a few parts
function randomBuild(R) {
  const layouts = ['bar', 'drum', 'wedge'], P = GR.PARTS, pick = (o) => { const k = Object.keys(o); return k[Math.floor(R() * k.length)]; };
  for (let tries = 0; tries < 40; tries++) {
    const b = GR.stock(layouts[Math.floor(R() * 3)]);
    const n = 2 + Math.floor(R() * 4);
    for (let i = 0; i < n; i++) {
      const what = Math.floor(R() * 7);
      if (what === 0) b.drive = pick(P.DRIVE_MOTORS);
      else if (what === 1) b.battery = pick(P.BATTERIES);
      else if (what === 2 && b.layout !== 'wedge') b.wmotor = pick(P.WEAPON_MOTORS);
      else if (what === 3 && b.layout !== 'wedge') b.wesc = pick(P.WEAPON_ESCS);
      else if (what === 4) { const g = Object.keys(GR.GROUPS)[Math.floor(R() * 4)], m = Object.keys(GR.MATERIALS)[Math.floor(R() * 7)], ts = GR.MATERIALS[m].t; b.armor[g] = [m, ts[Math.floor(R() * ts.length)]]; }
      else if (what === 5) b.frame = pick(GR.FRAMES);
      else if (what === 6 && b.layout === 'wedge') b.flip = pick(P.FLIPPERS);
    }
    GR.autoPlace(b);
    const a = GR.analyze(b);
    if (a.ok && a.checks.filter((c) => !c.ok).length <= 2) return b;
  }
  return GR.stock(layouts[Math.floor(R() * 3)]);
}

export function newCareer(robot, level, seed = (Math.random() * 1e9) | 0, season = 1, money = START_MONEY) {
  const R = rng(seed), names = NAMES.slice().sort(() => R() - 0.5);
  const field = [{ name: 'YOU', key: robot, you: true }];
  for (let i = 0; i < 7; i++) {
    const garage = R() < 0.45;
    if (garage) { const b = randomBuild(R); b.name = names[i]; field.push({ name: names[i], key: 'cb' + i, build: b }); }
    else { const k = FACTORY[Math.floor(R() * FACTORY.length)]; field.push({ name: names[i], key: k }); }
  }
  // seed order: you meet one opponent per round; the rest of the bracket is shuffled
  const order = [0, ...[1, 2, 3, 4, 5, 6, 7].sort(() => R() - 0.5)];
  return { v: 1, season, level, robot, money, seed, field, order, round: 0, alive: true, champion: false, wear: null, rounds: [], arenas: ARENA_KEYS.slice().sort(() => R() - 0.5).slice(0, 3), log: [] };
}
export function registerField(c) { for (const f of c.field) if (f.build) { const d = GR.register(f.key, f.build); d.name = f.name; } }

// who is still in, as pairs for the current round: [[i, j], ...] indexes into c.order
export function pairs(c) {
  let ids = c.order.slice();
  for (const w of c.rounds) ids = w;
  const out = []; for (let i = 0; i < ids.length; i += 2) out.push([ids[i], ids[i + 1]]);
  return out;
}
export function opponent(c) { const p = pairs(c).find((q) => q[0] === 0 || q[1] === 0); return p ? c.field[p[0] === 0 ? p[1] : p[0]] : null; }
export function botLevel(c) { return { easy: ['easy', 'easy', 'normal'], normal: ['normal', 'normal', 'hard'], hard: ['hard', 'hard', 'hard'] }[c.level][c.round]; }
export function arenaFor(c) { return c.round === 2 ? 'box' : c.arenas[c.round]; }

function rating(key) {
  const d = DESIGNS[key]; if (!d) return 100;
  const E = d.weapon ? 0.5 * d.weapon.I * d.weapon.wFree * d.weapon.wFree * 0.9 : 45;
  const arm = Object.values(d.armor).reduce((a, x) => a + x, 0);
  return E * 1.1 + arm * 0.25 + (d.innerTough || 1) * 25;
}
// the player's fight is done: record it, decide the other fights of the round, pay out
export function finishRound(c, won, ko, R = Math.random) {
  const P = pairs(c), next = [];
  for (const [a, b] of P) {
    if (a === 0 || b === 0) { next.push(won ? 0 : a === 0 ? b : a); continue; }
    const ra = rating(c.field[a].key) * (0.65 + R() * 0.7), rb = rating(c.field[b].key) * (0.65 + R() * 0.7);
    next.push(ra >= rb ? a : b);
  }
  c.rounds.push(next);
  const prize = won ? PRIZE.win[c.round] + (ko ? PRIZE.ko : 0) : PRIZE.lose;
  c.money += prize;
  c.log.push({ round: c.round, opp: opponent({ ...c, rounds: c.rounds.slice(0, -1) }).name, won, ko, prize });
  if (!won) c.alive = false;
  else if (c.round === 2) { c.champion = true; c.alive = false; }
  else c.round++;
  return prize;
}
