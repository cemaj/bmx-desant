import * as THREE from 'three';
import {
  BANK,
  FLOOR,
  LOT,
  PATH,
  pathCenterX,
} from './config.js';
import {
  makeBankTexture,
  makeBrickTexture,
  makeCanvas,
  makeConcreteTexture,
  makeFenceTexture,
  makeGravelTexture,
  makeGroundTexture,
  makeParkingSignTexture,
  makeSignTexture,
  makeSkyTexture,
  makeStainTexture,
  makeWoodTexture,
  mulberry32,
  canvasTexture,
} from './textures.js';

const M = (opts) => new THREE.MeshStandardMaterial(opts);

function shadow(mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/* =====================================================================
   Земля, канал, откос, разгонная кромка и кикер
   ===================================================================== */
function createTerrain(scene) {
  const concreteTex = makeConcreteTexture(7);
  const lotTex = makeGroundTexture(13);
  const gravelTex = makeGravelTexture();
  const bankTex = makeBankTexture();
  const woodTex = makeWoodTexture();

  const concreteMat = M({ map: concreteTex, roughness: 0.96, metalness: 0.0, color: 0xffffff });
  const lotMat = M({ map: lotTex, roughness: 0.95, metalness: 0.0, color: 0xffffff });
  // DoubleSide — страховка: откос виден и со стороны канала, и с площадки сверху
  const bankMat = M({ map: bankTex, roughness: 0.94, metalness: 0.0, color: 0xffffff, side: THREE.DoubleSide });
  const plateauMat = M({ map: gravelTex.clone(), roughness: 1, color: 0xb9b29f });
  plateauMat.map.repeat.set(2, 16);
  plateauMat.map.needsUpdate = true;

  // Дно канала
  const floorW = FLOOR.xRight - FLOOR.xLeft;
  const floorL = FLOOR.zMax - FLOOR.zMin;
  const floor = shadow(new THREE.Mesh(new THREE.PlaneGeometry(floorW, floorL, 1, 1), concreteMat));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((FLOOR.xLeft + FLOOR.xRight) / 2, 0, (FLOOR.zMin + FLOOR.zMax) / 2);
  floor.receiveShadow = true;
  scene.add(floor);

  // Парковка (чуть выше дна канала)
  const lotW = LOT.xRight - LOT.xLeft;
  const lotL = LOT.zMax - LOT.zMin;
  const lot = shadow(new THREE.Mesh(new THREE.PlaneGeometry(lotW, lotL), lotMat), false, true);
  lot.rotation.x = -Math.PI / 2;
  lot.position.set((LOT.xLeft + LOT.xRight) / 2, LOT.y, (LOT.zMin + LOT.zMax) / 2);
  scene.add(lot);

  // Бортик между каналом и парковкой
  const curbTex = concreteTex.clone();
  curbTex.repeat.set(10, 1);
  curbTex.needsUpdate = true;
  const curb = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.25, lotL), M({ map: curbTex, roughness: 0.95 })));
  curb.position.set(LOT.xRight + 0.06, 0.115, (LOT.zMin + LOT.zMax) / 2);
  scene.add(curb);

  // Разметка парковки
  const lineMat = M({ color: 0xe8e2d4, roughness: 0.9, transparent: true, opacity: 0.72 });
  const lineGeo = new THREE.PlaneGeometry(5.2, 0.11);
  const lines = new THREE.Group();
  for (let z = -44; z <= 16; z += 3.25) {
    const l1 = new THREE.Mesh(lineGeo, lineMat);
    l1.rotation.x = -Math.PI / 2;
    l1.position.set(-8.3, LOT.y + 0.012, z);
    lines.add(l1);
  }
  const aisleLine = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 64), lineMat);
  aisleLine.rotation.x = -Math.PI / 2;
  aisleLine.position.set(-11.4, LOT.y + 0.012, -13);
  lines.add(aisleLine);
  const lineGeo2 = new THREE.PlaneGeometry(5.0, 0.11);
  for (let z = -43; z <= 17; z += 3.25) {
    const l2 = new THREE.Mesh(lineGeo2, lineMat);
    l2.rotation.x = -Math.PI / 2;
    l2.position.set(-20.2, LOT.y + 0.012, z);
    lines.add(l2);
  }
  scene.add(lines);

  // Правый бетонный откос (четверть-труба)
  const zSegs = 96;
  const tSegs = 22;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let iz = 0; iz <= zSegs; iz++) {
    const z = BANK.zMin + ((BANK.zMax - BANK.zMin) * iz) / zSegs;
    for (let it = 0; it <= tSegs; it++) {
      const t = it / tSegs;
      const x = BANK.xBottom + (BANK.xTop - BANK.xBottom) * t;
      const y = 0.015 + (BANK.topY - 0.015) * Math.pow(t, 1.55);
      pos.push(x, y, z);
      uv.push(iz / zSegs, t);
    }
  }
  for (let iz = 0; iz < zSegs; iz++) {
    for (let it = 0; it < tSegs; it++) {
      const a = iz * (tSegs + 1) + it;
      const b = a + tSegs + 1;
      // обход против часовой стрелки со стороны канала: нормали смотрят на -X/+Y,
      // иначе откос отсекается backface-culling'ом и «просвечивает» с низких ракурсов
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const bankGeo = new THREE.BufferGeometry();
  bankGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  bankGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  bankGeo.setIndex(idx);
  bankGeo.computeVertexNormals();
  const bank = shadow(new THREE.Mesh(bankGeo, bankMat), false, true);
  scene.add(bank);

  // Верхняя площадка над откосом (заходит на верхний край откоса на 6 см,
  // чтобы на стыке не было щели и «гребёнки» на просвет)
  const plateauLeft = BANK.xTop - 0.06;
  const plateau = shadow(
    new THREE.Mesh(new THREE.PlaneGeometry(BANK.xPlateauEnd - plateauLeft, BANK.zMax - BANK.zMin, 1, 1), plateauMat),
    false,
    true
  );
  plateau.rotation.x = -Math.PI / 2;
  plateau.position.set((plateauLeft + BANK.xPlateauEnd) / 2, BANK.topY + 0.015, (BANK.zMin + BANK.zMax) / 2);
  scene.add(plateau);

  // Земля за забором
  const backMat = M({ color: 0x6f6a4b, roughness: 1 });
  const back = shadow(new THREE.Mesh(new THREE.PlaneGeometry(22, 76), backMat), false, true);
  back.rotation.x = -Math.PI / 2;
  back.position.set(BANK.xPlateauEnd + 10.8, BANK.topY + 0.03, -16);
  scene.add(back);

  // Ржавый потёк по дну канала
  const stainMat = new THREE.MeshBasicMaterial({ map: makeStainTexture(), transparent: true, opacity: 0.75, depthWrite: false });
  const stain = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 62), stainMat);
  stain.rotation.x = -Math.PI / 2;
  stain.rotation.z = 0.04;
  stain.position.set(0.25, 0.012, -15);
  scene.add(stain);

  // Торцевая стена с водопропускным проёмом в дальнем конце
  const endWall = shadow(new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.5, 0.6), M({ map: makeConcreteTexture(22, '#8b867c'), roughness: 1 })));
  endWall.position.set(-1.3, 0.75, -52.4);
  scene.add(endWall);
  const culvertMat = M({ color: 0x12100d, roughness: 1 });
  const culvert = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 0.1), culvertMat);
  culvert.position.set(-1.2, 0.5, -52.08);
  scene.add(culvert);

  // Тёмное основание сцены, чтобы не было пустоты
  const base = new THREE.Mesh(new THREE.PlaneGeometry(260, 220), M({ color: 0x6e6b64, roughness: 1 }));
  base.rotation.x = -Math.PI / 2;
  base.position.set(-8, -0.08, -42);
  scene.add(base);

  return { concreteMat, lotMat, gravelTex, woodTex };
}

