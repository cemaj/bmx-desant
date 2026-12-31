// Катсцена после попадания: таймлайн синхронизирован с cutscene.mp3
// (оригинальное аудио ролика, 11.25–42.25 с исходника → t = 0..31 с).

export const CUTSCENE_DURATION = 31.0;

export const CUTSCENE_SUBS = [
  { from: 0.85, to: 5.55, who: 'guy', en: 'Oh, god damn it! Fuck, man! Fuck!', ru: 'Ох, твою мать! Блин, мужик! Блин!' },
  { from: 5.65, to: 6.7, who: 'sean', en: 'You alright?', ru: 'Ты цел?' },
  { from: 6.75, to: 8.65, who: 'sean', en: "Fuck, bro! I'm sorry.", ru: 'Блин, бро! Прости меня.' },
  { from: 8.7, to: 9.65, who: 'guy', en: 'Fuck!', ru: 'Блин!' },
  { from: 9.7, to: 11.65, who: 'sean', en: 'You alright?', ru: 'Ты вообще в порядке?' },
  { from: 11.7, to: 14.7, who: 'sean', en: 'Hey, man. Sorry about that.', ru: 'Эй, мужик. Извини за это.' },
  { from: 16.45, to: 17.85, who: 'sean', en: "Here's ten bucks.", ru: 'Вот тебе десять баксов.' },
  { from: 18.7, to: 20.0, who: 'sean', en: "I didn't mean to do that.", ru: 'Я не хотел этого делать.' },
  { from: 20.02, to: 20.75, who: 'guy', en: 'Shit!', ru: 'Чёрт!' },
  { from: 20.78, to: 24.3, who: 'guy', en: "Fuck, you're gonna fucking bust my fucking skull, man!", ru: 'Блин, ты мне, блин, башку чуть не проломил, мужик!' },
  { from: 25.65, to: 26.7, who: 'sean', en: 'Sorry, dude.', ru: 'Извини, чувак.' },
  { from: 26.85, to: 27.55, who: 'guy', en: 'Shit!', ru: 'Чёрт!' },
  { from: 28.95, to: 29.75, who: 'guy', en: 'Fuck!', ru: 'Блин!' },
];

export const SPEAKERS = { sean: 'Шон', guy: 'Чувак' };

/* ---------- Интерполяция траекторий (эрмитов сплайн по времени) ---------- */
function hermiteKeys(keys, t) {
  const n = keys.length;
  if (t <= keys[0].t) return { x: keys[0].x, z: keys[0].z, vx: 0, vz: 0 };
  if (t >= keys[n - 1].t) return { x: keys[n - 1].x, z: keys[n - 1].z, vx: 0, vz: 0 };
  let i = 0;
  while (i < n - 2 && t > keys[i + 1].t) i++;
  const p0 = keys[Math.max(0, i - 1)];
  const p1 = keys[i];
  const p2 = keys[i + 1];
  const p3 = keys[Math.min(n - 1, i + 2)];
  const h = p2.t - p1.t;
  const s = (t - p1.t) / h;
  const m1x = i > 0 ? (p2.x - p0.x) / (p2.t - p0.t) : (p2.x - p1.x) / h;
  const m2x = i + 2 < n ? (p3.x - p1.x) / (p3.t - p1.t) : (p2.x - p1.x) / h;
  const m1z = i > 0 ? (p2.z - p0.z) / (p2.t - p0.t) : (p2.z - p1.z) / h;
  const m2z = i + 2 < n ? (p3.z - p1.z) / (p3.t - p1.t) : (p2.z - p1.z) / h;
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  const dh00 = 6 * s2 - 6 * s;
  const dh10 = 3 * s2 - 4 * s + 1;
  const dh01 = -6 * s2 + 6 * s;
  const dh11 = 3 * s2 - 2 * s;
  return {
    x: h00 * p1.x + h10 * h * m1x + h01 * p2.x + h11 * h * m2x,
    z: h00 * p1.z + h10 * h * m1z + h01 * p2.z + h11 * h * m2z,
    vx: (dh00 * p1.x + dh10 * h * m1x + dh01 * p2.x + dh11 * h * m2x) / h,
    vz: (dh00 * p1.z + dh10 * h * m1z + dh01 * p2.z + dh11 * h * m2z) / h,
  };
}

