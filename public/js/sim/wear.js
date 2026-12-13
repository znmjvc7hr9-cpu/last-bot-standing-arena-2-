// Damage that stays with a robot between fights (career mode): what broke, what's dented, what's cut.
// wearOf(robot) -> plain object (saved in localStorage); applyWear(robot, w) puts it back on a fresh robot.
// repairList(...) prices every fix; the player picks what to pay for, the rest goes into the next fight.
import { v3 } from './math.js';

export function wearOf(r) {
  const D = r.deform, W = r.weapon;
  return {
    armor: Object.fromEntries(Object.entries(r.armor).map(([f, a]) => [f, [+a.J.toFixed(1), a.on ? 1 : 0]])),
    dents: Object.fromEntries(Object.entries(D.faces).map(([f, F]) => [f, F.dents.map((d) => [+d.p.x.toFixed(4), +d.p.y.toFixed(4), +d.p.z.toFixed(4), +d.r.toFixed(4), +d.d.toFixed(4)])])),
    cracks: Object.fromEntries(Object.entries(D.faces).map(([f, F]) => [f, F.cracks])),
    wheels: r.wheels.map((w) => [w.on ? 1 : 0, +w.motor.dmg.toFixed(3), w.motor.dead ? 1 : 0, +(w.rub || 0).toFixed(2), w.jam ? 1 : 0]),
    weapon: W ? { dmg: +W.dmg.toFixed(3), broken: W.broken ? 1 : 0, mdmg: +W.motor.dmg.toFixed(3), mdead: W.motor.dead ? 1 : 0, bend: +(W.bend || 0).toFixed(4) } : null,
    bat: { dmg: +r.bat.dmg.toFixed(3), bad: r.bat.state !== 'ok' && r.bat.state !== 'dead' ? 1 : r.bat.dmg > 0.85 ? 1 : 0 },
    rx: { dmg: +r.rx.dmg.toFixed(3), dead: r.rx.dead ? 1 : 0 },
    frame: { dmg: +D.frame.dmg.toFixed(3), cracks: D.frame.cracks.map((c) => ({ face: c.face, side: c.side, p: [c.p.x, c.p.y, c.p.z] })), toe: { ...D.toe }, wobble: D.frame.wobble || 0, ws: D.frame.wobbleSide || 'L' },
    cut: D.wires.filter((w) => w.cut).map((w) => w.id),
    bits: r.bits.map((b) => (b.on ? 1 : 0)),
    weaponRub: +D.weaponRub.toFixed(2), flipJam: D.flipJam ? 1 : 0,
  };
}