/* =====================================================================
   Разгонная кромка, кикер, кочки, стартовая линия
   ===================================================================== */
function buildRibbon(zFrom, zTo, steps, yFn, xFn, halfW, uvScaleZ = 1) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= steps; i++) {
    const z = zFrom + ((zTo - zFrom) * i) / steps;
    const cx = xFn(z);
    // yFn(z, x): высота может зависеть от поперечной координаты (скруглённые края ленты)
    pos.push(cx - halfW, yFn(z, cx - halfW), z, cx + halfW, yFn(z, cx + halfW), z);
    uv.push(0, (i / steps) * uvScaleZ, 1, (i / steps) * uvScaleZ);
  }
  for (let i = 0; i < steps; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildSideSkirt(zFrom, zTo, steps, side, yFn, xFn, halfW, depth = 0.12) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= steps; i++) {
    const z = zFrom + ((zTo - zFrom) * i) / steps;
    const x = xFn(z) + side * halfW;
    const y = yFn(z);
    pos.push(x, y, z, x, y - depth, z);
    uv.push(i / steps, 1, i / steps, 0);
  }
  for (let i = 0; i < steps; i++) {
    const a = i * 2;
    if (side > 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    else idx.push(a, a + 2, a + 1, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function createRunup(scene) {
  const group = new THREE.Group();
  const halfW = PATH.width / 2;
  const topY = BANK.topY + 0.015;
  // Деревянного кикера и кочковатой гравийной ленты больше нет: разгон идёт
  // по ровному бетонному плато, а отрыв — обычный олли с отметки PATH.zEnd.
  // На плато остаётся только стартовая разметка.

  // задний бортик старта
  const startBar = shadow(new THREE.Mesh(new THREE.BoxGeometry(PATH.width + 0.3, 0.14, 0.14), M({ color: 0xb9ae98, roughness: 1 })));
  startBar.position.set(pathCenterX(PATH.zStart - 1.6), topY + 0.06, PATH.zStart - 1.6);
  startBar.rotation.y = -Math.atan(2 * PATH.curve * 0.04 / (PATH.zEnd - PATH.zStart));
  group.add(startBar);

  // стартовая линия
  const startLine = new THREE.Mesh(
    new THREE.PlaneGeometry(PATH.width, 0.2),
    new THREE.MeshBasicMaterial({ color: 0xf4eee1, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  startLine.rotation.x = -Math.PI / 2;
  startLine.position.set(pathCenterX(-36.8), topY + 0.012, -36.8);
  group.add(startLine);

  // Верстовые столбики-конусы у старта
  const coneMat = M({ color: 0xf05a2a, roughness: 0.7 });
  for (const side of [-1, 1]) {
    const cone = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.46, 12), coneMat));
    cone.position.set(pathCenterX(PATH.zStart - 2.4) + side * (halfW + 0.22), topY + 0.23, PATH.zStart - 2.4);
    group.add(cone);
  }

  scene.add(group);
  return { group };
}

/* =====================================================================
   Парковка: машины, урна, столб, знак
   ===================================================================== */
function makeWheel(radius = 0.32) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.22, 16), M({ color: 0x171614, roughness: 0.9 }));
  tire.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, 0.235, 12), M({ color: 0x9b9b98, roughness: 0.45, metalness: 0.5 }));
  hub.rotation.z = Math.PI / 2;
  g.add(tire, hub);
  return g;
}

