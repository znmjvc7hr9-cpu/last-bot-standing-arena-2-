// Telemetry HUD: no health bars. Each robot shows what a real builder would watch:
// battery voltage (with sag under load) and charge, motor temperatures, weapon rpm and stored energy, radio, armor panels.
import { DESIGNS } from '../sim/designs.js';

const el = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
const tCol = (T) => (T < 70 ? 'ok' : T < 110 ? 'warm' : T < 150 ? 'hot' : 'crit');
const FACES = ['front', 'left', 'top', 'right', 'back', 'bottom'];

// short, glanceable messages: one or two words. Yellow = damaged, red = broken. (The full text stays in the
// result screen.) Returns null for messages that aren't worth a line.
const SIDE = { L: 'LEFT', R: 'RIGHT', LF: 'LEFT FRONT', LR: 'LEFT REAR', RF: 'RIGHT FRONT', RR: 'RIGHT REAR' };
const wheelName = (id) => (SIDE[id] || id) + ' WHEEL';
const motorName = (id) => (SIDE[id] || id) + ' MOTOR';
const faceName = (t) => t.replace('SIDE ARMOR', 'ARMOR');
export function shortMsg(e) {
  const t = e.text; let m;
  if ((m = t.match(/^BIG HIT: (\d+) J/))) return { s: 'HIT ' + m[1] + ' J', c: 'hit' };
  if ((m = t.match(/^(\w+) DRIVE MOTOR (SMASHED|BURNED OUT)/))) return { s: motorName(m[1]), c: 'bad' };
  if ((m = t.match(/^(\w+) DRIVE MOTOR OVERHEATING/))) return { s: motorName(m[1]) + ' HOT', c: 'warn' };
  if ((m = t.match(/^WEAPON MOTOR (OVERHEATING)/))) return { s: 'WEAPON MOTOR HOT', c: 'warn' };
  if ((m = t.match(/^WEAPON MOTOR (SMASHED|BURNED OUT)/))) return { s: 'WEAPON MOTOR', c: 'bad' };
  if ((m = t.match(/^(\w+) WHEEL TORN OFF/))) return { s: wheelName(m[1]), c: 'bad' };
  if ((m = t.match(/^(.+?) TORN OFF/))) return { s: faceName(m[1]), c: 'bad' };
  if ((m = t.match(/^(.+?) (DENTED|CRACKED)/)) && !/FRAME/.test(m[1])) return { s: faceName(m[1]), c: 'warn' };
  if ((m = t.match(/^(.+?) BENT INTO (\w+) WHEEL: WHEEL JAMMED/))) return { s: faceName(m[1]) + ' → ' + wheelName(m[2]), c: 'bad' };
  if ((m = t.match(/^(.+?) BENT INTO (\w+) WHEEL/))) return { s: faceName(m[1]) + ' → ' + wheelName(m[2]), c: 'warn' };
  if (/INTO THE WEAPON/.test(t)) return { s: 'ARMOR → WEAPON', c: 'warn' };
  if (/FLIPPER JAMMED/.test(t)) return { s: 'FLIPPER', c: 'bad' };
  if ((m = t.match(/^FRAME BENT: (LEFT|RIGHT)/))) return { s: m[1] + ' FRAME', c: 'warn' };
  if (/FRAME SPLIT/.test(t)) { m = t.match(/(LEFT|RIGHT) WHEEL POD/); return { s: 'FRAME → ' + (m ? m[1] + ' WHEELS' : 'WHEELS'), c: 'bad' }; }
  if (/FRAME CRACKED AGAIN/.test(t)) return { s: 'FRAME', c: 'bad' };
  if (/FRAME CRACKED/.test(t)) return { s: 'FRAME', c: 'warn' };
  if ((m = t.match(/^(\w+) MOTOR WIRE CUT/))) return { s: motorName(m[1]) + ' WIRE', c: 'bad' };
  if (/BATTERY LEAD CUT/.test(t)) return { s: 'BATTERY WIRE', c: 'bad' };
  if (/WEAPON MOTOR WIRE CUT/.test(t)) return { s: 'WEAPON WIRE', c: 'bad' };
  if (/ANTENNA WIRE CUT/.test(t)) return { s: 'ANTENNA', c: 'warn' };
  if (/LIPO FIRE/.test(t)) return { s: 'BATTERY FIRE', c: 'bad' };
  if (/BATTERY (PUNCTURED|OVERHEATED)/.test(t)) return { s: 'BATTERY', c: 'bad' };
  if (/BATTERY FLAT/.test(t)) return { s: 'BATTERY FLAT', c: 'bad' };
  if (/BATTERY (DAMAGED|CRUSHED|HOT|SAG)/.test(t)) return { s: 'BATTERY', c: 'warn' };
  if (/RECEIVER DESTROYED/.test(t)) return { s: 'RECEIVER', c: 'bad' };
  if (/WEAPON BELT SNAPPED/.test(t)) return { s: 'WEAPON', c: 'bad' };
  if (/(BAR|DRUM) BENT/.test(t)) return { s: t.startsWith('BAR') ? 'BAR' : 'DRUM', c: 'warn' };
  if (/^COUNTED OUT/.test(t)) return { s: 'COUNTED OUT', c: 'bad' };
  if (/REFEREE/.test(t)) return { s: 'REFEREE: SEPARATED', c: 'info' };
  if (/ELECTRONICS RIPPED OUT/.test(t)) return { s: 'ELECTRONICS RIPPED OUT', c: 'bad' };
  if (/HAMMER/.test(t)) return { s: 'HAMMER', c: 'warn' };
  if (/FLOOR SAW/.test(t)) return { s: 'SAW', c: 'warn' };
  if (/FELL INTO THE PIT/.test(t)) return { s: 'IN THE PIT', c: 'bad' };
  if (/PIT IS OPEN/.test(t)) return { s: 'THE PIT IS OPEN', c: 'info' };
  if (/WEDGE DEFLECTED/.test(t)) return { s: 'DEFLECTED', c: 'info' };
  if (/DRIVE SIGNAL WIRE CUT/.test(t)) return { s: 'DRIVE SIGNAL WIRE', c: 'bad' };
  if (/WEAPON SIGNAL WIRE CUT/.test(t)) return { s: 'WEAPON SIGNAL WIRE', c: 'bad' };
  if (/WEAPON POWER WIRE CUT/.test(t)) return { s: 'WEAPON POWER WIRE', c: 'bad' };
  if (/FLIPPER SIGNAL WIRE CUT/.test(t)) return { s: 'FLIPPER WIRE', c: 'bad' };
  return { s: t.length > 28 ? t.slice(0, 26) + '…' : t, c: e.level === 'bad' ? 'bad' : e.level === 'warn' ? 'warn' : 'info' };
}