// put a saved state on a robot that was just built (before the fight starts)
export function applyWear(r, w) {
  if (!w) return;
  const D = r.deform, M = r.m;
  for (const f in w.armor || {}) if (r.armor[f]) { r.armor[f].J = Math.min(r.armor[f].max, w.armor[f][0]); r.armor[f].on = !!w.armor[f][1]; }
  for (const f in w.dents || {}) {
    if (!D.faces[f]) continue;
    for (const [x, y, z, rr, d] of w.dents[f]) {
      D.faces[f].dents.push({ p: v3(x, y, z), r: rr, d }); D.faces[f].worst = Math.max(D.faces[f].worst, d);
      M.fx.push({ k: 'dent', r: r.idx, face: f, p: [x, y, z], d, rad: rr });
    }
  }
  for (const f in w.cracks || {}) if (D.faces[f]) { D.faces[f].cracks = w.cracks[f]; for (let i = 0; i < w.cracks[f]; i++) { const dt = D.faces[f].dents[i % Math.max(1, D.faces[f].dents.length)]; M.fx.push({ k: 'crack', r: r.idx, face: f, p: dt ? [dt.p.x, dt.p.y, dt.p.z] : [0, 0, 0], s: 0.015 }); } }
  (w.wheels || []).forEach((q, i) => { const wh = r.wheels[i]; if (!wh) return; wh.on = !!q[0]; wh.motor.dmg = q[1]; wh.motor.dead = !!q[2]; wh.rub = q[3]; wh.jam = !!q[4]; });
  if (w.weapon && r.weapon) { const W = r.weapon; W.dmg = w.weapon.dmg; W.broken = !!w.weapon.broken; W.motor.dmg = w.weapon.mdmg; W.motor.dead = !!w.weapon.mdead; W.bend = w.weapon.bend; }
  if (w.bat) { r.bat.dmg = w.bat.dmg; }
  if (w.rx) { r.rx.dmg = w.rx.dmg; r.rx.dead = !!w.rx.dead; }
  if (w.frame) {
    D.frame.dmg = w.frame.dmg; D.frame.cracks = (w.frame.cracks || []).map((c) => ({ face: c.face, side: c.side, p: v3(...c.p) }));
    D.toe = { ...w.frame.toe }; D.frame.wobble = w.frame.wobble; D.frame.wobbleSide = w.frame.ws;
    for (const c of D.frame.cracks) M.fx.push({ k: 'crack', r: r.idx, face: c.face, p: [c.p.x, c.p.y, c.p.z], s: 0.02, frame: true });
  }
  for (const id of w.cut || []) {
    const wr = D.wires.find((x) => x.id === id); if (!wr) continue;
    wr.cut = true;
    if (id === 'bat') r.bat.state = 'dead';
    else if (wr.wheel) wr.wheel.motor.dead = true;
    else if (id === 'wpn' || id === 'batw') { if (r.weapon) r.weapon.motor.dead = true; }
    else if (id === 'ant') r.rx.antennaCut = true;
    else if (id === 'sig') r.sigCut = true;
    else if (id === 'sigw') r.wsigCut = true;
    else if (id === 'flip') D.flipJam = true;
  }
  (w.bits || []).forEach((on, i) => { if (r.bits[i]) r.bits[i].on = !!on; });
  D.weaponRub = w.weaponRub || 0; if (w.flipJam) D.flipJam = true;
  // don't announce old damage again
  for (const k of ['batdmg', 'wbroke', 'wbend', 'wrub']) if ((k === 'batdmg' && r.bat.dmg > 0.35) || (k === 'wbroke' && r.weapon && r.weapon.broken) || (k === 'wbend' && r.weapon && r.weapon.bend > 0.02) || (k === 'wrub' && D.weaponRub > 0)) r.flags[k] = 1;
}

