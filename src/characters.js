import * as THREE from 'three';
import { makeCanvas, canvasTexture } from './textures.js';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0.0, ...extra });

function shadow(mesh, cast = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = false;
  return mesh;
}

function capsule(radius, len, material, radial = 10) {
  const geo = new THREE.CapsuleGeometry(radius, Math.max(0.02, len - radius * 2), 4, radial);
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  return m;
}

function box(w, h, d, material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.castShadow = true;
  return m;
}

function tube(parent, a, b, r, material, radial = 8) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, radial), material);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  m.castShadow = true;
  parent.add(m);
  return m;
}

function sphere(radius, material, seg = 16) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, seg, Math.max(8, seg - 4)), material);
  m.castShadow = true;
  return m;
}

/* =====================================================================
   Текстурные детали одежды
   ===================================================================== */
function makeHoodieTexture() {
  return canvasTexture(
    makeCanvas(256, 320, (ctx, w, h) => {
      ctx.fillStyle = '#2c59d6';
      ctx.fillRect(0, 0, w, h);
      // лёгкая тканевая фактура
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = `rgba(${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},0.035)`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 16);
      }
      // красные полосы поперёк груди и спины
      const red = '#e33d2f';
      const stripes = [
        [w * 0.16, 74, w * 0.5, 18, -0.28],
        [w * 0.66, 74, w * 0.5, 18, 0.28],
        [w * 0.1, 112, w * 0.62, 26, 0.26],
        [w * 0.72, 112, w * 0.62, 26, -0.26],
      ];
      for (const [x, y, sw, sh, rot] of stripes) {
        ctx.save();
        ctx.translate(x + sw / 2, y + sh / 2);
        ctx.rotate(rot);
        ctx.fillStyle = red;
        ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
        ctx.restore();
      }
      // белый логотип на груди
      ctx.save();
      ctx.translate(w * 0.3, h * 0.56);
      ctx.fillStyle = 'rgba(247,243,236,0.92)';
      ctx.font = 'italic 900 44px Arial Black, Arial, sans-serif';
      ctx.fillText('D', -24, 0);
      ctx.beginPath();
      ctx.arc(18, -16, 18, 0.2, Math.PI * 1.4);
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(247,243,236,0.92)';
      ctx.stroke();
      ctx.restore();
      // тени по бокам
      const side = ctx.createLinearGradient(0, 0, w, 0);
      side.addColorStop(0, 'rgba(5,12,50,0.35)');
      side.addColorStop(0.16, 'rgba(5,12,50,0)');
      side.addColorStop(0.84, 'rgba(5,12,50,0)');
      side.addColorStop(1, 'rgba(5,12,50,0.35)');
      ctx.fillStyle = side;
      ctx.fillRect(0, 0, w, h);
    }),
    { clamp: true }
  );
}

function makeChestPrint() {
  return canvasTexture(
    makeCanvas(256, 160, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(244,238,225,0.9)';
      ctx.textAlign = 'center';
      ctx.font = 'italic 900 82px Arial Black, Arial, sans-serif';
      ctx.fillText('BURNS', w / 2, 96);
      ctx.fillRect(42, 112, 172, 8);
      ctx.font = '700 20px Arial, sans-serif';
      ctx.fillText('BMX · SAN JOSE', w / 2, 142);
    }),
    { clamp: true }
  );
}

/* =====================================================================
   BMX Шона
   ===================================================================== */
