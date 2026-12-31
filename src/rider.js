import { PATH, TARGET, START, FREE_START, BANK, LOT, bankHeight, pathCenterX, pathY } from './config.js';

/* =====================================================================
   Физика и состояние райдера.
   Story-режим: рельса по кромке → полёт с самонаведением на чувака →
   «десант» по ПРОБЕЛУ → удар/промах → выкат.
   Free-режим: аркадный BMX по дну канала, откосу и парковке.
   ===================================================================== */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));

const G = 9.8;

export const STORY = {
  accel: 6.4,
  brake: 9.0,
  coast: 1.3,
  maxSpeed: 15.2,
  minLaunch: 11.8,
  maxLaunch: 14.8,
  lateralMax: 0.55,
  lateralRate: 2.6,
  autoDelay: 4.2,
  // Десант: нажатие ПРОБЕЛА в полёте запоминается буфером (в т.ч. чуть раньше
  // отрыва) и срабатывает, как только райдер минует край плато (slamStartZ).
  slamStartZ: -4.2,
  slamDeadline: 0.07,
  jumpBufferTime: 1.0,
  // Окно для начисления бонуса за поздний десант
  slamMinZ: -4.2,
  idleLabel: 4.2,
};

export const FREE = {
  gravity: 14.5,
  maxSpeed: 11.5,
  maxReverse: 3.6,
  accel: 8.6,
  brake: 13.5,
  drag: 0.65,
  steerRate: 2.15,
  jumpVy: 5.35,
  spinRate: 3.6,
  xMin: -18.05,
  xMax: 8.6,
  zMin: -48.5,
  zMax: 18.6,
};

/* Высота твёрдой поверхности под точкой (x, z) */
export function surfaceHeight(x, z) {
  // Плато над откосом ровное: ни кикера, ни кочек
  if (x >= BANK.xTop) return BANK.topY + 0.015;
  if (x > BANK.xBottom) return bankHeight(x);
  if (x > -4.96) return 0;
  if (x > -5.34) return 0.24;
  return LOT.y;
}

/* Разрешение столкновений со стоящими машинами, урнами и границами зоны */
function resolveXZ(x, z, y, obstacles) {
  let hit = false;
  if (y < 2.05 && obstacles) {
    for (const o of obstacles) {
      if (o.r !== undefined) {
        const dx = x - o.x;
        const dz = z - o.z;
        const rr = o.r + 0.34;
        const d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2) || 0.001;
          x = o.x + (dx / d) * rr;
          z = o.z + (dz / d) * rr;
          hit = true;
        }
      } else {
        const dx = x - o.x;
        const dz = z - o.z;
        const pad = 0.36;
        const px = o.hx + pad - Math.abs(dx);
        const pz = o.hz + pad - Math.abs(dz);
        if (px > 0 && pz > 0) {
          if (px < pz) x = o.x + Math.sign(dx || 1) * (o.hx + pad);
          else z = o.z + Math.sign(dz || 1) * (o.hz + pad);
          hit = true;
        }
      }
    }
  }
  if (x < FREE.xMin) { x = FREE.xMin; hit = true; }
  if (x > FREE.xMax) { x = FREE.xMax; hit = true; }
  if (z < FREE.zMin) { z = FREE.zMin; hit = true; }
  if (z > FREE.zMax) { z = FREE.zMax; hit = true; }
  return { x, z, hit };
}

export class Rider {
  constructor(rig, onEvent) {
    this.rig = rig;
    this.onEvent = onEvent || (() => {});
    rig.root.rotation.order = 'YXZ';

    // Общее состояние
    this.mode = 'story';
    this.x = 0; this.y = 0; this.z = 0;
    this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.speed = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.visPitch = 0; this.visRoll = 0;

    // Story
    this.storyState = 'rail';
    this.lat = 0;
    this.hop = 0; this.hopVy = 0;
    this.bumpIdx = 0;
    this.idleTime = 0;
    this.auto = false;
    this.windowed = false; this.urgent = false; this.slam = false;
    this.missAnnounced = false; this.slamCount = 0;
    this.launchSpeed = 0; this.flightT = 0; this.flightTTotal = 0;
    this.slamStartT = 0;
    this.jumpBuffer = 0;
    this.stateTime = 0;

    // Free
    this.grounded = true;
    this.airTime = 0; this.spin = 0; this.bonkCooldown = 0;
    this.rampVy = 0; this.steerVis = 0; this.wallCooldown = 0;
    this.landedTrick = null;

    this._tmpWheel = { x: 0, y: 0, z: 0 };
    this.resetStory();
  }