const lerpKeys = (keys, t) => {
  if (t <= keys[0].t) return keys[0];
  if (t >= keys[keys.length - 1].t) return keys[keys.length - 1];
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const s = (t - a.t) / (b.t - a.t);
  const e = s * s * (3 - 2 * s);
  const out = { t };
  for (const k of Object.keys(a)) {
    if (k === 't') continue;
    const va = a[k], vb = b[k];
    if (Array.isArray(va)) out[k] = va.map((v, j) => v + (vb[j] - v) * e);
    else if (typeof va === 'number') out[k] = va + (vb - va) * e;
    else out[k] = va;
  }
  return out;
};

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ---------- Траектории Шона ---------- */

// Приезд: уезжает вперёд (за камеру), разворачивается и возвращается к чуваку
// Шон падает слева, уезжает вперёд мимо камеры, разворачивается по дну канала
// и возвращается слева от камеры (а не перед объективом).
const SEAN_RIDE_IN = [
  { t: 0.0, x: 2.62, z: 3.3 },
  { t: 0.5, x: 2.45, z: 4.5 },
  { t: 1.1, x: 2.1, z: 5.9 },
  { t: 1.8, x: 1.5, z: 7.5 },
  { t: 2.5, x: 0.65, z: 9.1 },
  { t: 3.1, x: -0.45, z: 10.3 },
  { t: 3.75, x: -1.6, z: 10.85 },
  { t: 4.35, x: -2.6, z: 10.45 },
  { t: 4.85, x: -3.05, z: 9.5 },
  { t: 5.35, x: -3.0, z: 8.3 },
  { t: 5.95, x: -2.65, z: 6.8 },
  { t: 6.65, x: -2.3, z: 5.3 },
  { t: 7.45, x: -1.95, z: 3.9 },
  { t: 8.25, x: -1.35, z: 2.8 },
  { t: 9.0, x: -0.5, z: 1.98 },
  { t: 9.55, x: 0.45, z: 1.6 },
  { t: 9.8, x: 0.6, z: 1.56 },
  { t: 11.0, x: 0.62, z: 1.55 },
];

// Уход: садится на байк и уезжает вглубь канала
const SEAN_RIDE_OUT = [
  { t: 25.9, x: 0.62, z: 1.55 },
  { t: 26.3, x: 0.52, z: 1.35 },
  { t: 26.9, x: 0.25, z: 0.6 },
  { t: 27.6, x: 0.05, z: -0.6 },
  { t: 28.5, x: -0.1, z: -2.4 },
  { t: 29.6, x: -0.3, z: -4.8 },
  { t: 30.5, x: -0.5, z: -7.2 },
  { t: 31.2, x: -0.65, z: -9.6 },
];

// Пешком от байка к чуваку
const SEAN_WALK_IN = [
  { t: 9.55, x: 0.62, z: 1.55 },
  { t: 9.8, x: 0.72, z: 1.7 },
  { t: 10.15, x: 0.95, z: 1.95 },
  { t: 10.5, x: 1.15, z: 2.14 },
  { t: 24.3, x: 1.15, z: 2.14 },
];

// Пешком обратно к байку
const SEAN_WALK_OUT = [
  { t: 24.3, x: 1.15, z: 2.14 },
  { t: 24.75, x: 0.98, z: 1.95 },
  { t: 25.15, x: 0.8, z: 1.76 },
  { t: 25.6, x: 0.65, z: 1.58 },
  { t: 25.95, x: 0.62, z: 1.55 },
];

const SEAN_FACE_GUY = Math.atan2(2.62 - 1.15, 2.02 - 2.14); // ~1.65 rad

/* ---------- Камера (GoPro у земли, сбоку от чувака: он справа, Шон слева) ---------- */
const CAM_KEYS = [
  { t: 0.0, pos: [0.75, 0.58, 6.3], look: [2.35, 0.66, 2.05], fov: 84, roll: 0.05 },
  { t: 1.0, pos: [0.2, 0.72, 5.9], look: [2.2, 0.62, 2.1], fov: 86, roll: -0.03 },
  { t: 2.6, pos: [-0.35, 0.86, 5.25], look: [1.85, 0.6, 2.2], fov: 88, roll: 0.02 },
  { t: 4.6, pos: [-0.55, 0.92, 5.0], look: [1.7, 0.62, 2.25], fov: 88, roll: -0.02 },
  { t: 7.4, pos: [-0.62, 0.95, 4.85], look: [1.6, 0.7, 2.3], fov: 88, roll: 0.03 },
  { t: 10.6, pos: [-0.55, 0.98, 4.75], look: [1.55, 0.74, 2.32], fov: 87, roll: -0.02 },
  { t: 13.4, pos: [-0.45, 0.97, 4.7], look: [1.55, 0.76, 2.32], fov: 86, roll: 0.015 },
  { t: 17.8, pos: [-0.35, 0.94, 4.65], look: [1.5, 0.74, 2.3], fov: 86, roll: -0.02 },
  { t: 23.6, pos: [-0.3, 0.96, 4.65], look: [1.5, 0.76, 2.3], fov: 86, roll: 0.02 },
  { t: 26.2, pos: [-0.45, 1.05, 4.6], look: [1.0, 0.85, 1.9], fov: 88, roll: -0.03 },
  { t: 27.8, pos: [-0.55, 1.12, 4.6], look: [0.6, 0.8, 1.2], fov: 88, roll: 0.02 },
  { t: 29.4, pos: [-0.45, 1.05, 4.65], look: [1.3, 0.6, 2.0], fov: 86, roll: -0.01 },
  { t: 30.6, pos: [-0.1, 0.86, 5.0], look: [2.2, 0.5, 2.05], fov: 84, roll: 0.02 },
  { t: 31.2, pos: [0.1, 0.76, 5.15], look: [2.4, 0.46, 2.05], fov: 83, roll: 0.0 },
];