function makeCar(color, type = 'sedan') {
  const car = new THREE.Group();
  const paint = M({ color, roughness: 0.38, metalness: 0.35 });
  const glass = M({ color: 0x1d2831, roughness: 0.2, metalness: 0.5 });
  const dark = M({ color: 0x1c1b19, roughness: 0.85 });
  const len = type === 'van' ? 4.9 : type === 'hatch' ? 3.7 : 4.25;
  const bodyH = type === 'van' ? 0.85 : 0.6;
  const body = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.78, bodyH, len), paint));
  body.position.y = 0.4 + bodyH / 2;
  car.add(body);

  const cabinLen = type === 'van' ? len * 0.72 : type === 'hatch' ? len * 0.55 : len * 0.5;
  const cabinH = type === 'van' ? 0.78 : 0.56;
  const cabZ = type === 'van' ? -0.2 : type === 'hatch' ? -0.32 : -0.2;
  const cabin = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.6, cabinH, cabinLen), paint));
  cabin.position.set(0, 0.4 + bodyH + cabinH / 2 - 0.02, cabZ);
  car.add(cabin);

  // стёкла
  const winSide = new THREE.Mesh(new THREE.BoxGeometry(1.62, cabinH * 0.66, cabinLen * 0.86), glass);
  winSide.position.set(0, cabin.position.y + 0.02, cabZ);
  car.add(winSide);
  const winFront = new THREE.Mesh(new THREE.BoxGeometry(1.5, cabinH * 0.62, 0.04), glass);
  winFront.position.set(0, cabin.position.y + 0.02, cabZ + cabinLen / 2 + 0.01);
  winFront.rotation.x = -0.22;
  car.add(winFront);
  const winBack = winFront.clone();
  winBack.position.z = cabZ - cabinLen / 2 - 0.01;
  winBack.rotation.x = 0.2;
  car.add(winBack);

  // колёса
  const wx = 0.86;
  const wz = len / 2 - 0.72;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const w = makeWheel();
      w.position.set(sx * wx, 0.33, sz * wz);
      car.add(w);
    }
  }
  // бамперы и фары
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 0.18), dark);
  bumperF.position.set(0, 0.44, len / 2 + 0.02);
  const bumperB = bumperF.clone();
  bumperB.position.z = -len / 2 - 0.02;
  car.add(bumperF, bumperB);
  const lightMat = M({ color: 0xf4e7c8, roughness: 0.3, emissive: 0x332a1a });
  const tailMat = M({ color: 0x9e2419, roughness: 0.3, emissive: 0x200402 });
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.04), lightMat);
    hl.position.set(sx * 0.58, 0.62, len / 2 + 0.06);
    car.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.04), tailMat);
    tl.position.set(sx * 0.6, 0.63, -len / 2 - 0.06);
    car.add(tl);
  }
  car.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return car;
}

function makeTrashCan() {
  const g = new THREE.Group();
  const blue = M({ color: 0x1d4f9a, roughness: 0.7 });
  const blueDark = M({ color: 0x153c77, roughness: 0.7 });
  const body = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.95, 14), blue));
  body.position.y = 0.5;
  const lid = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.08, 14), blueDark));
  lid.position.y = 1.01;
  const dome = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), blueDark));
  dome.position.y = 1.05;
  g.add(body, lid, dome);
  return g;
}