  emit(name, data) {
    this.onEvent(name, data || {});
  }

  /* ===================== STORY ===================== */
  resetStory() {
    this.mode = 'story';
    this.storyState = 'rail';
    this.z = START.z;
    this.lat = 0;
    this.x = pathCenterX(this.z);
    this.y = surfaceHeight(this.x, this.z);
    this.speed = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = 0;
    this.pitch = 0; this.roll = 0;
    this.visPitch = 0; this.visRoll = 0;
    this.hop = 0; this.hopVy = 0;
    this.bumpIdx = 0;
    this.idleTime = 0;
    this.auto = false;
    this.windowed = false; this.urgent = false; this.slam = false;
    this.missAnnounced = false;
    this.launchSpeed = 0; this.flightT = 0; this.flightTTotal = 0;
    this.slamStartT = 0;
    this.jumpBuffer = 0;
    this.stateTime = 0;
    this.lat = 0;
    this.syncRigImmediate();
  }

  syncRigImmediate() {
    const root = this.rig.root;
    root.position.set(this.x, this.y, this.z);
    root.rotation.set(this.pitch, this.yaw, this.roll, 'YXZ');
  }

  updateStoryRail(dt, input) {
    const th = input.throttle;
    if (th > 0) { this.idleTime = 0; this.auto = false; }
    else {
      this.idleTime += dt;
      if (th < 0) this.auto = false;
      else if (this.idleTime > STORY.autoDelay) this.auto = true;
    }
    const useW = th > 0 || this.auto;

    if (useW) {
      const bonus = this.speed < 5 ? 1.22 : 1;
      this.speed += STORY.accel * bonus * dt;
    } else if (th < 0) {
      this.speed -= STORY.brake * dt;
    } else {
      this.speed -= STORY.coast * dt;
    }
    this.speed = clamp(this.speed, 0, STORY.maxSpeed);

    // поперечное подруливание (A = влево = к забору, +X)
    const steerRate = STORY.lateralRate * clamp(0.35 + this.speed / 9, 0, 1.15);
    this.lat += -input.steer * steerRate * dt;
    if (input.steer === 0) this.lat *= Math.exp(-dt * 2.4);
    this.lat = clamp(this.lat, -STORY.lateralMax, STORY.lateralMax);

    this.z += this.speed * dt;

    // отрыв с края плато (олли)
    if (this.z >= PATH.zEnd) {
      this.launch();
      return;
    }

    this.x = pathCenterX(this.z) + this.lat;
    const surf = surfaceHeight(this.x, this.z);
    this.y = surf + this.hop;

    // ориентация по кромке
    const sPrev = surfaceHeight(this.x, Math.max(PATH.zStart - 1.6, this.z - 0.5));
    const sNext = surfaceHeight(this.x, this.z + 0.5);
    const slope = clamp((sNext - sPrev) / 1.0, -0.2, 0.4);
    const dxdz = pathCenterX(this.z + 0.6) - pathCenterX(this.z - 0.6);
    const yawTarget = Math.atan2(dxdz, 1.2) + -input.steer * 0.11 * clamp(this.speed / 6, 0, 1);
    this.yaw = damp(this.yaw, yawTarget, 10, dt);
    this.pitch = damp(this.pitch, -Math.atan(slope) + this.hopVy * 0.05, 14, dt);
    this.roll = damp(this.roll, input.steer * 0.3 * clamp(this.speed / 10, 0, 1), 9, dt);
  }