export function createBike() {
  const g = new THREE.Group();
  const red = std(0xc72d22, { roughness: 0.4, metalness: 0.35 });
  const redDark = std(0x8f1f18, { roughness: 0.5, metalness: 0.3 });
  const black = std(0x161514, { roughness: 0.72, metalness: 0.15 });
  const rubber = std(0x121212, { roughness: 0.95 });
  const chrome = std(0xb9b9b3, { roughness: 0.28, metalness: 0.75 });

  const makeWheel = () => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.204, 0.064, 10, 28), rubber);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    w.add(tire);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.176, 0.014, 6, 26), chrome);
    rim.rotation.y = Math.PI / 2;
    w.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 10), black);
    hub.rotation.z = Math.PI / 2;
    w.add(hub);
    // спицы
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.34, 0.008), chrome);
      sp.rotation.x = (i / 10) * Math.PI * 2;
      w.add(sp);
    }
    return w;
  };

  const R = [0, 0.27, -0.5];
  const BB = [0, 0.28, -0.07];
  const ST = [0, 0.67, -0.2];
  const HT = [0, 0.78, 0.29];
  const HB = [0, 0.65, 0.335];
  const F = [0, 0.27, 0.55];

  tube(g, R, BB, 0.02, red);
  tube(g, R, ST, 0.017, red);
  tube(g, BB, ST, 0.024, red);
  tube(g, BB, HB, 0.027, red);
  tube(g, ST, HT, 0.024, red);
  tube(g, HB, HT, 0.03, redDark);
  // вилка
  for (const sx of [-1, 1]) {
    const fx = sx * 0.055;
    tube(g, [fx, 0.65, 0.335], [fx, 0.4, 0.44], 0.018, red);
    tube(g, [fx, 0.4, 0.44], [fx, 0.27, 0.55], 0.017, red);
  }
  tube(g, [-0.07, 0.27, 0.55], [0.07, 0.27, 0.55], 0.014, black);
  // рулевой стакан и вынос
  tube(g, HT, [0, 0.95, 0.25], 0.021, black);
  tube(g, [0, 0.88, 0.27], [0, 1.0, 0.235], 0.028, black);
  // руль
  tube(g, [-0.3, 0.98, 0.22], [0.3, 0.98, 0.22], 0.017, black);
  tube(g, [-0.27, 1.055, 0.235], [0.27, 1.055, 0.235], 0.017, black);
  tube(g, [-0.25, 0.985, 0.22], [-0.27, 1.055, 0.235], 0.016, black);
  tube(g, [0.25, 0.985, 0.22], [0.27, 1.055, 0.235], 0.016, black);
  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.13, 10), rubber);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx * 0.335, 0.985, 0.22);
    grip.castShadow = true;
    g.add(grip);
  }
  // седло
  const seat = box(0.13, 0.055, 0.26, black);
  seat.position.set(0, 0.705, -0.21);
  seat.rotation.x = -0.1;
  g.add(seat);
  tube(g, ST, [0, 0.7, -0.2], 0.02, chrome);
  // звёздочка
  const sprocket = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 20), chrome);
  sprocket.rotation.y = Math.PI / 2;
  sprocket.position.set(0.06, 0.28, -0.07);
  g.add(sprocket);
  const chain = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.43), black);
  chain.position.set(0.06, 0.315, -0.285);
  chain.rotation.x = 0.1;
  g.add(chain);

  // педали и шатуны
  const crank = new THREE.Group();
  crank.position.set(0, 0.28, -0.07);
  for (const sx of [-1, 1]) {
    const arm = box(0.028, 0.2, 0.04, black);
    arm.position.set(sx * 0.085, sx > 0 ? 0.065 : -0.065, sx > 0 ? 0.035 : -0.035);
    arm.rotation.x = sx > 0 ? -0.5 : -0.5 + Math.PI;
    crank.add(arm);
    const pedal = box(0.12, 0.03, 0.085, black);
    pedal.position.set(sx * 0.155, sx > 0 ? 0.14 : -0.12, sx > 0 ? 0.085 : -0.14);
    crank.add(pedal);
  }
  g.add(crank);

  // колёса
  const frontWheel = makeWheel();
  frontWheel.position.set(...F);
  const rearWheel = makeWheel();
  rearWheel.position.set(...R);
  g.add(frontWheel, rearWheel);

  // наклейка на раме
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.06),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(makeCanvas(256, 64, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#f4eee1';
        ctx.font = 'italic 900 46px Arial Black, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('DESANT', w / 2, 48);
      }), { clamp: true }),
      transparent: true,
      depthWrite: false,
    })
  );
  decal.position.set(0.04, 0.48, 0.01);
  decal.rotation.y = Math.PI / 2;
  decal.rotation.x = 0.5;
  g.add(decal);

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  g.userData = { frontWheel, rearWheel, crank };
  return g;
}

/* =====================================================================
   Человек: Шон (блондин в чёрном)
   ===================================================================== */
function buildArm(side, clothMat, skinMat, sleeveMat) {
  const shoulder = new THREE.Group();
  const upper = capsule(0.068, 0.31, clothMat, 9);
  upper.position.y = -0.15;
  shoulder.add(upper);
  const elbow = new THREE.Group();
  elbow.position.y = -0.3;
  const fore = capsule(0.057, 0.29, sleeveMat || clothMat, 9);
  fore.position.y = -0.14;
  elbow.add(fore);
  const hand = sphere(0.058, skinMat, 10);
  hand.scale.set(0.85, 1.15, 0.72);
  hand.position.y = -0.31;
  elbow.add(hand);
  shoulder.add(elbow);
  shoulder.userData = { elbow, side };
  return shoulder;
}

function buildLeg(radius, pantsMat, shoeMat, soleMat) {
  const hip = new THREE.Group();
  const thigh = capsule(radius, 0.47, pantsMat, 10);
  thigh.position.y = -0.225;
  hip.add(thigh);
  const knee = new THREE.Group();
  knee.position.y = -0.45;
  const shin = capsule(radius * 0.86, 0.46, pantsMat, 10);
  shin.position.y = -0.22;
  knee.add(shin);
  const shoe = box(0.115, 0.085, 0.27, shoeMat);
  shoe.position.set(0, -0.465, 0.07);
  knee.add(shoe);
  const sole = box(0.12, 0.03, 0.28, soleMat);
  sole.position.set(0, -0.5, 0.07);
  knee.add(sole);
  hip.add(knee);
  hip.userData = { knee };
  return hip;
}