function makeTruck() {
  const g = new THREE.Group();
  const orange = M({ color: 0xd85a22, roughness: 0.55, metalness: 0.15 });
  const white = M({ color: 0xece7dc, roughness: 0.6 });
  const dark = M({ color: 0x1c1b19, roughness: 0.8 });
  const cab = shadow(new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.55, 1.8), white));
  cab.position.set(0, 1.25, 2.4);
  const box = shadow(new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.15, 4.2), orange));
  box.position.set(0, 1.55, -0.65);
  g.add(cab, box);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.21, 0.3, 4.21), white);
  stripe.position.set(0, 1.1, -0.65);
  g.add(stripe);
  for (const sz of [2.4, -0.5, -1.9]) {
    for (const sx of [-1, 1]) {
      const w = makeWheel(0.42);
      w.position.set(sx * 0.98, 0.42, sz);
      g.add(w);
    }
  }
  const bump = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.25, 0.2), dark);
  bump.position.set(0, 0.55, 3.35);
  g.add(bump);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function createParking(scene) {
  const rnd = mulberry32(812);
  const colors = [0xeeeae1, 0xd9d9d4, 0xf2f0ea, 0xbfc4c8, 0x8d9298, 0x2e3e59, 0x7e1f1d, 0x27302e, 0xcfc5ae, 0xd7dce0];
  const group = new THREE.Group();
  const obstacles = [];

  // Первая линия машин (носом к каналу)
  let ci = 0;
  for (let z = -41.5; z <= 15; z += 3.3) {
    if (Math.abs(z - -15.5) < 1.0) { ci++; continue; }
    const type = rnd() > 0.82 ? 'van' : rnd() > 0.55 ? 'hatch' : 'sedan';
    const car = makeCar(colors[(ci * 3 + ((rnd() * 3) | 0)) % colors.length], type);
    car.position.set(-8.6 + (rnd() - 0.5) * 0.3, LOT.y, z + (rnd() - 0.5) * 0.24);
    car.rotation.y = Math.PI / 2 + (rnd() - 0.5) * 0.04;
    group.add(car);
    obstacles.push({ x: car.position.x, z: car.position.z, hx: 2.1, hz: 1.02 });
    ci++;
  }
  // Вторая линия (дальше от канала)
  ci = 2;
  for (let z = -39; z <= 17; z += 3.35) {
    if (rnd() > 0.8) { ci++; continue; }
    const type = rnd() > 0.85 ? 'van' : rnd() > 0.5 ? 'hatch' : 'sedan';
    const car = makeCar(colors[(ci * 5 + 1) % colors.length], type);
    car.position.set(-20.4 + (rnd() - 0.5) * 0.35, LOT.y, z + (rnd() - 0.5) * 0.25);
    car.rotation.y = -Math.PI / 2 + (rnd() - 0.5) * 0.05;
    group.add(car);
    obstacles.push({ x: car.position.x, z: car.position.z, hx: 2.15, hz: 1.04 });
    ci++;
  }
  // Третья линия у дальних зданий
  for (let x = -32; x <= -24; x += 3.2) {
    if (rnd() > 0.75) continue;
    const car = makeCar(colors[(ci++) % colors.length], 'sedan');
    car.position.set(x, LOT.y, 20 + rnd() * 0.8);
    car.rotation.y = (rnd() - 0.5) * 0.06;
    group.add(car);
  }

  // Синие урны
  for (const [x, z] of [[-6.0, -30.5], [-6.0, -6.2], [-6.0, 11.2]]) {
    const bin = makeTrashCan();
    bin.position.set(x, LOT.y, z);
    group.add(bin);
    obstacles.push({ x, z, r: 0.46 });
  }

  // Синий знак «P»
  const signPost = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.6, 8), M({ color: 0x6b6f72, roughness: 0.5, metalness: 0.6 })));
  signPost.position.set(-5.75, LOT.y + 1.3, -18.5);
  group.add(signPost);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.72), [
    M({ color: 0x1563c9 }), M({ color: 0x1563c9 }), M({ color: 0x1563c9 }), M({ color: 0x1563c9 }),
    M({ map: makeParkingSignTexture() }), M({ map: makeParkingSignTexture() }),
  ]);
  sign.position.set(-5.75, LOT.y + 2.55, -18.5);
  sign.castShadow = true;
  group.add(sign);

  scene.add(group);
  return { group, obstacles };
}

/* =====================================================================
   Забор, заросли, деревья
   ===================================================================== */
function makeFoliageBlob(radius, color, seed = 1, flat = 0.85) {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const rnd = mulberry32(seed);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.78 + rnd() * 0.44;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * flat, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, M({ color, roughness: 1, flatShading: true }));
}

