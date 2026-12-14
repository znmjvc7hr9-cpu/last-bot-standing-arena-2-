// Phone / tablet controls: a joystick on the left (up = forward, sideways = turn), FIRE on the right
// (switches the weapon on/off; on a flipper every press fires it), and small CAM / PAUSE buttons.
// Pointer events, so it also works with a mouse (handy for testing: ?touch=1).
export const state = { thr: 0, turn: 0, active: false };
let onFire = null, onCam = null, onPause = null, root = null;
// only phones and tablets: a laptop with a touch screen still has a mouse / touchpad (hover + fine pointer)
export const isTouch = () => { const q = new URLSearchParams(location.search); if (q.has('touch')) return q.get('touch') !== '0'; return matchMedia('(hover: none) and (pointer: coarse)').matches; };
export function mount(cb) {
  onFire = cb.fire; onCam = cb.cam; onPause = cb.pause;
  if (root) return root;
  root = document.createElement('div'); root.id = 'touch';
  root.innerHTML = `<div class="stick"><div class="base"></div><div class="knob"></div></div>
    <button class="fire" type="button">FIRE<small>WEAPON</small></button>
    <div class="tbtns"><button type="button" data-t="cam">CAM</button><button type="button" data-t="pause">❚❚</button></div>
    <div class="rotate"><b>TURN YOUR PHONE SIDEWAYS</b><span>The arena needs the whole width.</span></div>`;
  document.body.appendChild(root);
  const stick = root.querySelector('.stick'), knob = root.querySelector('.knob');
  let id = null, c0 = null;
  const R = () => stick.getBoundingClientRect().width * 0.36;
  const set = (x, y) => {
    const r = R(), dx = x - c0.x, dy = y - c0.y, d = Math.hypot(dx, dy), k = d > r ? r / d : 1;
    const kx = dx * k, ky = dy * k;
    knob.style.transform = `translate(${kx}px, ${ky}px)`;
    // a little dead zone, then a curve that makes small corrections easy
    const sh = (v) => { const a = Math.abs(v); return a < 0.08 ? 0 : Math.sign(v) * Math.pow((a - 0.08) / 0.92, 1.4); };
    state.thr = sh(-ky / r); state.turn = sh(kx / r); state.active = true;
  };
  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault(); id = e.pointerId; try { stick.setPointerCapture(id); } catch (err) { /* synthetic pointer */ }
    const b = stick.getBoundingClientRect(); c0 = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    stick.classList.add('on'); set(e.clientX, e.clientY);
  });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e.clientX, e.clientY); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; state.thr = state.turn = 0; state.active = false; stick.classList.remove('on'); };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  const fire = root.querySelector('.fire');
  fire.addEventListener('pointerdown', (e) => { e.preventDefault(); fire.classList.add('down'); onFire && onFire(); });
  const up = () => fire.classList.remove('down');
  fire.addEventListener('pointerup', up); fire.addEventListener('pointercancel', up);
  root.querySelector('[data-t="cam"]').addEventListener('pointerdown', (e) => { e.preventDefault(); onCam && onCam(); });
  root.querySelector('[data-t="pause"]').addEventListener('pointerdown', (e) => { e.preventDefault(); onPause && onPause(); });
  return root;
}
export function setWeaponOn(on) { if (root) root.querySelector('.fire').classList.toggle('on', !!on); }