  launch() {
    const v = clamp(this.speed, STORY.minLaunch, STORY.maxLaunch);
    this.launchSpeed = this.speed;
    this.z = PATH.zEnd;
    this.x = pathCenterX(this.z) + this.lat;
    // Олли с ровного плато: чуть приподнимаем райдера над бетоном
    this.y = pathY(PATH.zEnd) + 0.012;
    const T = (TARGET.z - this.z) / v;
    this.flightTTotal = T;
    this.flightT = 0;
    this.vz = v;
    this.vx = (TARGET.x - this.x) / T;
    this.vy = PATH.launchVy;
    this.storyState = 'flight';
    this.windowed = false; this.urgent = false; this.slam = false; this.missAnnounced = false;
    this.slamStartT = 0;
    this.lat = 0;
    this.emit('launch', { speed: v });
  }

  updateStoryFlight(dt, input) {
    const prevX = this.x, prevY = this.y, prevZ = this.z;

    // Десант: нажатие ПРОБЕЛА принимается в любой момент полёта (а нажатие
    // чуть раньше, на кромке или на кикере, ждёт в буфере). Как только райдер
    // минует край плато, пересчитываем вертикальную скорость так, чтобы заднее
    // колесо пришло ровно в голову. До края плато не ныряем — иначе можно
    // врезаться в бетон под собой.
    if (!this.slam && this.jumpBuffer > 0 && this.z > STORY.slamStartZ && this.z < TARGET.z - 0.05) {
      this.jumpBuffer = 0;
      const tRemain = (TARGET.z - this.z) / this.vz;
      if (tRemain <= STORY.slamDeadline) {
        // совсем поздний тап — бьём сразу, без пересчёта траектории
        this.impact();
        return;
      }
      this.slam = true;
      this.slamStartT = this.flightT;
      const yHit = TARGET.headY + 0.30;
      this.vy = (yHit - this.y + 0.5 * G * tRemain * tRemain) / tRemain;
      this.emit('slam', { tRemain, z: this.z });
    }

    this.vy -= G * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    this.flightT += dt;
    this.speed = Math.hypot(this.vx, this.vz);

    // «сейчас!» — когда до головы остаётся меньше пары метров
    if (!this.urgent && !this.slam && this.z > TARGET.z - 2.6) {
      this.urgent = true;
      this.emit('urgent', {});
    }

    // момент пересечения створа цели
    if (prevZ < TARGET.z && this.z >= TARGET.z) {
      if (this.slam) {
        this.impact();
        return;
      }
      this.emit('over', { x: this.x, y: this.y });
    }

    if (!this.missAnnounced && this.z > TARGET.z + 1.1) {
      this.missAnnounced = true;
      this.emit('miss', {});
    }

    const surf = surfaceHeight(this.x, this.z);
    if (this.y <= surf && this.vy < 0 && this.z > PATH.zEnd + 0.5) {
      // приземление мимо
      this.y = surf;
      this.vy = 0;
      this.speed = Math.hypot(this.vx, this.vz) * 0.55;
      this.yaw = Math.atan2(this.vx, this.vz);
      this.storyState = 'rollout';
      this.stateTime = 0;
      this.emit('missLand', { x: this.x, z: this.z });
      return;
    }

    // визуальный наклон по траектории
    const vyForPose = this.slam ? Math.min(this.vy, 0.8) : this.vy;
    this.pitch = damp(this.pitch, -Math.atan2(vyForPose, this.speed) * 0.55 - (this.slam ? 0.18 : 0), 8, dt);
    this.roll = damp(this.roll, 0, 8, dt);
    this.yaw = damp(this.yaw, Math.atan2(this.vx, this.vz), 9, dt);
  }