function makeTree({ x, z, baseY = 2.85, scale = 1, leanX = 0, seed = 1, canopyShiftX = 0 }) {
  const rnd = mulberry32(seed);
  const g = new THREE.Group();
  const trunkMat = M({ color: 0x4a3c2e, roughness: 1 });
  const h = 7.2 * scale;
  const trunk = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.3 * scale, 0.62 * scale, h, 9), trunkMat));
  trunk.position.set(leanX * 0.45, h / 2, 0);
  trunk.rotation.z = -leanX * 0.1;
  g.add(trunk);
  // ветви
  const branchSpecs = [
    { len: 4.2, ang: 0.75, rot: 0.2, y: h * 0.8 },
    { len: 4.8, ang: -0.85, rot: 2.4, y: h * 0.86 },
    { len: 3.9, ang: 0.55, rot: 4.2, y: h * 0.92 },
  ];
  for (const b of branchSpecs) {
    const br = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.1 * scale, 0.24 * scale, b.len * scale, 6), trunkMat), true, false);
    br.position.set(leanX + Math.cos(b.rot) * b.len * scale * 0.3, b.y, Math.sin(b.rot) * b.len * scale * 0.3);
    br.rotation.z = b.ang;
    br.rotation.y = b.rot;
    g.add(br);
  }
  // крона
  const greens = [0x33492b, 0x2a3f25, 0x465a2e, 0x596634, 0x3c5129, 0x6b6b34, 0x4e5e33, 0x7a6632];
  const cx = leanX + canopyShiftX;
  const cy = h + 2.2 * scale;
  const blobs = 18;
  for (let i = 0; i < blobs; i++) {
    const a = rnd() * Math.PI * 2;
    const rad = Math.pow(rnd(), 0.65) * 4.6 * scale;
    const bx = cx + Math.cos(a) * rad * 1.25;
    const bz = Math.sin(a) * rad * 0.95;
    const by = cy + (rnd() - 0.45) * 2.6 * scale + (1 - rad / (4.7 * scale)) * 1.2 * scale;
    const r = (1.4 + rnd() * 1.7) * scale;
    const blob = shadow(makeFoliageBlob(r, greens[(rnd() * greens.length) | 0], seed * 31 + i, 0.72), true, false);
    blob.position.set(bx, by, bz);
    blob.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    g.add(blob);
  }
  g.position.set(x, baseY, z);
  return g;
}

function createFenceAndYard(scene) {
  const group = new THREE.Group();
  const zMin = -52, zMax = 20;
  const fenceH = 2.55;
  const bottomY = BANK.topY + 0.02;

  // Сетка рабица
  const fenceTex = makeFenceTexture();
  fenceTex.repeat.set(32, 1.6);
  const fenceMat = M({
    map: fenceTex,
    transparent: true,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    roughness: 0.7,
    metalness: 0.25,
    color: 0x9ea2a0,
  });
  const fence = new THREE.Mesh(new THREE.PlaneGeometry(zMax - zMin, fenceH), fenceMat);
  fence.rotation.y = -Math.PI / 2;
  fence.position.set(9.2, bottomY + fenceH / 2, (zMin + zMax) / 2);
  group.add(fence);

  const metal = M({ color: 0x555a5d, roughness: 0.55, metalness: 0.55 });
  const rust = M({ color: 0x6b4b34, roughness: 0.85, metalness: 0.2 });
  for (let z = zMin; z <= zMax; z += 4) {
    const post = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, fenceH + 0.25, 8), metal));
    post.position.set(9.2, bottomY + fenceH / 2 + 0.1, z);
    group.add(post);
  }
  const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, zMax - zMin, 8), metal);
  topRail.rotation.x = Math.PI / 2;
  topRail.position.set(9.2, bottomY + fenceH, (zMin + zMax) / 2);
  group.add(topRail);

  // Деревянные щиты за сеткой (как в клипе)
  const boardMat = M({ color: 0x806a50, roughness: 0.98 });
  const boardMat2 = M({ color: 0x6f5b44, roughness: 0.98 });
  const rnd = mulberry32(55);
  for (let z = -49; z < 19; z += 0.42) {
    if (rnd() > 0.88) continue;
    const hh = 1.55 + rnd() * 0.6;
    const board = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.07, hh, 0.36), rnd() > 0.5 ? boardMat : boardMat2));
    board.position.set(9.42 + rnd() * 0.05, bottomY + 1.0 + hh / 2 + rnd() * 0.16, z);
    board.rotation.x = (rnd() - 0.5) * 0.04;
    board.rotation.z = (rnd() - 0.5) * 0.05;
    group.add(board);
  }
  // задний деревянный забор повыше
  for (let z = -28; z < 12; z += 0.5) {
    const hh = 2.2 + rnd() * 0.35;
    const board = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.08, hh, 0.44), rnd() > 0.5 ? boardMat2 : boardMat));
    board.position.set(10.1 + rnd() * 0.06, bottomY + 2.4 + hh / 2, z);
    group.add(board);
  }

  // Заросли у забора
  const bushCols = [0x4e5a31, 0x3d4c2b, 0x63633a, 0x77653a, 0x5a5b34, 0x806b3a, 0x445230];
  for (let i = 0; i < 44; i++) {
    const z = -50 + rnd() * 68;
    const x = 9.65 + rnd() * 1.5;
    const y = bottomY + 0.2 + rnd() * 1.8;
    const r = 0.35 + rnd() * 0.65;
    const blob = shadow(makeFoliageBlob(r, bushCols[(rnd() * bushCols.length) | 0], 90 + i, 0.8), true, false);
    blob.position.set(x, y, z);
    blob.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    group.add(blob);
  }
  // свисающие ветки над сеткой
  for (let i = 0; i < 14; i++) {
    const z = -34 + rnd() * 46;
    const blob = shadow(makeFoliageBlob(0.5 + rnd() * 0.55, bushCols[(rnd() * 5) | 0], 200 + i, 0.7), true, false);
    blob.position.set(9.05 + rnd() * 0.3, bottomY + fenceH + rnd() * 0.8, z);
    group.add(blob);
  }

  // Большие деревья
  group.add(makeTree({ x: 12.2, z: -1.6, scale: 1.28, leanX: -2.2, seed: 11, canopyShiftX: -1.9 }));
  group.add(makeTree({ x: 12.5, z: -28.5, scale: 1.05, leanX: -1.4, seed: 23, canopyShiftX: -1.0 }));
  group.add(makeTree({ x: 13.4, z: 15.5, scale: 0.82, leanX: -0.6, seed: 37, canopyShiftX: -0.4 }));

  scene.add(group);
  return group;
}

