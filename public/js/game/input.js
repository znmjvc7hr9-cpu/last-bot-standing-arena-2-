// Keyboard and gamepads. P1: W A S D + SPACE (weapon on/off). F is full screen (main.js). P2: arrows + ENTER (or right SHIFT / NUMPAD 0).
// Gamepad: left stick drives, A / right trigger toggles the weapon. One gamepad = P1, second = P2.
import { state as touch } from './touch.js';
const down = new Set();
const toggles = [false, false];
let onToggle = null;
const P1W = ['Space'], P2W = ['Enter', 'NumpadEnter', 'ShiftRight', 'Numpad0', 'Slash'];
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ...P1W, ...P2W]);
export let enabled = false;
export function setEnabled(v) { enabled = v; if (!v) down.clear(); document.body.classList.toggle('playing', !!v); }
// the FIRE button on a phone = the weapon key of player 1
export function pressWeapon() { if (!enabled) return; toggles[0] = !toggles[0]; onToggle && onToggle(0, toggles[0]); }
export const weaponOn = () => toggles[0];
export function resetWeapons() { toggles[0] = toggles[1] = false; }
export function onWeaponToggle(fn) { onToggle = fn; }
window.addEventListener('keydown', (e) => {
  if (!enabled) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (GAME_KEYS.has(e.code)) e.preventDefault();
  if (e.repeat) return;
  down.add(e.code);
  if (P1W.includes(e.code)) { toggles[0] = !toggles[0]; onToggle && onToggle(0, toggles[0]); }
  if (P2W.includes(e.code)) { toggles[1] = !toggles[1]; onToggle && onToggle(1, toggles[1]); }
});
window.addEventListener('keyup', (e) => down.delete(e.code));
window.addEventListener('blur', () => down.clear());

const padPrev = [{}, {}];
function pad(i) {
  const pads = (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter(Boolean);
  const p = pads[i]; if (!p) return null;
  const dz = (v) => (Math.abs(v) < 0.12 ? 0 : v);
  const thrStick = -dz(p.axes[1] || 0), turn = dz(p.axes[0] || 0);
  const rt = p.buttons[7] ? p.buttons[7].value : 0, lt = p.buttons[6] ? p.buttons[6].value : 0;
  const a = p.buttons[0] && p.buttons[0].pressed;
  if (a && !padPrev[i].a) { toggles[i] = !toggles[i]; onToggle && onToggle(i, toggles[i]); }
  padPrev[i].a = a;
  return { thr: Math.abs(thrStick) > 0.05 ? thrStick : rt - lt, turn };
}

// which: 0 = P1 keys (+pad 0), 1 = P2 keys (+pad 1), 'solo' = P1 keys OR arrows (+pad 0)
export function read(which) {
  const k = (c) => down.has(c);
  let thr = 0, turn = 0;
  const wasd = () => { thr += (k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0); turn += (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0); };
  const arrows = () => { thr += (k('ArrowUp') ? 1 : 0) - (k('ArrowDown') ? 1 : 0); turn += (k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0); };
  let idx = 0;
  if (which === 'solo') { wasd(); arrows(); }
  else if (which === 0) wasd();
  else { arrows(); idx = 1; }
  const p = pad(idx);
  if (p && (p.thr || p.turn)) { thr = p.thr; turn = p.turn; }
  if (idx === 0 && touch.active) { thr = touch.thr; turn = touch.turn; }
  if (which === 'solo' && toggles[1]) { toggles[0] = !toggles[0]; toggles[1] = false; onToggle && onToggle(0, toggles[0]); }
  return { thr: Math.max(-1, Math.min(1, thr)), turn: Math.max(-1, Math.min(1, turn)), weapon: toggles[idx] };
}