  impact() {
    const yaw = Math.atan2(this.vx, this.vz);
    // Заднее колесо (локально z = -0.50) должно оказаться ровно над головой
    this.x = TARGET.x + Math.sin(yaw) * 0.5;
    this.z = TARGET.z + Math.cos(yaw) * 0.5;
    this.y = TARGET.headY + 0.26;
    this.yaw = yaw;
    this.pitch = -0.64;
    this.roll = 0.14;
    this.vy = 1.15;
    this.vx *= 0.62;
    this.vz *= 0.66;
    this.speed = Math.hypot(this.vx, this.vz);
    this.storyState = 'impact';
    this.stateTime = 0;
    this.emit('impact', {
      speed: this.launchSpeed,
      slamT: this.slamStartT,
      flightT: this.flightT,
    });
  }

  updateImpact(dt) {
    this.stateTime += dt;
    this.vy -= G * 0.9 * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    this.pitch = damp(this.pitch, -0.25, 2.2, dt);
    this.roll = damp(this.roll, 0, 4, dt);
    const surf = surfaceHeight(this.x, this.z);
    if (this.y <= surf && this.vy < 0) {
      this.y = surf;
      this.vy = 0;
      this.pitch = 0;
      this.storyState = 'rollout';
      this.stateTime = 0;
      this.speed *= 0.86;
      this.emit('rollout', {});
    }
  }

  updateRollout(dt) {
    this.stateTime += dt;
    this.speed = Math.max(0, this.speed - 3.4 * dt);
    this.x += Math.sin(this.yaw) * this.speed * dt;
    this.z += Math.cos(this.yaw) * this.speed * dt;
    const surf = surfaceHeight(this.x, this.z);
    this.y = damp(this.y, surf, 16, dt);
    this.pitch = damp(this.pitch, 0, 8, dt);
    this.roll = damp(this.roll, 0, 6, dt);
  }

  /* ===================== FREE RIDE ===================== */
  resetFree() {
    this.mode = 'free';
    this.x = FREE_START.x;
    this.z = FREE_START.z;
    this.yaw = FREE_START.yaw;
    this.y = surfaceHeight(this.x, this.z);
    this.speed = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.pitch = 0; this.roll = 0;
    this.visPitch = 0; this.visRoll = 0;
    this.grounded = true;
    this.airTime = 0;
    this.spin = 0;
    this.bonkCooldown = 0;
    this.rampVy = 0;
    this.wallCooldown = 0;
    this.landedTrick = null;
    this.steerVis = 0;
    // Всегда в седле: после катсцены поза могла остаться «пешей»
    this.rig.setBikeVisible(true);
    this.rig.setRidePose();
    this.syncRigImmediate();
  }

  updateFree(dt, input, obstacles) {
    const steer = input.steer;
    this.bonkCooldown = Math.max(0, this.bonkCooldown - dt);
    this.wallCooldown = Math.max(0, this.wallCooldown - dt);
    this.steerVis = damp(this.steerVis, steer, 8, dt);

    if (this.grounded) {
      // газ / тормоз / накат
      if (input.throttle > 0) {
        const bonus = this.speed < FREE.maxSpeed * 0.55 ? 1.2 : 0.82;
        this.speed += FREE.accel * bonus * dt;
      } else if (input.throttle < 0) {
        if (this.speed > 0.4) this.speed -= FREE.brake * dt;
        else this.speed = Math.max(-FREE.maxReverse, this.speed - 4.6 * dt);
      } else {
        const dec = (FREE.drag + Math.abs(this.speed) * 0.16) * dt;
        this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), dec);
      }
      if (this.speed > FREE.maxSpeed) this.speed = Math.max(FREE.maxSpeed, this.speed - 7 * dt);