/* =====================================================================
   Дальний план: улица, кирпичные склады, кондо, фонари, столб с проводами
   ===================================================================== */
function addWindowGrid(parent, { x, y, z, cols, rows, gapX, gapY, w, h, facing = 'z', frameColor = 0xd8d0c2, glassColor = 0x34424d }) {
  const frameMat = M({ color: frameColor, roughness: 0.8 });
  const glassMat = M({ color: glassColor, roughness: 0.25, metalness: 0.45, emissive: 0x0c1116 });
  const geoFrame = new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.08);
  const geoGlass = new THREE.BoxGeometry(w, h, 0.1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ox = (c - (cols - 1) / 2) * gapX;
      const oy = (r - (rows - 1) / 2) * gapY;
      const f = new THREE.Mesh(geoFrame, frameMat);
      const gl = new THREE.Mesh(geoGlass, glassMat);
      if (facing === 'z') {
        f.position.set(x + ox, y + oy, z);
        gl.position.set(x + ox, y + oy, z + 0.02);
      } else {
        f.rotation.y = Math.PI / 2;
        gl.rotation.y = Math.PI / 2;
        f.position.set(x, y + oy, z + ox);
        gl.position.set(x + 0.02, y + oy, z + ox);
      }
      parent.add(f, gl);
    }
  }
}

