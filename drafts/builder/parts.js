// Catalog of real-world RC / robot parts. Names are generic size codes (what hobby shops call them), not brands.
// Specs are typical datasheet values for parts of that size; prices are typical shop prices in USD.
// The simulation uses these numbers directly: the motor model, current, heat, battery sag all come from here.

// ---- brushed gearmotors for the drive (specs at the rated voltage, at the output shaft)
//   v: rated volts, rpm: no-load rpm at v, stall: stall current at v [A], eta: gearbox efficiency, g: grams
export const DRIVE_MOTORS = [
  { id: 'n20-300', name: 'N20 GEARMOTOR 300 RPM', v: 6, rpm: 300, stall: 0.8, eta: 0.6, g: 10, usd: 3, note: 'Slow and strong. Cheap.' },
  { id: 'n20-600', name: 'N20 GEARMOTOR 600 RPM', v: 6, rpm: 600, stall: 0.8, eta: 0.62, g: 10, usd: 3, note: 'Cheap all-rounder.' },
  { id: 'n20-1000', name: 'N20 GEARMOTOR 1000 RPM', v: 6, rpm: 1000, stall: 0.8, eta: 0.65, g: 10, usd: 3, note: 'Fast, weak, cheap brushes.' },
  { id: 'mm-hp-50', name: 'MICRO METAL 50:1 HP 6V', v: 6, rpm: 625, stall: 1.6, eta: 0.62, g: 10, usd: 18, note: 'High-power micro metal gearmotor. Good pusher.' },
  { id: 'mm-hp-30', name: 'MICRO METAL 30:1 HP 6V', v: 6, rpm: 1000, stall: 1.6, eta: 0.65, g: 10, usd: 18, note: 'The classic beetle drive.' },
  { id: 'mm-hpcb-30-12', name: 'MICRO METAL 30:1 HPCB 12V', v: 12, rpm: 1100, stall: 0.75, eta: 0.66, g: 10.5, usd: 22, note: 'Long-life carbon brushes, made for 3S.' },
  { id: 'mm-hpcb-15', name: 'MICRO METAL 15:1 HPCB 6V', v: 6, rpm: 2100, stall: 1.6, eta: 0.7, g: 10, usd: 22, note: 'Very fast. Struggles to push.' },
  { id: '370-500', name: '370 GEARMOTOR 500 RPM 12V', v: 12, rpm: 500, stall: 2.4, eta: 0.6, g: 52, usd: 9, note: 'Big and tough, very heavy for this class.' },
];

// ---- brushless outrunners for the weapon: kv [rpm/V], rm: winding resistance [ohm], imax: rated current [A]
export const WEAPON_MOTORS = [
  { id: '1404-3800', name: '1404 3800KV OUTRUNNER', kv: 3800, rm: 0.17, imax: 10, g: 9, usd: 11, note: 'Tiny. Fine for small drums.' },
  { id: '1806-2300', name: '1806 2300KV OUTRUNNER', kv: 2300, rm: 0.117, imax: 12, g: 18, usd: 12, note: 'Light and common.' },
  { id: '2204-2300', name: '2204 2300KV OUTRUNNER', kv: 2300, rm: 0.08, imax: 18, g: 25, usd: 14, note: 'Strong for its weight.' },
  { id: '2205-2300', name: '2205 2300KV OUTRUNNER', kv: 2300, rm: 0.065, imax: 26, g: 28, usd: 16, note: 'Beetle favourite.' },
  { id: '2207-1750', name: '2207 1750KV OUTRUNNER', kv: 1750, rm: 0.06, imax: 30, g: 32, usd: 20, note: 'Lots of torque, slower.' },
  { id: '2810-1100', name: '2810 1100KV OUTRUNNER', kv: 1100, rm: 0.06, imax: 35, g: 58, usd: 25, note: 'Heavyweight. Spins big blades up fast.' },
];

// ---- speed controllers. Drive: dual brushed (one channel per side). Weapon: brushless.
//   amps: continuous rating per channel; rOn: on-resistance used for heat [ohm]
export const DRIVE_ESCS = [
  { id: 'dual-2a', name: 'DUAL BRUSHED ESC 2A', amps: 2, rOn: 0.12, g: 4, usd: 8, note: 'Tiny. Burns out if you stall big motors.' },
  { id: 'dual-5a', name: 'DUAL BRUSHED ESC 5A', amps: 5, rOn: 0.05, g: 7, usd: 12, note: 'Plenty for micro metal gearmotors.' },
  { id: 'dual-10a', name: 'DUAL BRUSHED ESC 10A', amps: 10, rOn: 0.025, g: 14, usd: 18, note: 'Overkill, but never gets hot.' },
];
export const WEAPON_ESCS = [
  { id: 'bl-12a', name: 'BRUSHLESS ESC 12A', amps: 12, rOn: 0.012, g: 6, usd: 9, note: 'Light. Limits spin-up current.' },
  { id: 'bl-20a', name: 'BRUSHLESS ESC 20A', amps: 20, rOn: 0.008, g: 9, usd: 11, note: '' },
  { id: 'bl-30a', name: 'BRUSHLESS ESC 30A', amps: 30, rOn: 0.006, g: 13, usd: 14, note: 'Typical beetle weapon ESC.' },
  { id: 'bl-45a', name: 'BRUSHLESS ESC 45A', amps: 45, rOn: 0.004, g: 20, usd: 20, note: 'Fast spin-up, heavy.' },
];