function makeBlondHair() {
  const g = new THREE.Group();
  const cols = [0xe8c877, 0xf1d591, 0xd5b25e, 0xf7e1a6, 0xcaa651];
  const mats = cols.map((c) => std(c, { roughness: 0.92, flatShading: true }));
  const rnd = (() => { let s = 9; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  for (let i = 0; i < 18; i++) {
    const a = rnd() * Math.PI * 2;
    const rad = 0.055 + rnd() * 0.06;
    const r = 0.05 + rnd() * 0.045;
    const blob = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), mats[(rnd() * mats.length) | 0]);
    const top = i < 7;
    blob.position.set(Math.cos(a) * rad * 1.15, 0.075 + (top ? 0.035 : 0) + rnd() * 0.055, Math.sin(a) * rad * 1.1 - 0.018);
    if (Math.sin(a) > 0.45 && !top) blob.position.z -= 0.045;
    blob.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    blob.scale.set(1.0, 0.8 + rnd() * 0.55, 0.95);
    blob.castShadow = true;
    g.add(blob);
  }
  // чубчик
  for (let i = 0; i < 4; i++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.14, 6), mats[i % mats.length]);
    tuft.position.set(-0.065 + i * 0.042, 0.125 + (i % 2) * 0.02, 0.085);
    tuft.rotation.set(1.25 + rnd() * 0.3, rnd() * 0.5, -0.25 + rnd() * 0.5);
    tuft.castShadow = true;
    g.add(tuft);
  }
  // бакенбарды
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.DodecahedronGeometry(0.045, 0), mats[1]);
    side.position.set(sx * 0.108, 0.0, 0.03);
    side.scale.set(0.6, 1.25, 0.9);
    side.castShadow = true;
    g.add(side);
  }
  return g;
}