function createBackground(scene) {
  const group = new THREE.Group();

  // Дальняя улица
  const road = new THREE.Mesh(new THREE.PlaneGeometry(150, 11), M({ color: 0x4c4a47, roughness: 0.95 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(-8, 0.24, -58.3);
  road.receiveShadow = true;
  group.add(road);
  // разметка
  const dashMat = M({ color: 0xded8c8, roughness: 0.9 });
  for (let x = -70; x < 55; x += 6.5) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.16), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(x, 0.25, -58.3);
    group.add(dash);
  }
  // тротуар перед складом
  const walk = new THREE.Mesh(new THREE.BoxGeometry(150, 0.26, 4.4), M({ map: makeConcreteTexture(17, '#a7a198'), roughness: 1 }));
  walk.position.set(-8, 0.15, -65.8);
  walk.receiveShadow = true;
  group.add(walk);

  // Главный кирпичный склад (напротив)
  const brickA = makeBrickTexture(5, '#9a5542');
  brickA.repeat.set(10, 4);
  brickA.needsUpdate = true;
  const brickB = makeBrickTexture(9, '#8a4e3f');
  brickB.repeat.set(6, 4);
  brickB.needsUpdate = true;
  const roofMat = M({ color: 0x3a3632, roughness: 0.9 });
  const warehouse = new THREE.Group();
  const wallA = shadow(new THREE.Mesh(new THREE.BoxGeometry(44, 12.5, 12), [M({ map: brickB }), M({ map: brickB }), roofMat, roofMat, M({ map: brickA }), M({ map: brickA })]));
  wallA.position.set(-4, 6.3, -74);
  warehouse.add(wallA);
  // карниз
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(44.6, 0.5, 12.6), M({ color: 0xc9bca8, roughness: 0.9 }));
  cornice.position.set(-4, 12.65, -74);
  warehouse.add(cornice);
  // окна верхних этажей
  addWindowGrid(warehouse, { x: -4, y: 8.5, z: -67.94, cols: 12, rows: 2, gapX: 3.25, gapY: 2.7, w: 1.45, h: 1.9 });
  // витрины первого этажа
  const shopMat = M({ color: 0x1d2328, roughness: 0.3, metalness: 0.3 });
  for (let c = 0; c < 8; c++) {
    const sx = -22 + c * 5.1;
    const shop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.7, 0.14), shopMat);
    shop.position.set(sx, 1.95, -67.93);
    warehouse.add(shop);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.16, 0.25), M({ color: 0xd8cfc0, roughness: 0.8 }));
    frame.position.set(sx, 3.3, -67.9);
    warehouse.add(frame);
  }
  // козырёк и вывеска
  const awning = new THREE.Mesh(new THREE.BoxGeometry(15, 0.28, 2.2), M({ color: 0x7a2b24, roughness: 0.8 }));
  awning.position.set(-14.5, 3.6, -66.8);
  awning.rotation.x = 0.12;
  warehouse.add(awning);
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(11, 1.3, 0.2), M({ map: makeSignTexture('SUPER MARKET', '#e7dfcf', '#8f2e26'), roughness: 0.8 }));
  signBoard.position.set(-14.5, 4.65, -67.8);
  warehouse.add(signBoard);
  group.add(warehouse);

  // Второй склад левее, под углом
  const brickC = makeBrickTexture(15, '#97543f');
  brickC.repeat.set(5, 4);
  brickC.needsUpdate = true;
  const warehouse2 = shadow(new THREE.Mesh(new THREE.BoxGeometry(20, 10.5, 13), M({ map: brickC, roughness: 0.95 })));
  warehouse2.position.set(-38, 5.2, -72);
  warehouse2.rotation.y = 0.16;
  group.add(warehouse2);
  addWindowGrid(group, { x: -37.2, y: 6.4, z: -65.25, cols: 5, rows: 2, gapX: 3.4, gapY: 2.7, w: 1.4, h: 1.8 });

  // Современные кондо на заднем плане
  const condoMat = M({ color: 0xc9c2b4, roughness: 0.9 });
  const condo1 = shadow(new THREE.Mesh(new THREE.BoxGeometry(20, 22, 10), condoMat));
  condo1.position.set(-23, 11, -92);
  const condo2 = shadow(new THREE.Mesh(new THREE.BoxGeometry(17, 25, 11), M({ color: 0xb7b0a3, roughness: 0.9 })));
  condo2.position.set(4, 12.5, -96);
  const condo3 = shadow(new THREE.Mesh(new THREE.BoxGeometry(15, 18, 10), M({ color: 0xd4cdc0, roughness: 0.9 })));
  condo3.position.set(-45, 9, -94);
  group.add(condo1, condo2, condo3);
  for (const [b, cx, cy, w] of [[condo1, -23, 11, 20], [condo2, 4, 12.5, 17], [condo3, -45, 9, 15]]) {
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const balc = new THREE.Mesh(new THREE.BoxGeometry(w / 5.8, 0.35, 1.2), M({ color: 0x6a7076, roughness: 0.7 }));
        balc.position.set(cx - w / 2 + 2 + c * ((w - 4) / 4), cy - 6 + r * 3.4, b.position.z + 5.3);
        const win = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.0), M({ color: 0x35434e, roughness: 0.3, metalness: 0.4 }));
        win.position.set(balc.position.x, balc.position.y + 1.3, b.position.z + 5.06);
        group.add(balc, win);
      }
    }
  }

  // Машины на дальней улице
  const roadCars = [
    [-28, -59.2, 0xdedbd4, 'sedan', Math.PI / 2],
    [-13, -56.7, 0x8e2a23, 'hatch', -Math.PI / 2],
    [12.5, -58.9, 0xe7e3da, 'van', Math.PI / 2],
    [31, -57.2, 0x394651, 'sedan', -Math.PI / 2],
    [-45, -57.5, 0xc7c9c9, 'hatch', -Math.PI / 2],
  ];
  for (const [x, z, color, type, ry] of roadCars) {
    const car = makeCar(color, type);
    car.position.set(x, 0.24, z);
    car.rotation.y = ry;
    group.add(car);
  }
  // Оранжевый грузовик (как в клипе)
  const truck = makeTruck();
  truck.position.set(19, 0.24, -59.6);
  truck.rotation.y = Math.PI / 2;
  group.add(truck);

  // Столб с проводами
  const poleMat = M({ color: 0x4f4033, roughness: 1 });
  const pole = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 9.5, 8), poleMat));
  pole.position.set(3.1, 4.75, -47.2);
  group.add(pole);
  const bar1 = shadow(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.11, 0.11), poleMat));
  bar1.position.set(3.1, 8.7, -47.2);
  const bar2 = bar1.clone();
  bar2.position.y = 7.9;
  bar2.scale.x = 0.75;
  group.add(bar1, bar2);

  // провода
  const wireMat = new THREE.LineBasicMaterial({ color: 0x2a2722, transparent: true, opacity: 0.75 });
  for (const [y, off] of [[8.7, -1.05], [8.7, 0], [8.7, 1.05], [7.9, -0.85], [7.9, 0.85]]) {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const x = 3.1 + off + t * 36;
      const yy = y - Math.sin(t * Math.PI) * 1.2 - t * 0.8;
      pts.push(new THREE.Vector3(x, yy, -47.2 - t * 14));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    const pts2 = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const x = 3.1 + off - t * 44;
      const yy = y - Math.sin(t * Math.PI) * 1.0 - t * 0.7;
      pts2.push(new THREE.Vector3(x, yy, -47.2 - t * 10));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts2), wireMat));
  }
  // фонарный столб
  const lampPole = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 6.8, 8), M({ color: 0x4e5255, roughness: 0.6, metalness: 0.4 })));
  lampPole.position.set(-3.6, 3.4, -53.6);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.08), M({ color: 0x4e5255, roughness: 0.6, metalness: 0.4 }));
  arm.position.set(-2.75, 6.75, -53.6);
  arm.rotation.z = 0.12;
  const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.16, 0.28), M({ color: 0x3b3e40, roughness: 0.5, metalness: 0.4 }));
  lampHead.position.set(-1.9, 6.62, -53.6);
  group.add(lampPole, arm, lampHead);

  // Дальние деревья у парковки и за ней
  group.add(makeTree({ x: -28, z: -47, baseY: 0.22, scale: 0.9, leanX: 0.2, seed: 51, canopyShiftX: 0 }));
  group.add(makeTree({ x: 18, z: -42, baseY: 2.9, scale: 1.0, leanX: -0.4, seed: 63, canopyShiftX: -0.4 }));
  group.add(makeTree({ x: -33, z: 21, baseY: 0.22, scale: 0.85, leanX: 0.1, seed: 71, canopyShiftX: 0.2 }));
  group.add(makeTree({ x: 15, z: 22.5, baseY: 2.9, scale: 0.95, leanX: -0.8, seed: 77, canopyShiftX: -0.4 }));

  // Дальние дома справа за забором (силуэты)
  const houseMat = M({ color: 0xd8cfbe, roughness: 0.95 });
  const houseMat2 = M({ color: 0xc1b39e, roughness: 0.95 });
  const roofs = M({ color: 0x5d4b3e, roughness: 0.95 });
  const houseSpecs = [
    [23, -14, 10, 7, 9, houseMat],
    [25, -34, 11, 8, 10, houseMat2],
    [22, 10, 9, 6, 8, houseMat],
  ];
  for (const [x, z, w, h, d, mat] of houseSpecs) {
    const hb = shadow(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
    hb.position.set(x, 2.9 + h / 2, z);
    const roof = shadow(new THREE.Mesh(new THREE.ConeGeometry(w * 0.78, 2.6, 4), roofs));
    roof.rotation.y = Math.PI / 4;
    roof.position.set(x, 2.9 + h + 1.3, z);
    group.add(hb, roof);
    for (const wz of [-d * 0.22, d * 0.22]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.5), M({ color: 0x33424c, roughness: 0.4 }));
      win.rotation.y = -Math.PI / 2;
      win.position.set(x - w / 2 - 0.02, 2.9 + h * 0.58, z + wz);
      group.add(win);
    }
  }

  scene.add(group);
  return group;
}

