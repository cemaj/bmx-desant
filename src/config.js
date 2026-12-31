// Общие координаты сцены. Ось Z — вдоль бетонного канала (старт на -Z, финиш на +Z).
// +X — правый откос и забор, -X — парковка.

export const PATH = {
  zStart: -40,
  zRampStart: -13.6, // здесь начинается деревянный настил-вылет
  zRampUp: -11.4, // начало подъёма
  zEnd: -7.2, // край отрыва
  xStart: 7.35,
  curve: 0.25,
  width: 2.3,
  // Трамплина больше нет: разгон идёт по ровному бетонному плато (BANK.topY + 0.015 = 2.865),
  // pathY(z) = baseY + 0.03 = 2.865 при rampRise = 0
  baseY: 2.835,
  rampRise: 0,
  launchVy: 1.35,
};

export function pathS(z) {
  return Math.min(1.06, Math.max(0, (z - PATH.zStart) / (PATH.zEnd - PATH.zStart)));
}

export function pathCenterX(z) {
  const s = Math.min(1.04, Math.max(0, (z - PATH.zStart) / (PATH.zEnd - PATH.zStart)));
  return PATH.xStart - PATH.curve * s * s;
}

export function pathSlopeX(z) {
  const s = Math.min(1.04, Math.max(0, (z - PATH.zStart) / (PATH.zEnd - PATH.zStart)));
  return (-2 * PATH.curve * s) / (PATH.zEnd - PATH.zStart);
}

export function rampAmount(z) {
  // гладкий старт подъёма и крутой подрезанный край (как у настоящего вылета)
  const t = Math.min(1, Math.max(0, (z - PATH.zRampUp) / (PATH.zEnd - PATH.zRampUp)));
  return t * t;
}

export function pathY(z) {
  return PATH.baseY + rampAmount(z) * PATH.rampRise + 0.03;
}

/* Кочки на гравийной кромке (те же координаты использует world.js) */
export const BUMP_Z = [-35.2, -31.2, -27.2, -23.4, -19.8];

export function bumpLift(z) {
  let y = 0;
  for (const bz of BUMP_Z) {
    const d = Math.abs(z - bz);
    if (d < 0.34) y += 0.085 * Math.pow(Math.cos((d / 0.34) * Math.PI * 0.5), 2);
  }
  return y;
}

export const TARGET = {
  x: 2.96,
  z: 1.87,
  headY: 0.52,
  radius: 1.45,
};

export const BANK = {
  xBottom: 2.3,
  xTop: 5.8,
  topY: 2.85,
  xPlateauEnd: 9.7,
  zMin: -52,
  zMax: 20,
};

export function bankHeight(x) {
  if (x <= BANK.xBottom) return 0;
  if (x >= BANK.xTop) return BANK.topY;
  const t = (x - BANK.xBottom) / (BANK.xTop - BANK.xBottom);
  return BANK.topY * Math.pow(t, 1.55);
}

export const FLOOR = {
  xLeft: -5.0,
  xRight: 2.3,
  zMin: -52,
  zMax: 20,
};

export const LOT = {
  xLeft: -36,
  xRight: -5.2,
  zMin: -56,
  zMax: 24,
  y: 0.22,
};

export const START = {
  x: pathCenterX(-38),
  y: pathY(-38),
  z: -38,
  heading: 0, // вдоль +Z
};

// Свободный заезд: старт на дне канала неподалёку от лежащего
export const FREE_START = { x: -1.2, z: 7.5, yaw: Math.PI, };

export const CAMERA_SLOTS = {
  menu: { pos: [-3.4, 2.35, 10.6], look: [1.5, 0.85, 0.3], fov: 46 },
  finale: { pos: [-1.6, 1.7, 8.4], look: [1.8, 0.7, 1.6], fov: 50 },
};