export function createSeanRig() {
  const root = new THREE.Group();
  const bike = createBike();
  root.add(bike);

  const person = new THREE.Group();
  root.add(person);

  const hoodie = std(0x1c1b1d, { roughness: 0.95 });
  const hoodieDark = std(0x131214, { roughness: 0.95 });
  const pants = std(0x141313, { roughness: 0.93 });
  const shoeMat = std(0x0f0f0f, { roughness: 0.8 });
  const soleMat = std(0xd8d2c4, { roughness: 0.85 });
  const skin = std(0xe4b08e, { roughness: 0.72 });
  const lipMat = std(0x9b5b4a, { roughness: 0.8 });
  const eyeMat = std(0x1b1612, { roughness: 0.5 });

  // ноги
  const legL = buildLeg(0.095, pants, shoeMat, soleMat);
  legL.position.set(-0.105, 0.95, 0);
  const legR = buildLeg(0.095, pants, shoeMat, soleMat);
  legR.position.set(0.105, 0.95, 0);
  person.add(legL, legR);

  // таз
  const pelvis = capsule(0.16, 0.34, pants, 12);
  pelvis.scale.set(1.02, 0.6, 0.74);
  pelvis.position.y = 0.97;
  person.add(pelvis);

  // торс
  const torso = new THREE.Group();
  torso.position.y = 0.99;
  person.add(torso);

  const torsoMesh = capsule(0.18, 0.6, hoodie, 14);
  torsoMesh.scale.set(1.08, 1.0, 0.66);
  torsoMesh.position.y = 0.25;
  torso.add(torsoMesh);
  // капюшон
  const hood = sphere(0.15, hoodieDark, 12);
  hood.scale.set(1.15, 0.62, 0.72);
  hood.position.set(0, 0.5, -0.08);
  torso.add(hood);

  // принт на груди
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.17),
    new THREE.MeshBasicMaterial({ map: makeChestPrint(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  print.position.set(0, 0.33, 0.128);
  print.rotation.x = -0.1;
  torso.add(print);

  // голова
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.55, 0.025);
  torso.add(headGroup);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 10), skin);
  neck.position.y = 0.0;
  neck.castShadow = true;
  headGroup.add(neck);
  const head = sphere(0.132, skin, 18);
  head.scale.set(0.9, 1.08, 0.96);
  head.position.y = 0.135;
  headGroup.add(head);
  // челюсть
  const jaw = sphere(0.085, skin, 12);
  jaw.scale.set(1.0, 0.8, 0.92);
  jaw.position.set(0, 0.07, 0.035);
  headGroup.add(jaw);
  // нос
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 8), skin);
  nose.position.set(0, 0.125, 0.14);
  nose.rotation.x = Math.PI / 2;
  headGroup.add(nose);
  // глаза, брови, рот
  for (const sx of [-1, 1]) {
    const eye = sphere(0.015, eyeMat, 8);
    eye.position.set(sx * 0.047, 0.158, 0.116);
    headGroup.add(eye);
    const brow = box(0.055, 0.012, 0.02, std(0x8a6a3e, { roughness: 0.9 }));
    brow.position.set(sx * 0.048, 0.19, 0.118);
    brow.rotation.z = sx * -0.12;
    headGroup.add(brow);
    const ear = sphere(0.032, skin, 8);
    ear.scale.set(0.5, 1.0, 0.8);
    ear.position.set(sx * 0.12, 0.13, 0.0);
    headGroup.add(ear);
  }
  const mouth = box(0.062, 0.013, 0.015, lipMat);
  mouth.position.set(0, 0.06, 0.118);
  headGroup.add(mouth);
  const hair = makeBlondHair();
  hair.position.set(0, 0.155, 0.0);
  headGroup.add(hair);

  // руки
  const armL = buildArm(-1, hoodie, skin);
  armL.position.set(-0.225, 0.43, 0);
  armL.rotation.z = -0.12;
  const armR = buildArm(1, hoodie, skin);
  armR.position.set(0.225, 0.43, 0);
  armR.rotation.z = 0.12;
  torso.add(armL, armR);

  // брелок-цепочка на поясе (деталь образа)
  const walletChain = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.009, 6, 16, Math.PI * 1.2), std(0xc9c4b8, { roughness: 0.35, metalness: 0.7 }));
  walletChain.position.set(0.14, 0.99, 0.07);
  walletChain.rotation.set(0.1, 0.6, -0.4);
  person.add(walletChain);

  // десятка в руке (для катсцены)
  const money = new THREE.Group();
  const bill = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.07), new THREE.MeshStandardMaterial({ color: 0x9fbf95, roughness: 0.85, side: THREE.DoubleSide }));
  const bill2 = bill.clone();
  bill2.position.set(0.012, 0.012, 0.003);
  bill2.rotation.z = 0.08;
  money.add(bill, bill2);
  const billTex = canvasTexture(makeCanvas(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#a8c49d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#506b4b';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#415f3f';
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 17, 0, Math.PI * 2); ctx.fill();
    ctx.font = '900 22px Arial, sans-serif';
    ctx.fillText('10', 12, 26);
    ctx.fillText('10', 92, 58);
  }), { clamp: true });
  bill.material.map = billTex;
  bill2.material = bill.material;
  money.position.set(0, -0.4, 0.03);
  money.rotation.set(-0.35, 0.25, 0.1);
  money.scale.setScalar(1.35);
  armR.userData.elbow.add(money);
  money.visible = false;

  const rig = {
    root,
    bike,
    person,
    torso,
    torsoMesh,
    headGroup,
    hair,
    armL,
    armR,
    legL,
    legR,
    money,
    pose: 'ride',
    walkPhase: 0,
    bob: 0,
  };

  rig.setBikeVisible = (v) => { bike.visible = v; };
  rig.applyRidePose = () => {
    rig.pose = 'ride';
    person.position.set(0, 0.0, 0);
    person.rotation.set(0, 0, 0);
    bike.position.set(0, 0, 0);
    bike.rotation.set(0, 0, 0);
    torso.rotation.set(0.34, 0, 0);
    headGroup.rotation.set(-0.27, 0, 0);
    legL.rotation.set(-0.98, 0.0, -0.03);
    legL.userData.knee.rotation.x = 1.16;
    legR.rotation.set(-0.62, 0.0, 0.03);
    legR.userData.knee.rotation.x = 0.9;
    armL.rotation.set(-0.92, 0.1, -0.15);
    armL.userData.elbow.rotation.x = 0.52;
    armR.rotation.set(-0.92, -0.1, 0.15);
    armR.userData.elbow.rotation.x = 0.52;
    money.visible = false;
    hair.rotation.x = 0;
  };
  rig.applyStandPose = () => {
    rig.pose = 'stand';
    // байк лежит слева за спиной, чтобы не пересекаться с ногами и лежащим
    bike.position.set(0.66, 0.0, -0.08);
    bike.rotation.set(0.04, 0.5, 0.42);
    torso.rotation.set(0.06, 0, 0);
    headGroup.rotation.set(0.0, 0, 0);
    legL.rotation.set(0, 0, 0);
    legL.userData.knee.rotation.x = 0;
    legR.rotation.set(0, 0, 0);
    legR.userData.knee.rotation.x = 0;
    armL.rotation.set(0.04, 0, -0.14);
    armL.userData.elbow.rotation.x = 0.14;
    armR.rotation.set(0.04, 0, 0.14);
    armR.userData.elbow.rotation.x = 0.14;
    money.visible = false;
  };
  rig.setRidePose = () => {
    rig.applyRidePose();
    rig.pose = 'rideAnimated';
  };
  rig.setStandPose = () => {
    rig.applyStandPose();
    rig.pose = 'stand';
  };
  rig.setWalkPose = () => {
    rig.pose = 'walk';
    rig.walkPhase = 0;
    person.position.set(0, 0, 0);
    person.rotation.set(0, 0, 0);
    bike.position.set(0.36, 0, 0.25);
    bike.rotation.set(0.06, 0.35, 0.34);
    torso.rotation.set(0.14, 0, 0);
    headGroup.rotation.set(0.02, 0.12, 0);
    money.visible = false;
  };
  rig.setHandMoneyPose = () => {
    rig.applyStandPose();
    rig.pose = 'money';
    // байк лежит слева за спиной, чтобы не заслонять жест с десяткой
    bike.position.set(0.66, 0.0, -0.08);
    bike.rotation.set(0.04, 0.5, 0.42);
    torso.rotation.set(0.15, -0.2, 0);
    headGroup.rotation.set(0.08, 0.16, 0);
    armR.rotation.set(-1.32, 0.12, 0.16);
    armR.userData.elbow.rotation.x = 0.12;
    money.visible = true;
  };
  rig.setPushPose = () => {
    rig.applyStandPose();
    rig.pose = 'push';
    torso.rotation.set(0.28, 0, 0);
    headGroup.rotation.set(-0.14, 0, 0);
    armL.rotation.set(-0.95, 0, -0.12);
    armL.userData.elbow.rotation.x = 0.35;
    armR.rotation.set(-0.95, 0, 0.12);
    armR.userData.elbow.rotation.x = 0.35;
    bike.position.set(0, 0, 0);
    bike.rotation.set(0, 0, 0);
  };

  rig.update = (dt, speed = 0, time = 0) => {
    const { frontWheel, rearWheel, crank } = bike.userData;
    if (rig.pose === 'money') {
      // лёгкое дыхание, чтобы поза не выглядела статуей
      torso.rotation.x = 0.15 + Math.sin(time * 1.8) * 0.012;
      headGroup.rotation.x = 0.08 + Math.sin(time * 1.3 + 0.6) * 0.02;
    } else if (rig.pose === 'rideAnimated' || rig.pose === 'ride') {
      const w = speed * dt / 0.268;
      frontWheel.rotation.x += w;
      rearWheel.rotation.x += w;
      crank.rotation.x -= w * 0.42;
      rig.bob += dt * (4 + speed * 0.9);
      const bob = Math.sin(rig.bob) * 0.012 * Math.min(1, speed / 6);
      person.position.y = bob;
      torso.rotation.z = Math.sin(rig.bob * 0.5) * 0.015;
      hair.rotation.x = -0.12 * Math.min(1, speed / 14) + Math.sin(rig.bob * 0.7) * 0.025;
    } else if (rig.pose === 'walk') {
      rig.walkPhase += dt * 7.5;
      const s = Math.sin(rig.walkPhase);
      const c = Math.cos(rig.walkPhase);
      legL.rotation.x = s * 0.52;
      legL.userData.knee.rotation.x = Math.max(0, -c) * 0.7 + 0.08;
      legR.rotation.x = -s * 0.52;
      legR.userData.knee.rotation.x = Math.max(0, c) * 0.7 + 0.08;
      // левой рукой придерживает руль
      armL.rotation.set(-0.72 + s * 0.06, 0, -0.22);
      armL.userData.elbow.rotation.x = 0.35;
      armR.rotation.set(-s * 0.42 + 0.05, 0, 0.13);
      armR.userData.elbow.rotation.x = 0.25;
      bike.rotation.z = 0.3 + Math.sin(rig.walkPhase * 0.5) * 0.03;
      const base = rig.bob || 0;
      person.position.y = Math.abs(Math.sin(rig.walkPhase)) * 0.025;
      torso.rotation.z = Math.sin(rig.walkPhase) * 0.025;
    }
  };

  rig.applyRidePose();
  // лёгкий наклон вперёд всего райдера, чтобы он лучше смотрелся на байке
  return rig;
}