/* =====================================================================
   Листья на бетоне
   ===================================================================== */
function createLeaves(scene) {
  const rnd = mulberry32(404);
  const count = 150;
  const geo = new THREE.CircleGeometry(0.075, 5);
  const mat = M({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  const cols = [0xa25b2f, 0xc48838, 0x7c4a2a, 0x8a8038, 0xbb7c30, 0x6f5a32, 0x9a4a29];
  for (let i = 0; i < count; i++) {
    let x, z;
    if (i < 95) {
      z = -34 + rnd() * 46;
      x = 1.6 + Math.pow(rnd(), 1.6) * 2.2;
    } else {
      z = -45 + rnd() * 60;
      x = -4.6 + rnd() * 6.8;
    }
    dummy.position.set(x, 0.018 + rnd() * 0.004, z);
    dummy.rotation.set(-Math.PI / 2 + (rnd() - 0.5) * 0.2, 0, rnd() * Math.PI * 2);
    const s = 0.55 + rnd() * 1.3;
    dummy.scale.set(s, s * (0.5 + rnd() * 0.5), s);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    inst.setColorAt(i, new THREE.Color(cols[(rnd() * cols.length) | 0]));
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.receiveShadow = true;
  scene.add(inst);
  return inst;
}

/* =====================================================================
   Сборка мира
   ===================================================================== */
export function createWorld(scene) {
  scene.background = makeSkyTexture();
  scene.fog = new THREE.Fog(0xdfe0d8, 46, 132);

  // Свет: мягкая пасмурная погода с тёплым солнцем сквозь облака
  const hemi = new THREE.HemisphereLight(0xe6eef5, 0x7c6b56, 1.75);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xfff1dc, 0.28);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff0d2, 2.7);
  sun.position.set(-26, 34, 18);
  sun.target.position.set(0, 0, -6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -34;
  sun.shadow.camera.right = 34;
  sun.shadow.camera.top = 36;
  sun.shadow.camera.bottom = -26;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);

  // Тёплый заполняющий свет со стороны парковки
  const fill = new THREE.DirectionalLight(0xcfe0ff, 0.55);
  fill.position.set(18, 16, 24);
  scene.add(fill);

  const terrain = createTerrain(scene);
  createRunup(scene);
  const parking = createParking(scene);
  createFenceAndYard(scene);
  createBackground(scene);
  createLeaves(scene);

  return {
    sun,
    hemi,
    obstacles: parking.obstacles,
    update(dt, t) {
      // лёгкое покачивание крон не делаем (геометрия статична), только дыхание света
    },
  };
}
