// Catalog of real-world RC / robot parts for the garage. Names are generic size codes (what hobby shops call
// them), not brands. Specs are typical datasheet values for parts of that size; prices are typical shop prices.
// The simulation uses these numbers directly: motor constants, current, heat and battery sag all come from here.

// What each spec means (shown in the garage)
export const SPEC_HELP = {
  drive: 'RPM = wheel speed at the rated voltage (more RPM = faster, less push). STALL = current when the wheel is blocked: more stall current = more torque, but more heat and a bigger ESC. RATED = the voltage it is made for: running a 6 V motor on 3S makes it fast but it cooks.',
  desc: 'The drive ESC sends power to the wheel motors (one channel per side). AMPS = what each channel can deliver before it limits: too small and your robot can’t push.',
  wheels: 'Bigger wheels = faster and more ground clearance (a drum must be smaller than the wheels). Rubber grips best, printed TPU slides.',
  battery: 'S = cells in series (2S ≈ 7.4 V, 3S ≈ 11.1 V: everything spins 50 % faster and heats more). mAh = how long it lasts. C = how much current it can give: mAh × C. Too little and the voltage sags when the weapon spins up.',
  wmotor: 'KV = RPM per volt with no load. With the belt reduction it sets the weapon’s top speed. Ω = winding resistance: lower spins up harder but needs more current. MAX A = what the motor survives for long.',
  wesc: 'The weapon ESC limits the spin-up current. Bigger = faster spin-up, but heavier, and the battery must deliver it.',
  belt: 'A belt with pulleys slows the weapon down and multiplies its torque: slower top speed, but it spins up faster and bites deeper.',
  weapon: 'The weapon stores energy like a flywheel: E = ½ I ω². Mass far from the axle (long bar, big drum) stores much more energy but takes longer to spin up.',
  armor: 'Every plate soaks energy before it dents, cracks and tears off. Strength grows with thickness. Metal is strong but heavy; printed plastic is light but cracks.',
  frame: 'The frame holds everything together. A cracked frame loosens the armor, then the wheel pods sag, then the frame splits and the wheels fall off.',
};