/* =====================================================================
   Лежащий чувак в синей кофте
   ===================================================================== */
export function createGuyRig() {
  const root = new THREE.Group();
  const hoodieTex = makeHoodieTexture();
  const hoodieMat = std(0xffffff, { map: hoodieTex, roughness: 0.95 });
  const blueMat = std(0x2b58d4, { roughness: 0.95 });
  const redMat = std(0xe23b2f, { roughness: 0.9 });
  const khaki = std(0xd4c3a0, { roughness: 0.96 });
  const khakiDark = std(0xb8a785, { roughness: 0.96 });
  const whiteShoe = std(0xf0ece2, { roughness: 0.82 });
  const soleMat = std(0xcfc9bb, { roughness: 0.9 });
  const skin = std(0x6b4632, { roughness: 0.68 });
  const skinDark = std(0x4c3023, { roughness: 0.75 });
  const capMat = std(0x141414, { roughness: 0.9 });
  const eyeWhite = std(0xf3eadb, { roughness: 0.5 });
  const eyeDark = std(0x120e0b, { roughness: 0.4 });

  // Таз (в локальной системе: +Z — к ногам, -Z — к голове, +Y — вверх)
  const pelvis = capsule(0.17, 0.36, khaki, 12);
  pelvis.scale.set(1.02, 0.66, 0.74);
  pelvis.rotation.x = Math.PI / 2;
  pelvis.position.set(0, 0, 0.02);
  root.add(pelvis);

  // Торс (локальный +Y — к голове; поворачиваем вокруг X)
  const torso = new THREE.Group();
  root.add(torso);
  const torsoMesh = capsule(0.19, 0.62, hoodieMat, 16);
  torsoMesh.scale.set(1.1, 1.0, 0.72);
  torsoMesh.position.y = 0.26;
  torso.add(torsoMesh);
  // капюшон
  const hood = sphere(0.155, blueMat, 12);
  hood.scale.set(1.18, 0.64, 0.76);
  hood.position.set(0, 0.52, -0.09);
  torso.add(hood);
  // резинка внизу кофты
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.176, 0.022, 8, 20), std(0x2448b4, { roughness: 0.95 }));
  hem.rotation.x = Math.PI / 2;
  hem.scale.set(1.1, 0.72, 1);
  hem.position.y = 0.025;
  torso.add(hem);

  // Голова
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.53, 0.02);
  torso.add(headGroup);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.12, 10), skinDark);
  neck.position.y = 0.02;
  neck.castShadow = true;
  headGroup.add(neck);
  const head = sphere(0.14, skin, 18);
  head.scale.set(0.92, 1.06, 0.98);
  head.position.y = 0.15;
  headGroup.add(head);
  const jaw = sphere(0.09, skin, 12);
  jaw.scale.set(1.0, 0.82, 0.95);
  jaw.position.set(0, 0.082, 0.035);
  headGroup.add(jaw);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.06, 8), skin);
  nose.position.set(0, 0.14, 0.15);
  nose.rotation.x = Math.PI / 2;
  headGroup.add(nose);
  for (const sx of [-1, 1]) {
    const ear = sphere(0.034, skin, 8);
    ear.scale.set(0.5, 1, 0.8);
    ear.position.set(sx * 0.128, 0.14, 0.0);
    headGroup.add(ear);
    const eyeW = sphere(0.023, eyeWhite, 8);
    eyeW.scale.set(1, 0.7, 0.55);
    eyeW.position.set(sx * 0.05, 0.17, 0.127);
    headGroup.add(eyeW);
    const eye = sphere(0.012, eyeDark, 8);
    eye.position.set(sx * 0.05, 0.17, 0.143);
    headGroup.add(eye);
    const brow = box(0.055, 0.013, 0.02, std(0x1d1511, { roughness: 0.9 }));
    brow.position.set(sx * 0.05, 0.205, 0.126);
    brow.rotation.z = sx * -0.16;
    headGroup.add(brow);
  }
  const mouth = box(0.07, 0.015, 0.018, std(0x2f1a13, { roughness: 0.8 }));
  mouth.position.set(0, 0.068, 0.132);
  headGroup.add(mouth);
  // чёрная бандана/кепка с белой полосой
  const cap = sphere(0.146, capMat, 16);
  cap.scale.set(0.98, 0.72, 1.02);
  cap.position.set(0, 0.235, -0.012);
  headGroup.add(cap);
  const capBand = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.017, 6, 20, Math.PI * 0.95), std(0xf0ece2, { roughness: 0.85 }));
  capBand.rotation.set(Math.PI / 2, 0, Math.PI * 0.025);
  capBand.position.set(0, 0.225, 0.0);
  headGroup.add(capBand);
  const capBack = sphere(0.08, capMat, 10);
  capBack.scale.set(1.2, 0.55, 1.0);
  capBack.position.set(0, 0.2, -0.1);
  headGroup.add(capBack);

  // Руки
  const armL = buildArm(-1, blueMat, skin, blueMat);
  armL.position.set(-0.235, 0.45, 0);
  const armR = buildArm(1, blueMat, skin, blueMat);
  armR.position.set(0.235, 0.45, 0);
  torso.add(armL, armR);

  // Ноги: свисают вдоль локальной -Y, повёрнуты вперёд к +Z
  const legL = buildLeg(0.115, khaki, whiteShoe, soleMat);
  // немного расширяем штанины
  legL.children[0].scale.set(1.04, 1.0, 1.04);
  legL.position.set(-0.11, 0.015, 0.02);
  const legR = buildLeg(0.115, khaki, whiteShoe, soleMat);
  legR.position.set(0.11, 0.015, 0.02);
  root.add(legL, legR);

  // Позы
  const POSES = {
    lie: { y: 0.13, x: 2.42, z: 2.0, yaw: -1.33, roll: 0, lean: 0.58, torsoSide: 0, headX: -0.28, headY: 0.0, hipL: 0.0, hipR: 0.0, kneeL: 0.08, kneeR: 0.05, splayL: -0.24, splayR: 0.2, armLx: -0.75, armLz: -0.35, elbowL: 1.15, armRx: -0.55, armRz: 0.45, elbowR: 1.0 },
    recoil: { y: 0.14, x: 2.48, z: 1.96, yaw: -1.3, roll: 0.1, lean: 0.86, torsoSide: 0.34, headX: 0.22, headY: 0.2, hipL: -0.45, hipR: -0.2, kneeL: 1.0, kneeR: 0.55, splayL: -0.22, splayR: 0.2, armLx: -2.4, armLz: -0.25, elbowL: 1.3, armRx: -2.1, armRz: 0.35, elbowR: 1.2 },
    curl: { y: 0.15, x: 2.52, z: 1.94, yaw: -1.3, roll: 0.08, lean: 0.46, torsoSide: 0.5, headX: 0.35, headY: 0.3, hipL: -0.65, hipR: -0.5, kneeL: 1.25, kneeR: 1.05, splayL: -0.2, splayR: 0.18, armLx: -2.45, armLz: -0.2, elbowL: 1.45, armRx: -2.2, armRz: 0.3, elbowR: 1.3 },
    sit: { y: 0.11, x: 2.62, z: 2.02, yaw: -1.33, roll: 0.0, lean: 1.34, torsoSide: 0.0, headX: -0.12, headY: 0.0, hipL: -0.34, hipR: -0.28, kneeL: 0.9, kneeR: 0.8, splayL: -0.28, splayR: 0.26, armLx: -0.55, armLz: -0.2, elbowL: 0.7, armRx: -0.45, armRz: 0.25, elbowR: 0.65 },
    sitHead: { y: 0.11, x: 2.62, z: 2.02, yaw: -1.33, roll: 0.0, lean: 1.38, torsoSide: 0.06, headX: 0.12, headY: 0.0, hipL: -0.36, hipR: -0.3, kneeL: 0.95, kneeR: 0.85, splayL: -0.26, splayR: 0.26, armLx: -2.35, armLz: -0.32, elbowL: 1.5, armRx: -2.3, armRz: 0.34, elbowR: 1.5 },
    sitLeanBack: { y: 0.11, x: 2.6, z: 2.0, yaw: -1.33, roll: 0.0, lean: 1.04, torsoSide: 0.02, headX: -0.1, headY: -0.08, hipL: -0.2, hipR: -0.14, kneeL: 0.6, kneeR: 0.5, splayL: -0.3, splayR: 0.28, armLx: -0.5, armLz: -0.4, elbowL: 0.95, armRx: -0.5, armRz: 0.4, elbowR: 0.95 },
    sitRadio: { y: 0.11, x: 2.62, z: 2.02, yaw: -1.33, roll: 0.0, lean: 1.36, torsoSide: 0.05, headX: 0.02, headY: 0.22, hipL: -0.34, hipR: -0.28, kneeL: 0.9, kneeR: 0.8, splayL: -0.28, splayR: 0.26, armLx: -0.5, armLz: -0.25, elbowL: 0.6, armRx: -1.55, armRz: 0.5, elbowR: 1.45 },
  };

  const cur = { ...POSES.lie };
  const target = { ...POSES.lie };

  rigApply(cur, root, torso, headGroup, legL, legR, armL, armR, capMat);
  root.position.set(cur.x, cur.y, cur.z);
  root.rotation.y = cur.yaw;

  function rigApply(p, rt, ts, hd, ll, lr, al, ar) {
    ts.rotation.set(-Math.PI / 2 + p.lean, 0, p.torsoSide);
    hd.rotation.set(p.headX, p.headY, 0);
    ll.rotation.set(-Math.PI / 2 + p.hipL, p.splayL, 0);
    lr.rotation.set(-Math.PI / 2 + p.hipR, p.splayR, 0);
    ll.userData.knee.rotation.x = p.kneeL;
    lr.userData.knee.rotation.x = p.kneeR;
    al.rotation.set(p.armLx, 0, p.armLz);
    al.userData.elbow.rotation.x = p.elbowL;
    ar.rotation.set(p.armRx, 0, p.armRz);
    ar.userData.elbow.rotation.x = p.elbowR;
  }

  const rig = {
    root,
    torso,
    headGroup,
    armL,
    armR,
    legL,
    legR,
    poses: POSES,
    current: cur,
    target,
    setPose(name, instant = false) {
      if (!POSES[name]) return;
      Object.assign(target, POSES[name]);
      if (instant) {
        Object.assign(cur, POSES[name]);
        rigApply(cur, root, torso, headGroup, legL, legR, armL, armR);
        root.position.set(cur.x, cur.y, cur.z);
        root.rotation.set(0, cur.yaw, 0, 'YXZ');
      }
    },
    setPoseLerp(fromName, toName, t) {
      const a = POSES[fromName], b = POSES[toName];
      for (const k of Object.keys(cur)) cur[k] = a[k] + (b[k] - a[k]) * t;
      rigApply(cur, root, torso, headGroup, legL, legR, armL, armR);
      root.position.set(cur.x, cur.y, cur.z);
      root.rotation.set(0, cur.yaw, 0, 'YXZ');
    },
    // Принудительно выставить текущую позу (сбрасывает любые процедурные добавки,
    // накопленные поверх неё в прошлых кадрах).
    applyCurrent() {
      rigApply(cur, root, torso, headGroup, legL, legR, armL, armR);
      root.position.set(cur.x, cur.y, cur.z);
      root.rotation.set(0, cur.yaw, 0, 'YXZ');
    },
    update(dt) {
      const k = 1 - Math.exp(-dt * 7);
      for (const key of Object.keys(cur)) {
        const d = target[key] - cur[key];
        if (Math.abs(d) > 0.0005) cur[key] += d * k;
        else cur[key] = target[key];
      }
      // Каждый кадр заново выставляем базовую позу: любые процедурные добавки
      // (дрожь, взгляд, болтанка ногой), которые вызывающий код делает поверх,
      // живут только один кадр и не накапливаются.
      rigApply(cur, root, torso, headGroup, legL, legR, armL, armR);
      root.position.set(cur.x, cur.y, cur.z);
      root.rotation.set(0, cur.yaw, 0, 'YXZ');
    },
  };
  return rig;
}