// ---- LiPo packs: s cells, mah, c rating, r: internal resistance of the pack [ohm]
export const BATTERIES = [
  { id: '2s-300', name: '2S 300 mAh 45C LIPO', s: 2, mah: 300, c: 45, r: 0.06, g: 19, usd: 6 },
  { id: '2s-450', name: '2S 450 mAh 75C LIPO', s: 2, mah: 450, c: 75, r: 0.035, g: 28, usd: 8 },
  { id: '2s-650', name: '2S 650 mAh 50C LIPO', s: 2, mah: 650, c: 50, r: 0.032, g: 38, usd: 9 },
  { id: '2s-850', name: '2S 850 mAh 50C LIPO', s: 2, mah: 850, c: 50, r: 0.028, g: 50, usd: 11 },
  { id: '3s-450', name: '3S 450 mAh 75C LIPO', s: 3, mah: 450, c: 75, r: 0.05, g: 40, usd: 11 },
  { id: '3s-650', name: '3S 650 mAh 50C LIPO', s: 3, mah: 650, c: 50, r: 0.045, g: 56, usd: 13 },
];

// ---- wheels: d diameter [mm], mu grip on steel
export const WHEELS = [
  { id: 'foam-50', name: '50 mm FOAM TYRE', d: 50, w: 16, mu: 0.85, g: 5, usd: 3, note: 'Light, decent grip.' },
  { id: 'rub-60', name: '60 mm RUBBER TYRE', d: 60, w: 18, mu: 0.95, g: 12, usd: 4, note: 'Best grip.' },
  { id: 'foam-60', name: '60 mm FOAM TYRE', d: 60, w: 18, mu: 0.85, g: 6, usd: 4, note: '' },
  { id: 'tpu-60', name: '60 mm PRINTED TPU WHEEL', d: 60, w: 16, mu: 0.75, g: 9, usd: 1, note: 'Free if you have a printer. Slides more.' },
  { id: 'rub-70', name: '70 mm RUBBER TYRE', d: 70, w: 20, mu: 0.95, g: 17, usd: 5, note: 'Big ground clearance, heavy.' },
];

// ---- armor / frame materials. rho [g/cm3], tough: energy per area per thickness (relative), usd per 100 cm2 per mm
export const MATERIALS = [
  { id: 'pla', name: 'PLA (3D PRINTED)', rho: 1.24, tough: 0.55, usd: 0.15, color: 0xe8e2d0, rough: 0.7, metal: 0, note: 'Cheap and easy, shatters.' },
  { id: 'tpu', name: 'TPU (3D PRINTED, FLEXIBLE)', rho: 1.21, tough: 1.1, usd: 0.3, color: 0x2a2b2e, rough: 0.85, metal: 0, note: 'Bends and soaks up hits.' },
  { id: 'pc', name: 'POLYCARBONATE', rho: 1.2, tough: 1.0, usd: 0.4, color: 0xcfd6dc, rough: 0.3, metal: 0, note: 'Tough plastic.' },
  { id: 'uhmw', name: 'UHMW', rho: 0.94, tough: 0.9, usd: 0.35, color: 0xf2f2ee, rough: 0.8, metal: 0, note: 'Light and slippery.' },
  { id: 'al', name: 'ALUMINIUM 6061', rho: 2.7, tough: 1.6, usd: 0.6, color: 0xc4c9cf, rough: 0.38, metal: 0.9, note: '' },
  { id: 'ti', name: 'TITANIUM GRADE 5', rho: 4.43, tough: 3.1, usd: 3.5, color: 0x8d939b, rough: 0.4, metal: 0.9, note: 'Strong and light for its strength. Pricey.' },
  { id: 'hardox', name: 'HARDOX / AR STEEL', rho: 7.85, tough: 3.6, usd: 1.0, color: 0x4a4e54, rough: 0.5, metal: 0.95, note: 'Hardest. Heaviest.' },
];
export const THICK = [1, 1.5, 2, 3, 4, 5, 6, 8];

// ---- weapon materials (blades, drums)
export const WEAPON_MATS = [
  { id: 'steel', name: 'TOOL STEEL', rho: 7.85, usd: 1.0 },
  { id: 'hardox', name: 'HARDOX', rho: 7.85, usd: 1.2 },
  { id: 'ti', name: 'TITANIUM', rho: 4.43, usd: 4 },
  { id: 'al', name: 'ALUMINIUM', rho: 2.7, usd: 0.6 },
];

export const RECEIVER = { name: 'MICRO RECEIVER + WIRING + SWITCH', g: 14, usd: 10 };
export const byId = (list, id) => list.find((x) => x.id === id) || list[0];
