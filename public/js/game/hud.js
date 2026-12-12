// Telemetry HUD: no health bars. Each robot shows what a real builder would watch:
// battery voltage (with sag under load) and charge, motor temperatures, weapon rpm and stored energy, radio, armor panels.
import { DESIGNS } from '../sim/designs.js';

const el = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
const tCol = (T) => (T < 70 ? 'ok' : T < 110 ? 'warm' : T < 150 ? 'hot' : 'crit');
const FACES = ['front', 'left', 'top', 'right', 'back', 'bottom'];

export class Hud {
  constructor(root) {
    this.root = root;
    root.innerHTML = '';
    this.top = el('<div class="hudTop"><div class="tele t0"></div><div class="clock"><div class="time">3:00</div><div class="sub"></div></div><div class="tele t1"></div></div>');
    this.feed = el('<div class="feed"></div>');
    this.center = el('<div class="bigmsg"></div>');
    this.counts = el('<div class="counts"></div>');
    this.help = el('<div class="help"></div>');
    root.append(this.top, this.counts, this.center, this.feed, this.help);
    this.tele = [this.top.querySelector('.t0'), this.top.querySelector('.t1')];
    this.built = [null, null];
  }
  setHelp(html) { this.help.innerHTML = html; }
  build(i, s, you) {
    const d = DESIGNS[s.k];
    const motors = s.tm.m.map((m, k) => `<div class="mot"><i></i><b>${d.wheels[k].id}</b><span></span></div>`).join('');
    this.tele[i].innerHTML = `
      <div class="tn"><span class="nm">${s.n}</span><span class="wn">${d.weaponName}${you ? ' · YOU' : ''}</span></div>
      <div class="row1"><div class="bat"><div class="v">8.40<small>V</small></div><div class="bar"><i></i></div><div class="bi"><span class="amp">0.0 A</span><span class="bt">22°C</span><span class="soc">100%</span></div></div>
      <div class="armw"><div class="arm">${FACES.map((f) => `<i class="f-${f}" title="${f} armor"></i>`).join('')}</div><small>FRONT·LEFT·TOP<br>RIGHT·BACK·BTM</small></div></div>
      <div class="row2"><div class="mots">${motors}</div>${d.weapon ? '<div class="wpn"><div class="rpm">0<small>RPM</small></div><div class="wsub"><span class="ej">0 J</span><span class="wt">22°C</span></div></div>' : '<div class="wpn lifter"><div class="rpm">DOWN</div><div class="wsub"><span>FLIPPER</span></div></div>'}<div class="rx">RX</div></div>`;
    this.built[i] = s.k;
  }
  update(view, youIdx) {
    view.r.forEach((s, i) => {
      if (this.built[i] !== s.k) this.build(i, s, youIdx.includes(i));
      const T = this.tele[i], tm = s.tm;
      T.querySelector('.v').innerHTML = tm.V.toFixed(2) + '<small>V</small>';
      T.querySelector('.v').className = 'v ' + (tm.V < 6.4 ? 'crit' : tm.V < 7.0 ? 'warm' : '');
      const bar = T.querySelector('.bar i'); bar.style.width = Math.round(tm.soc * 100) + '%'; bar.className = tm.soc < 0.2 ? 'crit' : tm.soc < 0.4 ? 'warm' : '';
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
    if (view.st === 'intro') { const n = Math.ceil(view.intro - view.t); this.big(n > 0 ? String(n) : 'FIGHT!'); }
  }
  big(text, sub = '', ms = 0) {
    this.center.innerHTML = text ? `<div class="b">${text}</div>${sub ? `<div class="s">${sub}</div>` : ''}` : '';
    clearTimeout(this.bt);
    if (ms) this.bt = setTimeout(() => (this.center.innerHTML = ''), ms);
  }
  log(e, names) {
    const who = e.r >= 0 ? `<b class="c${e.r}">${names[e.r] || ''}</b> ` : '';
    const row = el(`<div class="lg ${e.level}">${who}${e.text}</div>`);
    this.feed.prepend(row);
    while (this.feed.children.length > 6) this.feed.lastChild.remove();
    setTimeout(() => row.classList.add('old'), 6000);
  }
  clear() { this.feed.innerHTML = ''; this.center.innerHTML = ''; this.counts.innerHTML = ''; }
}