export class Hud {
  constructor(root) {
    this.root = root;
    root.innerHTML = '';
    const xr = (i) => `<div class="xray x${i}"><span class="xl">DAMAGE VIEW</span><div class="xb"></div><div class="xi"></div></div>`;
    this.top = el(`<div class="hudTop"><div class="col c0"><div class="tele t0"></div>${xr(0)}</div><div class="clock"><div class="time">3:00</div><div class="sub"></div></div><div class="col c1"><div class="tele t1"></div>${xr(1)}</div></div>`);
    this.feed = el('<div class="feed"></div>');
    this.center = el('<div class="bigmsg"></div>');
    this.counts = el('<div class="counts"></div>');
    this.help = el('<div class="help"></div>');
    root.append(this.top, this.counts, this.center, this.feed, this.help);
    this.tele = [this.top.querySelector('.t0'), this.top.querySelector('.t1')];
    this.xr = [this.top.querySelector('.x0'), this.top.querySelector('.x1')];
    this.built = [null, null];
  }
  setHelp(html) { this.help.innerHTML = html; }
  build(i, s, you) {
    const d = DESIGNS[s.k];
    const motors = s.tm.m.map((m, k) => `<div class="mot"><i></i><b>${d.wheels[k].id}</b><span></span></div>`).join('');
    this.tele[i].innerHTML = `
      <div class="tn"><span class="nm">${s.n}</span><span class="wn">${d.weaponName}${you ? ' · YOU' : ''}</span></div>
      <div class="row1"><div class="bat"><div class="vline"><div class="v">8.40<small>V</small></div><div class="cells"><i></i><i></i><i></i><i></i><b></b></div></div><div class="bi"><span class="amp">0.0 A</span><span class="bt">22°C</span><span class="soc">100%</span><span class="frm">FRAME OK</span></div></div>
      <div class="armw"><div class="arm">${FACES.map((f) => `<i class="f-${f}" title="${f} armor"></i>`).join('')}</div><small>FRONT·LEFT·TOP<br>RIGHT·BACK·BTM</small></div></div>
      <div class="row2"><div class="mots">${motors}</div>${d.weapon ? '<div class="wpn"><div class="rpm">0<small>RPM</small></div><div class="wsub"><span class="ej">0 J</span><span class="wt">22°C</span></div></div>' : '<div class="wpn lifter"><div class="rpm">DOWN</div><div class="wsub"><span>FLIPPER</span></div></div>'}<div class="rx">RX</div></div>`;
    this.built[i] = s.k;
  }
  update(view, youIdx) {
    view.r.forEach((s, i) => {
      if (this.built[i] !== s.k) this.build(i, s, youIdx.includes(i));
      const T = this.tele[i], tm = s.tm;
      // what is broken, in a few words, inside the damage view (red = broken, yellow = damaged)
      const xb = this.xr[i] && this.xr[i].querySelector('.xb');
      if (xb) {
        const d = DESIGNS[s.k], bad = [], warn = [], ids = d ? d.wheels.map((w) => w.id) : [];
        const deadM = tm.m.map((m, k) => (m[1] === 2 || !m[2] ? ids[k] : null)).filter(Boolean), wornM = tm.m.map((m, k) => (m[1] === 1 || m[4] ? ids[k] : null)).filter(Boolean);
        if (deadM.length) bad.push((deadM.length === ids.length ? 'ALL' : deadM.join(' ')) + ' WHEEL' + (deadM.length > 1 ? 'S' : ''));
        if (tm.w && tm.w[2] === 2) bad.push('WEAPON'); else if (tm.w && (tm.w[2] === 1 || tm.wr || tm.wb > 0.02)) warn.push('WEAPON');
        if (tm.fj) bad.push('FLIPPER');
        if (tm.bs !== 'ok') bad.push('BATTERY'); else if (tm.bd > 0.35) warn.push('BATTERY');
        if (tm.rx === 2) bad.push('RECEIVER'); else if (tm.rx === 1) warn.push('RECEIVER');
        const fr = tm.fr || [0, 0, 0]; if (fr[1] >= 2) bad.push('FRAME'); else if (fr[1] || fr[2] > 0.02) warn.push('FRAME');
        const torn = Object.entries(tm.a).filter(([, v]) => v < 0).map(([f]) => f.toUpperCase());
        if (torn.length) bad.push(torn.join(' ') + ' ARMOR GONE');
        if (wornM.length) warn.push(wornM.join(' ') + ' WHEEL');
        const html = bad.map((t) => `<b>${t}</b>`).join('') + warn.map((t) => `<i>${t}</i>`).join('');
        if (xb.innerHTML !== html) xb.innerHTML = html;
      }
      T.querySelector('.v').innerHTML = tm.V.toFixed(2) + '<small>V</small>';
      const nc = (DESIGNS[s.k] && DESIGNS[s.k].battery ? DESIGNS[s.k].battery.cells : 2) / 2;
      T.querySelector('.v').className = 'v ' + (tm.V < 6.4 * nc ? 'crit' : tm.V < 7.0 * nc ? 'warm' : '');
      // battery as 4 cells, like a phone
      const lvl = tm.bs === 'ok' ? tm.soc * 4 : 0, cls = lvl <= 1 ? 'crit' : lvl <= 2 ? 'warm' : 'ok';
      T.querySelectorAll('.cells i').forEach((c, k) => { const f = Math.max(0, Math.min(1, lvl - k)); c.style.setProperty('--f', f); c.className = f > 0 ? cls : ''; });
      const fr = tm.fr || [0, 0, 0], frm = T.querySelector('.frm');
      frm.textContent = fr[1] >= 3 ? 'FRAME SPLIT' : fr[1] ? 'FRAME CRACKED ×' + fr[1] : fr[2] > 0.02 ? 'FRAME BENT' : 'FRAME OK';
      frm.className = 'frm ' + (fr[1] >= 2 ? 'crit' : fr[1] || fr[2] > 0.02 ? 'warm' : '');
      T.querySelector('.amp').textContent = tm.I.toFixed(1) + ' A';
      const bt = T.querySelector('.bt'); bt.textContent = tm.bs === 'fire' ? 'FIRE' : tm.bs === 'venting' ? 'VENTING' : tm.bs === 'dead' ? 'FLAT' : tm.bT + '°C'; bt.className = 'bt ' + (tm.bs !== 'ok' ? 'crit' : tCol(tm.bT + 30) + (tm.bd > 0.35 ? ' crit' : ''));
      T.querySelector('.soc').textContent = Math.round(tm.soc * 100) + '%';
      const mots = T.querySelectorAll('.mot');
      tm.m.forEach((m, k) => {
        const e = mots[k]; if (!e) return;
        const [Tm, st, on] = m;
        e.className = 'mot ' + (!on ? 'gone' : st === 2 ? 'dead' : tCol(Tm) + (st === 1 ? ' dmg' : ''));
        e.querySelector('i').style.height = Math.min(100, Math.max(4, (Tm - 20) / 1.45)) + '%';
        e.querySelector('span').textContent = !on ? 'OFF' : st === 2 ? 'DEAD' : m[4] === 2 ? 'JAM' : m[4] === 1 ? 'RUB' : Tm + '°';
        if (on && st !== 2 && m[4]) e.classList.add('hot');
      });
      if (tm.w) {
        const W = T.querySelector('.wpn');
        W.className = 'wpn ' + (tm.w[2] === 2 ? 'dead' : tCol(tm.w[1]) + (tm.w[3] ? ' on' : ''));
        T.querySelector('.rpm').innerHTML = (tm.w[2] === 2 ? 'BROKEN' : tm.w[0].toLocaleString('en')) + '<small>RPM</small>';
        T.querySelector('.ej').textContent = tm.w[4] + ' J';
        T.querySelector('.wt').textContent = (tm.wr ? 'DRAGGING · ' : tm.wb > 0.02 ? 'BENT · ' : '') + tm.w[1] + '°C';
      }
      if (tm.lf !== null && tm.lf !== undefined) { const W = T.querySelector('.wpn'); W.className = 'wpn lifter' + (tm.lf > 0.05 ? ' on' : ''); T.querySelector('.rpm').innerHTML = tm.fj ? 'JAMMED' : tm.lf > 0.05 ? 'FIRE!' : 'DOWN'; }
      T.querySelector('.rx').className = 'rx ' + (tm.rx === 2 ? 'dead' : tm.rx === 1 ? 'warm' : 'ok');
      for (const f of FACES) { const a = tm.a[f], e = T.querySelector('.f-' + f); if (e) { e.className = 'f-' + f + ' ' + (a < 0 ? 'gone' : a < 0.35 ? 'hot' : a < 0.7 ? 'warm' : 'ok'); } }
      T.classList.toggle('isout', !!tm.out);
    });
    // clock
    const left = Math.max(0, view.tl - view.ft);
    this.top.querySelector('.time').textContent = view.st === 'intro' ? '3:00' : Math.floor(left / 60) + ':' + String(Math.floor(left % 60)).padStart(2, '0');
    this.top.querySelector('.sub').textContent = view.st === 'over' ? 'FINISHED' : 'NO TIME LIMIT IN REAL LIFE · JUDGES AT 0:00';
    // counts
    this.counts.innerHTML = view.r.map((s, i) => (s.tm.c >= 2.5 && !s.tm.out && view.st === 'fight' ? `<div class="cnt c${i}"><small>${s.n} NOT MOVING</small>${Math.max(1, 10 - Math.floor(s.tm.c))}</div>` : '')).join('');
    // intro countdown
    // (online the guest's picture runs a little behind the 'go' message, so the countdown is cleared here
    // when the picture itself leaves the intro; otherwise the last digit stayed on screen)
    if (view.st === 'intro') { const n = Math.ceil(view.intro - view.t); this.big(n > 0 ? String(n) : 'FIGHT!'); }
    else if (this.lastSt === 'intro') this.big('FIGHT!', '', 900);
    this.lastSt = view.st;
  }
  big(text, sub = '', ms = 0) {
    this.center.innerHTML = text ? `<div class="b">${text}</div>${sub ? `<div class="s">${sub}</div>` : ''}` : '';
    clearTimeout(this.bt);
    if (ms) this.bt = setTimeout(() => (this.center.innerHTML = ''), ms);
  }
  log(e, names) {
    const sm = shortMsg(e); if (!sm) return;
    const who = e.r >= 0 ? `<b class="c${e.r}">${names[e.r] || ''}</b> ` : '';
    const row = el(`<div class="lg ${sm.c}">${who}<span class="m ${sm.c}">${sm.s}</span></div>`);
    this.feed.prepend(row);
    while (this.feed.children.length > 6) this.feed.lastChild.remove();
    setTimeout(() => row.classList.add('old'), 6000);
  }
  // where the damage views are, in canvas pixels
  xrayRects() {
    if (this.root.classList.contains('hidden')) return null;
    return this.xr.map((x) => { const r = x.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  }
  xrayInfo(i, text, level) {
    const x = this.xr[i]; if (!x) return;
    const t = x.querySelector('.xi'); t.textContent = text; t.className = 'xi on ' + (level || '');
    clearTimeout(x._t); x._t = setTimeout(() => t.classList.remove('on'), 3500);
  }
  toast(text) {
    let t = this.root.querySelector('.toast'); if (!t) { t = el('<div class="toast"></div>'); this.root.append(t); }
    t.textContent = text; t.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.remove('on'), 1100);
  }
  net(t) { if (!this.netEl) { this.netEl = document.createElement('div'); this.netEl.className = 'netinfo'; this.top.querySelector('.clock').appendChild(this.netEl); } this.netEl.textContent = t; }
  clear() { if (this.netEl) this.netEl.textContent = ''; this.xr.forEach((x) => (x.querySelector('.xi').textContent = '')); this.feed.innerHTML = ''; this.center.innerHTML = ''; this.counts.innerHTML = ''; }
}