// prices: from the garage build's parts list when there is one, otherwise typical shop prices
const DEF = { motor: 18, wheel: 4, wmotor: 16, weapon: 14, battery: 9, rx: 14, frame: 30, panel: 12 };
export function repairList(d, w, prices = {}) {
  const P = { ...DEF, ...prices }, out = [];
  const add = (id, name, cost, must, fix) => out.push({ id, name, cost: Math.round(cost), must: !!must, fix });
  const FN = { top: 'TOP PLATE', bottom: 'BOTTOM PLATE', front: 'FRONT PLATE', back: 'BACK PLATE', left: 'LEFT SIDE ARMOR', right: 'RIGHT SIDE ARMOR' };
  for (const f in w.armor) {
    const [J, on] = w.armor[f], max = d.armor[f], pp = (prices.panels && prices.panels[f]) || P.panel;
    const dented = (w.dents[f] || []).some((x) => x[4] > 0.003) || (w.cracks[f] || 0) > 0;
    if (!on) add('arm_' + f, `NEW ${FN[f]} (TORN OFF)`, pp, false, (x) => { x.armor[f] = [max, 1]; x.dents[f] = []; x.cracks[f] = 0; });
    else if (J < max * 0.85 || dented) add('arm_' + f, `REPLACE ${FN[f]} (${Math.round(100 * J / max)} % LEFT${dented ? ', DENTED' : ''})`, pp * 0.8, false, (x) => { x.armor[f] = [max, 1]; x.dents[f] = []; x.cracks[f] = 0; });
  }
  (w.wheels || []).forEach((q, i) => {
    const id = d.wheels[i] ? d.wheels[i].id : String(i);
    if (!q[0]) add('whl_' + i, `${id} WHEEL + HUB (TORN OFF)`, P.wheel + 2, false, (x) => { x.wheels[i][0] = 1; x.wheels[i][3] = 0; x.wheels[i][4] = 0; });
    else if (q[3] > 0 || q[4]) add('rub_' + i, `${id} WHEEL RUBS: STRAIGHTEN THE ARMOR`, 3, false, (x) => { x.wheels[i][3] = 0; x.wheels[i][4] = 0; });
    if (q[2] || q[1] > 0.3) add('mot_' + i, `${id} DRIVE MOTOR (${q[2] ? 'DEAD' : Math.round(q[1] * 100) + ' % WORN'})`, P.motor, false, (x) => { x.wheels[i][1] = 0; x.wheels[i][2] = 0; });
  });
  if (w.weapon) {
    if (w.weapon.broken || w.weapon.dmg > 0.3 || w.weapon.bend > 0.01) add('wpn', `WEAPON: BEARINGS, BELT${w.weapon.bend > 0.01 ? ', STRAIGHTEN' : ''} (${w.weapon.broken ? 'BROKEN' : Math.round(w.weapon.dmg * 100) + ' % WORN'})`, P.weapon * (w.weapon.broken ? 1 : 0.5), false, (x) => { x.weapon.dmg = 0; x.weapon.broken = 0; x.weapon.bend = 0; });
    if (w.weapon.mdead || w.weapon.mdmg > 0.3) add('wmot', `WEAPON MOTOR (${w.weapon.mdead ? 'DEAD' : Math.round(w.weapon.mdmg * 100) + ' % WORN'})`, P.wmotor, false, (x) => { x.weapon.mdmg = 0; x.weapon.mdead = 0; });
  }
  if (w.bat.bad || w.bat.dmg > 0.15) add('bat', `BATTERY (${w.bat.bad ? 'PUNCTURED / BURNT: MUST BE REPLACED' : Math.round(w.bat.dmg * 100) + ' % DAMAGED, SAGS'})`, P.battery, w.bat.bad, (x) => { x.bat = { dmg: 0, bad: 0 }; });
  if (w.rx.dead || w.rx.dmg > 0.3) add('rx', `RECEIVER (${w.rx.dead ? 'DEAD: MUST BE REPLACED' : 'DAMAGED'})`, P.rx, w.rx.dead, (x) => { x.rx = { dmg: 0, dead: 0 }; });
  if (w.frame.cracks.length) add('frm', `FRAME: ${w.frame.cracks.length >= 3 ? 'SPLIT, NEW FRAME' : 'WELD ' + w.frame.cracks.length + ' CRACK' + (w.frame.cracks.length > 1 ? 'S' : '')}`, w.frame.cracks.length >= 3 ? P.frame : P.frame * 0.3 * w.frame.cracks.length, w.frame.cracks.length >= 3, (x) => { x.frame = { dmg: 0, cracks: [], toe: { L: 0, R: 0 }, wobble: 0, ws: 'L' }; });
  else if (w.frame.dmg > 0.2 || Math.abs(w.frame.toe.L) + Math.abs(w.frame.toe.R) > 0.02) add('frm', 'FRAME: STRAIGHTEN (BENT, PULLS TO ONE SIDE)', 8, false, (x) => { x.frame.dmg = 0; x.frame.toe = { L: 0, R: 0 }; });
  if (w.cut.length) add('wires', `RESOLDER ${w.cut.length} CUT WIRE${w.cut.length > 1 ? 'S' : ''}${w.cut.includes('bat') || w.cut.includes('sig') ? ' (ROBOT WON’T MOVE WITHOUT IT)' : ''}`, 2 * w.cut.length, w.cut.includes('bat') || w.cut.includes('sig'), (x) => { x.cut = []; });
  const lost = (w.bits || []).filter((b) => !b).length;
  if (lost) add('bits', `REPRINT ${lost} BROKEN PART${lost > 1 ? 'S' : ''}`, lost, false, (x) => { x.bits = x.bits.map(() => 1); });
  if (w.weaponRub || w.flipJam) add('rubw', 'BEND THE PLATES OFF THE WEAPON / FLIPPER', 3, false, (x) => { x.weaponRub = 0; x.flipJam = 0; });
  return out;
}