export class Cutscene {
  constructor(seanRig, guyRig) {
    this.sean = seanRig;
    this.guy = guyRig;
    this.t = 0;
    this.active = false;
    this.lastSeanYaw = Math.PI;
    this.seanMode = '';
    this.finished = false;
    this.camera = { pos: [0.75, 0.55, 6.35], look: [2.5, 0.5, 2.0], fov: 82, roll: 0 };
    this.boombox = null;
    this.onEvent = null;
  }

  start(onEvent) {
    this.onEvent = onEvent || null;
    this.t = 0;
    this.active = true;
    this.finished = false;
    this.seanMode = '';
    this.lastSeanYaw = Math.atan2(2.45 - 2.62, 4.5 - 3.3);

    // Шон: только что «приземлился» и уезжает
    this.sean.setRidePose();
    this.sean.root.position.set(2.62, 0, 3.3);
    this.sean.root.rotation.set(0, this.lastSeanYaw, 0);

    // Чувак: лежит, только что получил колесом по голове
    this.guy.setPose('recoil', true);
    this.guy.root.rotation.set(0, this.guy.current.yaw, 0);
    this.applyCamera(0);
  }

  stop() {
    this.active = false;
  }

  getSubtitle(t = this.t) {
    for (const s of CUTSCENE_SUBS) {
      if (t >= s.from && t <= s.to) return s;
    }
    return null;
  }

  /* Переключение позы Шона */
  setSeanMode(mode) {
    if (this.seanMode === mode) return;
    this.seanMode = mode;
    if (mode === 'rideIn' || mode === 'rideOut') this.sean.setRidePose();
    else if (mode === 'walkIn' || mode === 'walkOut') this.sean.setWalkPose();
    else if (mode === 'stand') this.sean.setStandPose();
    else if (mode === 'money') this.sean.setHandMoneyPose();
  }