      const sp = Math.abs(this.speed);
      if (sp > 0.12) {
        const turn = FREE.steerRate * clamp(0.4 + 0.6 * (sp / 8), 0, 1) * Math.sign(this.speed);
        this.yaw -= steer * turn * dt;
      }
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      let nx = this.x + fx * this.speed * dt;
      let nz = this.z + fz * this.speed * dt;
      const res = resolveXZ(nx, nz, this.y, obstacles);
      if (res.hit) {
        // удар о препятствие
        const nxPrev = this.x, nzPrev = this.z;
        nx = res.x; nz = res.z;
        // если продвижение заблокировано — гасим скорость
        const moved = Math.hypot(nx - nxPrev, nz - nzPrev);
        const wanted = Math.abs(this.speed * dt);
        if (moved < wanted * 0.45) {
          if (Math.abs(this.speed) > 3.5 && this.wallCooldown <= 0) {
            this.wallCooldown = 0.35;
            this.emit('wallHit', { speed: Math.abs(this.speed) });
          }
          this.speed *= moved < 0.004 ? -0.18 : 0.5;
        }
      }
      const surf = surfaceHeight(nx, nz);
      const prevSurf = surfaceHeight(this.x, this.z);

      // слишком высокий уступ (например, борт грузовика) — не пускаем
      if (surf - Math.max(this.y, prevSurf) > 0.55) {
        if (Math.abs(this.speed) > 3 && this.wallCooldown <= 0) {
          this.wallCooldown = 0.35;
          this.emit('wallHit', { speed: Math.abs(this.speed) });
        }
        this.speed *= -0.2;
      } else if (surf < this.y - 0.3) {
        // отрыв от края (кикер, бортик, плато)
        this.x = nx; this.z = nz;
        this.grounded = false;
        this.vx = fx * this.speed;
        this.vz = fz * this.speed;
        this.vy = clamp(this.rampVy, 0, 2.6);
        this.airTime = 0; this.spin = 0;
        this.emit('takeoff', { auto: true, vy: this.vy });
      } else {
        const slopeVy = (surf - Math.max(this.y, prevSurf)) / Math.max(dt, 1e-4);
        this.x = nx; this.z = nz;
        this.y = surf;
        this.rampVy = slopeVy > 0.15 ? damp(this.rampVy, clamp(slopeVy, 0, 3.2), 12, dt) : Math.max(0, this.rampVy - 12 * dt);
        // прыжок
        if (input.jumpPressed) {
          this.grounded = false;
          this.vy = FREE.jumpVy + clamp(this.rampVy, 0, 2.4) * 0.7;
          this.vx = fx * this.speed;
          this.vz = fz * this.speed;
          this.airTime = 0; this.spin = 0;
          this.emit('jump', { vy: this.vy });
        }
      }
    } else {
      // полёт
      this.airTime += dt;
      this.vy -= FREE.gravity * dt;
      if (steer !== 0) {
        this.yaw -= steer * FREE.spinRate * dt;
        this.spin += Math.abs(steer) * FREE.spinRate * dt;
      }
      let nx = this.x + this.vx * dt;
      let nz = this.z + this.vz * dt;
      const res = resolveXZ(nx, nz, this.y, obstacles);
      if (res.hit) {
        if (Math.hypot(nx - this.x, nz - this.z) > 0.001 && Math.hypot(res.x - nx, res.z - nz) > 0.02) {
          // отскок от препятствия
          if (Math.abs(res.x - nx) > 0.005) this.vx *= -0.3;
          if (Math.abs(res.z - nz) > 0.005) this.vz *= -0.3;
          if (this.y < 1.4 && this.wallCooldown <= 0 && this.airTime > 0.12) {
            this.wallCooldown = 0.4;
            this.emit('wallHit', { speed: Math.hypot(this.vx, this.vz) });
          }
        }
        nx = res.x; nz = res.z;
      }
      const ny = this.y + this.vy * dt;
      this.x = nx; this.z = nz;

      const surf = surfaceHeight(this.x, this.z);
      // бонк по голове лежащего (если перелетать через него наскоком)
      if (this.bonkCooldown <= 0) {
        const dx = this.x - TARGET.x;
        const dz = this.z - TARGET.z;
        if (dx * dx + dz * dz < 0.7 * 0.7 && this.y < TARGET.headY + 0.85 && this.y > TARGET.headY - 0.25 && this.vy < 0.6) {
          this.bonkCooldown = 2.6;
          this.vy = 1.9;
          this.y = TARGET.headY + 0.86;
          this.emit('headBonk', { speed: Math.hypot(this.vx, this.vz) });
        }
      }

      if (ny <= surf && this.vy < 0) {
        // приземление
        this.y = surf;
        const impactVy = -this.vy;
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        this.speed = clamp(this.vx * fx + this.vz * fz, -FREE.maxReverse, FREE.maxSpeed);
        this.grounded = true;
        this.vy = 0;
        this.rampVy = 0;
        const spin = this.spin;
        const air = this.airTime;
        this.emit('land', { impactVy, airTime: air, spin });
        this.spin = 0;
        this.airTime = 0;
      } else {
        this.y = ny;
      }
    }

    // визуальный наклон
    if (this.grounded) {
      const sF = surfaceHeight(this.x + Math.sin(this.yaw) * 0.5, this.z + Math.cos(this.yaw) * 0.5);
      const sB = surfaceHeight(this.x - Math.sin(this.yaw) * 0.5, this.z - Math.cos(this.yaw) * 0.5);
      const slope = clamp((sF - sB) / 1.0, -0.6, 0.7);
      this.visPitch = damp(this.visPitch, -Math.atan(slope), 12, dt);
      this.visRoll = damp(this.visRoll, this.steerVis * 0.34 * clamp(Math.abs(this.speed) / 9, 0, 1), 8, dt);
    } else {
      const pitchTarget = -Math.atan2(this.vy, Math.max(4.5, Math.hypot(this.vx, this.vz))) * 0.55;
      this.visPitch = damp(this.visPitch, pitchTarget, 7, dt);
      this.visRoll = damp(this.visRoll, this.steerVis * 0.24, 6, dt);
    }
  }

  /* ===================== Обновление ===================== */
  update(dt, input, obstacles) {
    if (this.mode === 'story') {
      // Буфер нажатия: тап засчитывается, даже если он случился за пару кадров
      // до отрыва с кикера или в самом начале полёта.
      if (input.jumpPressed) this.jumpBuffer = STORY.jumpBufferTime;
      else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
      switch (this.storyState) {
        case 'rail': this.updateStoryRail(dt, input); break;
        case 'flight': this.updateStoryFlight(dt, input); break;
        case 'impact': this.updateImpact(dt); break;
        case 'rollout': this.updateRollout(dt); break;
        default: break;
      }
    } else {
      this.updateFree(dt, input, obstacles);
    }
    this.syncRig(dt);
  }

  syncRig(dt) {
    const root = this.rig.root;
    if (this.mode === 'story') {
      if (this.storyState === 'impact' || this.storyState === 'rollout') {
        // при ударе — тряска
        const shake = this.storyState === 'impact' ? Math.max(0, 1 - this.stateTime * 1.6) : 0;
        root.position.set(
          this.x + Math.sin(this.stateTime * 71) * 0.025 * shake,
          this.y + Math.abs(Math.sin(this.stateTime * 55)) * 0.02 * shake,
          this.z
        );
        root.rotation.set(this.pitch, this.yaw, this.roll, 'YXZ');
      } else {
        root.position.set(this.x, this.y, this.z);
        root.rotation.set(this.pitch, this.yaw, this.roll, 'YXZ');
      }
      const wheelSpeed = this.storyState === 'rail' || this.storyState === 'rollout' || this.storyState === 'impact'
        ? this.speed
        : Math.hypot(this.vx, this.vz);
      this.rig.update(dt, wheelSpeed, 0);
    } else {
      root.position.set(this.x, this.y, this.z);
      root.rotation.set(this.visPitch, this.yaw, this.visRoll, 'YXZ');
      this.rig.update(dt, Math.abs(this.grounded ? this.speed : Math.hypot(this.vx, this.vz)), 0);
    }
  }

  // Мировая позиция заднего колеса (для эффектов/камеры)
  getRearWheelWorld() {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const lz = -0.5, ly = 0.27;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const oy = ly * cp - lz * sp;
    const oz = ly * sp + lz * cp;
    return { x: this.x + sy * oz, y: this.y + oy, z: this.z + cy * oz };
  }
}