// brushed gearmotors for the drive: rated volts, rpm at rated volts (output shaft), stall amps at rated volts,
// gearbox efficiency, grams, $, burn-out temperature of the windings/brushes
export const DRIVE_MOTORS = {
  'n20-150': { name: 'N20 GEARMOTOR 150 RPM 6V', v: 6, rpm: 150, stall: 0.7, eta: 0.55, g: 10, usd: 3, Tburn: 150, note: 'Cheap and slow. Weak brushes.' },
  'n20-300': { name: 'N20 GEARMOTOR 300 RPM 6V', v: 6, rpm: 300, stall: 0.7, eta: 0.58, g: 10, usd: 3, Tburn: 150, note: 'Cheap all-rounder. Struggles in pushing matches.' },
  'hp-100': { name: 'MICRO METAL HP 100:1 6V', v: 6, rpm: 320, stall: 1.6, eta: 0.62, g: 10.5, usd: 18, Tburn: 165, note: 'Strong pusher, slow.' },
  'hp-75': { name: 'MICRO METAL HP 75:1 6V', v: 6, rpm: 420, stall: 1.6, eta: 0.64, g: 10.5, usd: 18, Tburn: 165, note: 'The classic 500 g drive.' },
  'hp-50': { name: 'MICRO METAL HP 50:1 6V', v: 6, rpm: 625, stall: 1.6, eta: 0.66, g: 10, usd: 18, Tburn: 165, note: 'Fast. Harder to aim.' },
  'hpcb-100': { name: 'MICRO METAL HPCB 100:1 6V', v: 6, rpm: 320, stall: 1.6, eta: 0.63, g: 10.5, usd: 22, Tburn: 190, note: 'Carbon brushes: takes much more heat.' },
  'hpcb12-50': { name: 'MICRO METAL HPCB 50:1 12V', v: 12, rpm: 625, stall: 0.75, eta: 0.66, g: 10.5, usd: 22, Tburn: 190, note: 'Made for 3S. Slow and weak on 2S.' },
  '370-300': { len: 50, dia: 24, name: '370 GEARMOTOR 300 RPM 12V', v: 12, rpm: 300, stall: 2.4, eta: 0.6, g: 52, usd: 9, Tburn: 175, note: 'Huge torque, very heavy for this class.' },
};
export const DRIVE_ESCS = {
  'dual-2a': { fp: [16, 14], name: 'DUAL BRUSHED ESC 2A', amps: 2, g: 4, usd: 8, note: 'Tiny. Limits current: weak pushing.' },
  'dual-5a': { fp: [24, 20], name: 'DUAL BRUSHED ESC 5A', amps: 5, g: 7, usd: 12, note: 'Plenty for micro metal gearmotors.' },
  'dual-10a': { fp: [30, 24], name: 'DUAL BRUSHED ESC 10A', amps: 10, g: 14, usd: 18, note: 'For big motors or 4WD on one channel per side.' },
};
export const WHEELS = {
  'foam-50': { name: '50 mm FOAM TYRE', d: 50, w: 16, mu: 0.85, g: 5, usd: 3, note: 'Light, decent grip, low.' },
  'rub-60': { name: '60 mm RUBBER TYRE', d: 60, w: 18, mu: 0.95, g: 12, usd: 4, note: 'Best grip.' },
  'foam-60': { name: '60 mm FOAM TYRE', d: 60, w: 18, mu: 0.85, g: 6, usd: 4, note: 'Light.' },
  'tpu-60': { name: '60 mm PRINTED TPU WHEEL', d: 60, w: 16, mu: 0.72, g: 9, usd: 1, note: 'Nearly free. Slides more.' },
  'rub-70': { name: '70 mm RUBBER TYRE', d: 70, w: 20, mu: 0.95, g: 17, usd: 5, note: 'Fast, high clearance, heavy.' },
};
export const BATTERIES = {
  '2s-300': { fp: [40, 20], name: '2S 300 mAh 45C LIPO', s: 2, mah: 300, c: 45, r: 0.06, g: 19, usd: 6 },
  '2s-450': { fp: [44, 26], name: '2S 450 mAh 75C LIPO', s: 2, mah: 450, c: 75, r: 0.035, g: 28, usd: 8 },
  '2s-650': { fp: [46, 32], name: '2S 650 mAh 50C LIPO', s: 2, mah: 650, c: 50, r: 0.032, g: 38, usd: 9 },
  '2s-850': { fp: [55, 32], name: '2S 850 mAh 50C LIPO', s: 2, mah: 850, c: 50, r: 0.028, g: 50, usd: 11 },
  '3s-300': { fp: [42, 22], name: '3S 300 mAh 45C LIPO', s: 3, mah: 300, c: 45, r: 0.075, g: 28, usd: 9 },
  '3s-450': { fp: [46, 30], name: '3S 450 mAh 75C LIPO', s: 3, mah: 450, c: 75, r: 0.05, g: 40, usd: 11 },
  '3s-650': { fp: [55, 33], name: '3S 650 mAh 50C LIPO', s: 3, mah: 650, c: 50, r: 0.045, g: 56, usd: 13 },
};
// brushless outrunners for spinners: kv [rpm/V], rm winding resistance [ohm], imax continuous [A]
export const WEAPON_MOTORS = {
  '1404-3800': { dia: 18, name: '1404 3800KV OUTRUNNER', kv: 3800, rm: 0.17, imax: 10, g: 9, usd: 11, note: 'Tiny. For small drums.' },
  '1806-2300': { dia: 23, name: '1806 2300KV OUTRUNNER', kv: 2300, rm: 0.117, imax: 12, g: 18, usd: 12, note: 'Light and common.' },
  '2204-2300': { dia: 27, name: '2204 2300KV OUTRUNNER', kv: 2300, rm: 0.08, imax: 18, g: 25, usd: 14, note: 'Strong for its weight.' },
  '2205-2300': { dia: 27, name: '2205 2300KV OUTRUNNER', kv: 2300, rm: 0.065, imax: 26, g: 28, usd: 16, note: 'Beetle favourite.' },
  '2207-1750': { dia: 28, name: '2207 1750KV OUTRUNNER', kv: 1750, rm: 0.06, imax: 30, g: 32, usd: 20, note: 'Lots of torque, lower speed.' },
  '2810-1100': { dia: 35, name: '2810 1100KV OUTRUNNER', kv: 1100, rm: 0.06, imax: 35, g: 58, usd: 25, note: 'Heavy. Spins big weapons up fast.' },
};
export const WEAPON_ESCS = {
  'bl-12a': { fp: [20, 12], name: 'BRUSHLESS ESC 12A', amps: 12, rOn: 0.012, g: 6, usd: 9, note: 'Light. Slow spin-up.' },
  'bl-20a': { fp: [24, 14], name: 'BRUSHLESS ESC 20A', amps: 20, rOn: 0.008, g: 9, usd: 11, note: '' },
  'bl-30a': { fp: [28, 16], name: 'BRUSHLESS ESC 30A', amps: 30, rOn: 0.006, g: 13, usd: 14, note: 'Typical weapon ESC.' },
  'bl-45a': { fp: [34, 20], name: 'BRUSHLESS ESC 45A', amps: 45, rOn: 0.004, g: 20, usd: 20, note: 'Fast spin-up, heavy, pulls a lot from the battery.' },
};
export const BELTS = {
  1: { name: 'DIRECT DRIVE 1:1', g: 0, usd: 0 },
  1.5: { name: 'BELT 1.5:1', g: 5, usd: 5 },
  2: { name: 'BELT 2:1', g: 6, usd: 5 },
  2.5: { name: 'BELT 2.5:1', g: 7, usd: 6 },
  3: { name: 'BELT 3:1', g: 8, usd: 6 },
};
export const WEAPON_MATS = {
  steel: { name: 'TOOL STEEL', rho: 7.85, usd: 0.12 },
  hardox: { name: 'HARDOX', rho: 7.85, usd: 0.16 },
  ti: { name: 'TITANIUM', rho: 4.43, usd: 0.9 },
  al: { name: 'ALUMINIUM', rho: 2.7, usd: 0.06 },
};
export const BAR_LEN = [120, 140, 160, 170];      // mm, 20 mm wide
export const BAR_T = [3, 4, 5, 6];                // mm
export const DRUM_D = [40, 46, 50, 54];           // mm
export const DRUM_W = [50, 60, 72];               // mm
export const DRUM_WALL = [2, 3, 4];               // mm
export const FLIPPERS = {
  soft: { name: 'SPRING FLIPPER', g: 14, usd: 9, torque: 10, speed: 40, max: 1.15, note: 'Light. Lifts, rarely throws.' },
  std: { name: 'SERVO-LINKAGE FLIPPER', g: 22, usd: 18, torque: 16, speed: 52, max: 1.35, note: 'Throws robots onto their backs.' },
  max: { name: 'BRUSHLESS FLIPPER', g: 34, usd: 32, torque: 22, speed: 60, max: 1.45, note: 'Throws robots across the arena.' },
};
export const RECEIVER = { fp: [18, 12], name: 'MICRO RECEIVER + SWITCH', g: 6, usd: 14 };
export const WIRE_G_PER_M = 9;       // silicone wire, a pair, grams per metre