  update(dt, time) {
    if (!this.active) return;
    this.t += dt;
    const t = this.t;
    if (t >= CUTSCENE_DURATION + 0.25) {
      this.finished = true;
    }
    const sean = this.sean;
    const guy = this.guy;

    /* ================= ШОН ================= */
    if (t < 9.8) {
      // приезд на байке
      this.setSeanMode('rideIn');
      const p = hermiteKeys(SEAN_RIDE_IN, t);
      const sp = Math.hypot(p.vx, p.vz);
      if (sp > 0.12) this.lastSeanYaw = Math.atan2(p.vx, p.vz);
      const targetYaw = this.lastSeanYaw;
      sean.root.position.set(p.x, 0, p.z);
      sean.root.rotation.set(0, targetYaw, 0);
      sean.update(dt, sp, time);
      // у остановки слегка наклоняет байк
      if (t > 9.2) sean.root.rotation.z = -0.06 * smoothstep(9.2, 9.8, t);
    } else if (t < 25.9) {
      // спешился, идёт к чуваку, стоит, протягивает деньги, идёт обратно
      if (t < 10.5) {
        this.setSeanMode('walkIn');
        const p = hermiteKeys(SEAN_WALK_IN, t);
        const sp = Math.hypot(p.vx, p.vz);
        const yaw = sp > 0.2 ? Math.atan2(p.vx, p.vz + 0.15) : SEAN_FACE_GUY;
        sean.root.position.set(p.x, 0, p.z);
        sean.root.rotation.set(0, yaw, 0);
        sean.update(dt, sp, time);
      } else if (t < 24.3) {
        const yawTarget = SEAN_FACE_GUY;
        const curYaw = sean.root.rotation.y;
        const newYaw = curYaw + (yawTarget - curYaw) * (1 - Math.exp(-dt * 6));
        const pos = hermiteKeys(SEAN_WALK_IN, t);
        sean.root.position.set(pos.x, 0, pos.z);
        sean.root.rotation.set(0, newYaw, 0);
        if (t >= 15.7 && t < 18.5) {
          this.setSeanMode('money');
          // лёгкое покачивание протянутой руки
          sean.armR.rotation.x = -1.3 + Math.sin(time * 2.6) * 0.04 - 0.1 * smoothstep(15.7, 16.5, t);
          sean.armR.userData.elbow.rotation.x = 0.12 + Math.sin(time * 2.1) * 0.04;
        } else if (t >= 18.7 && t < 20.2) {
          this.setSeanMode('stand');
          // жест «я не хотел»: приподнятые ладони
          const g = Math.sin(smoothstep(18.7, 19.1, t) * Math.PI) * 0.5 + 0.35;
          sean.armL.rotation.set(-0.75 * g - 0.05, 0, -0.32);
          sean.armL.userData.elbow.rotation.x = 1.05 * g + 0.1;
          sean.armR.rotation.set(-0.85 * g - 0.05, 0, 0.34);
          sean.armR.userData.elbow.rotation.x = 1.15 * g + 0.1;
          sean.torso.rotation.x = 0.05 + Math.sin(time * 5) * 0.02;
        } else if (t >= 20.2 && t < 24.3) {
          this.setSeanMode('stand');
          // слушает, слегка опустив голову, переминается
          sean.headGroup.rotation.x = 0.1 + Math.sin(time * 1.4) * 0.03;
          sean.headGroup.rotation.y = 0.1 + Math.sin(time * 0.9) * 0.05;
          sean.torso.rotation.x = 0.06 + Math.sin(time * 1.7) * 0.015;
        } else {
          this.setSeanMode('stand');
          sean.update(dt, 0, time);
        }
      } else {
        // возвращается к байку
        this.setSeanMode('walkOut');
        const p = hermiteKeys(SEAN_WALK_OUT, t);
        const sp = Math.hypot(p.vx, p.vz);
        const yaw = sp > 0.2 ? Math.atan2(p.vx, p.vz) : Math.PI;
        sean.root.position.set(p.x, 0, p.z);
        sean.root.rotation.set(0, yaw, 0);
        sean.update(dt, sp, time);
      }
    } else {
      // садится и уезжает
      this.setSeanMode('rideOut');
      const p = hermiteKeys(SEAN_RIDE_OUT, t);
      const sp = Math.hypot(p.vx, p.vz);
      let yaw = this.lastSeanYaw;
      if (sp > 0.15) {
        yaw = Math.atan2(p.vx, p.vz);
        // сглаживание рывка при развороте от чувака
        const diff = Math.atan2(Math.sin(yaw - this.lastSeanYaw), Math.cos(yaw - this.lastSeanYaw));
        yaw = this.lastSeanYaw + diff * Math.min(1, dt * 10);
        this.lastSeanYaw = yaw;
      }
      sean.root.position.set(p.x, 0, p.z);
      sean.root.rotation.set(0, yaw, 0);
      sean.update(dt, sp, time);
    }

    /* ================= ЧУВАК ================= */
    let headYaw = 0;
    let headPitch = 0;
    let armWave = 0;
    if (t < 2.0) {
      guy.setPose('recoil');
    } else if (t < 6.2) {
      // катается по бетону от боли
      const cyc = (t - 2.0) / 0.62;
      guy.setPose(Math.sin(cyc * Math.PI * 2) > 0 ? 'curl' : 'recoil');
    } else if (t < 8.9) {
      guy.setPose('sit');
    } else if (t < 11.4) {
      guy.setPose('sitHead');
    } else if (t < 15.2) {
      guy.setPose('sit');
    } else if (t < 17.4) {
      guy.setPose('sitLeanBack');
    } else if (t < 18.15) {
      guy.setPose('sit');
      // тянется за десяткой
      armWave = 1;
    } else if (t < 20.4) {
      guy.setPose('sitLeanBack');
    } else if (t < 24.4) {
      // ругается
      guy.setPose('sit');
      headYaw = Math.sin((t - 20.4) * 9.0) * 0.2 * (1 - smoothstep(23.2, 24.4, t));
      headPitch = -0.06 + Math.sin((t - 20.4) * 13.0) * 0.05;
      armWave = 2;
    } else if (t < 29.2) {
      guy.setPose('sit');
    } else {
      guy.setPose('lie');
    }
    guy.update(dt);
    // Всегда переприменяем текущую позу из rig.current, чтобы процедурные добавки
    // ниже не накапливались от кадра к кадру (иначе голова и ноги «закручиваются»).
    guy.applyCurrent();
    const gc = guy.current;
    const gx = gc.x;
    const gy = gc.y;
    const gz = gc.z;
    const gyaw = gc.yaw;
    const tortoise = -Math.PI / 2 + gc.lean;

    let roll = 0;
    let shakeHeadX = 0;
    let shakeHeadY = 0;
    let torsoExtra = 0;
    if (t < 6.4) {
      // тряска и перекаты
      const amp = t < 5.6 ? 1 : 1 - smoothstep(5.6, 6.4, t);
      guy.root.position.x += Math.sin(t * 19.0) * 0.014 * amp;
      guy.root.position.z += Math.sin(t * 15.3 + 1.2) * 0.02 * amp;
      roll = Math.sin(t * 7.4) * 0.12 * amp;
      shakeHeadX = Math.sin(t * 24.0) * 0.1 * amp;
    }
    if (t >= 6.4 && t < 15.2) {
      // держится за голову / оглядывается
      const k = 1 - smoothstep(12.0, 15.2, t);
      roll = Math.sin(t * 4.2) * 0.035 * k;
      shakeHeadY = Math.sin(t * 2.1) * 0.12 * k;
    }
    if (t >= 15.2) {
      // провожает Шона взглядом
      const target = hermiteKeys(t < 25.9 ? SEAN_WALK_OUT : SEAN_RIDE_OUT, t);
      const dx = target.x - gx;
      const dz = target.z - gz;
      // его лицо смотрит вдоль локального +Z; ограничим поворот головы
      const headWorldYaw = Math.atan2(dx, dz) - gyaw;
      const look = Math.atan2(Math.sin(headWorldYaw), Math.cos(headWorldYaw));
      headYaw = Math.max(-0.85, Math.min(0.85, look * 0.7)) * smoothstep(25.0, 26.2, t) * (1 - smoothstep(28.9, 29.3, t));
    }
    if (t >= 29.2) {
      // улёгся, довольно тянется к бумбоксу
      const settle = 1 - smoothstep(29.2, 30.4, t);
      roll += Math.sin(t * 6.5) * 0.06 * settle;
      guy.root.position.y += Math.max(0, Math.sin((t - 29.2) * 5.5)) * 0.03 * settle;
    }
    guy.headGroup.rotation.set(gc.headX + headPitch + shakeHeadX, gc.headY + headYaw + shakeHeadY, 0);
    if (armWave === 1) {
      guy.armR.rotation.x = -1.25 + Math.sin(time * 5.5) * 0.12;
      guy.armR.userData.elbow.rotation.x = 0.55;
      torsoExtra = 0.14;
    } else if (armWave === 2) {
      const w = Math.sin((t - 20.4) * 8.5) * 0.28;
      guy.armL.rotation.x = -0.95 + w;
      guy.armL.userData.elbow.rotation.x = 0.85 + w;
      guy.armR.rotation.x = -0.8 - w;
      guy.armR.userData.elbow.rotation.x = 0.9 - w;
    }
    guy.torso.rotation.x = tortoise + torsoExtra;
    // применить root с учётом roll
    guy.root.rotation.set(0, gyaw, roll, 'YXZ');

    this.applyCamera(t, time);
  }

  applyCamera(t, time = 0) {
    const k = lerpKeys(CAM_KEYS, Math.min(t, 31.2));
    // легкое «дыхание» камеры и тряска в момент удара
    const shake = t < 0.9 ? (1 - t / 0.9) : 0;
    const bx = Math.sin(time * 1.7) * 0.018 + Math.sin(time * 3.1 + 1.3) * 0.008 + Math.sin(t * 47) * 0.035 * shake;
    const by = Math.sin(time * 2.3 + 0.7) * 0.014 + Math.sin(time * 4.4) * 0.006 + Math.sin(t * 61) * 0.03 * shake;
    const bz = Math.sin(time * 1.1 + 0.4) * 0.016;
    const pos = [k.pos[0] + bx, k.pos[1] + by, k.pos[2] + bz];
    const look = [k.look[0] + bx * 0.5, k.look[1] + by * 0.4, k.look[2]];
    this.camera.pos = pos;
    this.camera.look = look;
    this.camera.fov = k.fov;
    this.camera.roll = (k.roll || 0) + Math.sin(time * 0.8) * 0.02;
  }
}