/* =====================================================================
   Бумбокс, бутылка, банка
   ===================================================================== */
export function createBoombox() {
  const g = new THREE.Group();
  const black = std(0x171615, { roughness: 0.62, metalness: 0.2 });
  const dark = std(0x0c0c0c, { roughness: 0.6 });
  const silver = std(0xc7c7c2, { roughness: 0.32, metalness: 0.7 });
  const chrome = std(0xdedbd2, { roughness: 0.25, metalness: 0.8 });

  const body = box(0.5, 0.17, 0.25, black);
  g.add(body);
  // передняя панель (локально +Z)
  const panel = box(0.46, 0.135, 0.02, dark);
  panel.position.set(0, 0, 0.13);
  g.add(panel);
  for (const sx of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.02, 20), silver);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(sx * 0.155, 0.0, 0.145);
    g.add(ring);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.022, 0.02, 20), std(0x2a2a2a, { roughness: 0.7 }));
    cone.rotation.x = Math.PI / 2;
    cone.position.set(sx * 0.155, 0.0, 0.157);
    g.add(cone);
  }
  // кассетная дверца
  const deck = box(0.115, 0.082, 0.014, std(0x201f1d, { roughness: 0.35, metalness: 0.3 }));
  deck.position.set(0, 0.006, 0.147);
  g.add(deck);
  const tape = box(0.07, 0.046, 0.012, std(0x8a8172, { roughness: 0.6 }));
  tape.position.set(0, 0.006, 0.155);
  g.add(tape);
  for (const sx of [-0.022, 0.022]) {
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.01, 12), dark);
    reel.rotation.x = Math.PI / 2;
    reel.position.set(sx, 0.006, 0.162);
    g.add(reel);
  }
  // ручка
  for (const sx of [-0.15, 0.15]) {
    const post = box(0.028, 0.09, 0.028, black);
    post.position.set(sx, 0.12, 0);
    g.add(post);
  }
  const handle = box(0.36, 0.035, 0.04, black);
  handle.position.set(0, 0.165, 0);
  g.add(handle);
  // антенна
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, 0.42, 6), chrome);
  antenna.position.set(0.21, 0.24, -0.06);
  antenna.rotation.z = -0.22;
  antenna.rotation.x = -0.18;
  g.add(antenna);
  // кнопки
  for (let i = 0; i < 4; i++) {
    const btn = box(0.035, 0.026, 0.022, silver);
    btn.position.set(-0.12 + i * 0.08, 0.098, 0.108);
    g.add(btn);
  }
  // LED-индикатор
  const ledMat = std(0xff2a1a, { emissive: 0xff2a1a, emissiveIntensity: 2.2, roughness: 0.3 });
  const led = box(0.028, 0.016, 0.02, ledMat);
  led.position.set(0.19, 0.094, 0.108);
  g.add(led);
  // колёсики
  for (const sx of [-0.17, 0.17]) {
    for (const sz of [-0.075, 0.075]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.035, 12), dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx, -0.105, sz);
      g.add(wheel);
    }
  }
  // шнурок-провод
  const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6), dark);
  lead.rotation.z = Math.PI / 2;
  lead.rotation.y = 0.3;
  lead.position.set(-0.34, -0.15, 0.08);
  g.add(lead);

  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { led, ledMat };
  return g;
}

export function createBottle() {
  const g = new THREE.Group();
  const blue = std(0x1c6be0, { roughness: 0.35, metalness: 0.05 });
  const blueLight = std(0x4d93f2, { roughness: 0.4 });
  const white = std(0xf0ede5, { roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.19, 16), blue);
  body.position.y = 0.095;
  body.castShadow = true;
  g.add(body);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0535, 0.052, 0.075, 16), white);
  label.position.y = 0.105;
  g.add(label);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.05, 0.045, 16), blueLight);
  neck.position.y = 0.21;
  g.add(neck);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 14), white);
  cap.position.y = 0.25;
  cap.castShadow = true;
  g.add(cap);
  return g;
}

export function createCan() {
  const g = new THREE.Group();
  const silver = std(0xb9bab8, { roughness: 0.32, metalness: 0.75 });
  const dark = std(0x252525, { roughness: 0.5, metalness: 0.3 });
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.135, 16), silver);
  can.position.y = 0.0675;
  can.castShadow = true;
  g.add(can);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0365, 0.0365, 0.07, 16), dark);
  stripe.position.y = 0.07;
  g.add(stripe);
  return g;
}
