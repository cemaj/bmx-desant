import * as THREE from 'three';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  return c;
}

export function canvasTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true, aniso = 8, clamp = false } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function speckle(ctx, w, h, rnd, count, colors, minR = 0.5, maxR = 2.2, alpha = 0.3) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = minR + rnd() * (maxR - minR);
    ctx.globalAlpha = alpha * (0.25 + rnd() * 0.75);
    ctx.fillStyle = colors[(rnd() * colors.length) | 0];
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rnd()), rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function blotches(ctx, w, h, rnd, count, colors, minR, maxR, alpha) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = minR + rnd() * (maxR - minR);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = colors[(rnd() * colors.length) | 0];
    g.addColorStop(0, col.replace('A', String(alpha * (0.45 + rnd() * 0.55))));
    g.addColorStop(1, col.replace('A', '0'));
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 + rnd() * 1.8, 0.45 + rnd() * 0.7);
    ctx.translate(-x, -y);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/* ---------- Бетон дна канала и бордюров ---------- */
export function makeConcreteTexture(seed = 7, base = '#a29d93') {
  return canvasTexture(
    makeCanvas(512, 512, (ctx, w, h) => {
      const rnd = mulberry32(seed);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      blotches(ctx, w, h, rnd, 34, ['rgba(88,82,74,A)', 'rgba(190,184,170,A)', 'rgba(118,106,88,A)', 'rgba(208,194,170,A)'], 30, 130, 0.42);
      speckle(ctx, w, h, rnd, 2600, ['#6f6a61', '#c9c2b5', '#55514b', '#d8d2c5', '#8d795f'], 0.4, 2.0, 0.35);
      // трещины
      ctx.strokeStyle = 'rgba(48,43,37,0.42)';
      for (let i = 0; i < 7; i++) {
        ctx.lineWidth = 0.7 + rnd() * 1.3;
        let x = rnd() * w, y = rnd() * h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let k = 0; k < 7; k++) {
          x += (rnd() - 0.5) * 90;
          y += 18 + rnd() * 44;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // тёмные швы
      ctx.strokeStyle = 'rgba(54,49,43,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(w, 4); ctx.moveTo(4, 0); ctx.lineTo(4, h); ctx.stroke();
      // рыжие потёки
      blotches(ctx, w, h, rnd, 16, ['rgba(172,110,52,A)', 'rgba(141,94,48,A)'], 20, 70, 0.25);
    }),
    { repeatX: 4, repeatY: 8 }
  );
}

/* ---------- Живописный бетонный откос: розовый, мятный, кремовый ---------- */
export function makeBankTexture() {
  return canvasTexture(
    makeCanvas(2048, 768, (ctx, w, h) => {
      const rnd = mulberry32(41);
      ctx.fillStyle = '#b7ad9d';
      ctx.fillRect(0, 0, w, h);

      // большие выцветшие заплаты краски
      const paints = ['rgba(217,166,157,', 'rgba(163,199,177,', 'rgba(224,210,183,', 'rgba(205,173,158,', 'rgba(183,203,186,'];
      for (let i = 0; i < 42; i++) {
        const col = paints[(rnd() * paints.length) | 0];
        const x = rnd() * w;
        const y = h * 0.1 + rnd() * h * 0.9;
        const rx = 130 + rnd() * 380;
        const ry = 55 + rnd() * 200;
        const g = ctx.createRadialGradient(x, y, 10, x, y, rx);
        g.addColorStop(0, col + (0.36 + rnd() * 0.3) + ')');
        g.addColorStop(0.65, col + 0.16 + ')');
        g.addColorStop(1, col + '0)');
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((rnd() - 0.5) * 0.35);
        ctx.scale(1, ry / rx);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // фактура бетона
      blotches(ctx, w, h, rnd, 70, ['rgba(84,78,68,A)', 'rgba(206,198,182,A)', 'rgba(100,92,80,A)'], 30, 150, 0.36);
      speckle(ctx, w, h, rnd, 7000, ['#6b6459', '#d8d0c1', '#4e4941', '#c7b9a0', '#877c6a'], 0.5, 2.6, 0.3);

      // горизонтальные следы опалубки
      for (let y = 46; y < h; y += 54) {
        ctx.strokeStyle = 'rgba(64,57,49,0.2)';
        ctx.lineWidth = 2 + rnd() * 2;
        ctx.beginPath();
        ctx.moveTo(0, y + (rnd() - 0.5) * 6);
        for (let x = 0; x <= w; x += 64) ctx.lineTo(x, y + (rnd() - 0.5) * 5);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(236,226,208,0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, y + 4); ctx.lineTo(w, y + 4); ctx.stroke();
      }

      // вертикальные швы
      for (const x of [0, 512, 1024, 1536, 2048]) {
        const g = ctx.createLinearGradient(x - 14, 0, x + 14, 0);
        g.addColorStop(0, 'rgba(50,44,38,0)');
        g.addColorStop(0.5, 'rgba(50,44,38,0.42)');
        g.addColorStop(1, 'rgba(50,44,38,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - 14, 0, 28, h);
      }

      // потёки и грязь у подножия (низ текстуры = низ откоса)
      const grime = ctx.createLinearGradient(0, h * 0.62, 0, h);
      grime.addColorStop(0, 'rgba(58,48,36,0)');
      grime.addColorStop(0.72, 'rgba(73,59,42,0.3)');
      grime.addColorStop(1, 'rgba(46,37,28,0.72)');
      ctx.fillStyle = grime;
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      blotches(ctx, w, h, rnd, 26, ['rgba(52,43,32,A)', 'rgba(131,81,45,A)'], 20, 90, 0.4);

      // дыры от стяжек
      for (let i = 0; i < 20; i++) {
        const x = 40 + rnd() * (w - 80), y = 80 + rnd() * (h * 0.55);
        ctx.fillStyle = 'rgba(38,33,28,0.75)';
        ctx.beginPath(); ctx.ellipse(x, y, 3 + rnd() * 3, 4 + rnd() * 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(130,85,55,0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + (rnd() - 0.5) * 6, y + 20 + rnd() * 45); ctx.stroke();
      }

      // трещины
      for (let i = 0; i < 16; i++) {
        ctx.strokeStyle = 'rgba(45,39,33,0.5)';
        ctx.lineWidth = 1 + rnd() * 1.4;
        let x = rnd() * w, y = rnd() * h * 0.75;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 9; k++) {
          x += (rnd() - 0.35) * 46;
          y += 8 + rnd() * 32;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // старые граффити-скетчи (блёклые)
      ctx.save();
      ctx.globalAlpha = 0.66;
      ctx.lineCap = 'round';
      const tag = (cx, cy, s, col1, col2) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.transform(1, -0.08, -0.2, 1, 0, 0);
        ctx.font = `italic 900 ${s}px Arial Black, Arial, sans-serif`;
        ctx.lineWidth = s * 0.1;
        ctx.strokeStyle = col1;
        ctx.strokeText('JACK', 0, 0);
        ctx.fillStyle = col2;
        ctx.fillText('JACK', 0, 0);
        ctx.restore();
      };
      tag(1220, 490, 128, '#2a2d3a', '#e58b8e');
      tag(1560, 590, 86, '#31453f', '#dfd1af');
      ctx.restore();

      // пара ярких пятен у стыка
      blotches(ctx, w, h, rnd, 20, ['rgba(192,81,66,A)', 'rgba(82,140,106,A)'], 10, 36, 0.3);
    }),
    { clamp: true, aniso: 16 }
  );
}

/* ---------- Асфальт / бетон парковки ---------- */
export function makeGroundTexture(seed = 13, base = '#8e8b85') {
  return canvasTexture(
    makeCanvas(512, 512, (ctx, w, h) => {
      const rnd = mulberry32(seed);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      blotches(ctx, w, h, rnd, 30, ['rgba(60,57,53,A)', 'rgba(174,168,155,A)', 'rgba(103,96,84,A)', 'rgba(80,74,66,A)'], 25, 130, 0.4);
      speckle(ctx, w, h, rnd, 3200, ['#56534e', '#b9b3a7', '#76726c', '#3e3c38', '#9d9280'], 0.4, 1.8, 0.35);
      ctx.strokeStyle = 'rgba(43,40,36,0.4)';
      for (let i = 0; i < 6; i++) {
        ctx.lineWidth = 0.8 + rnd();
        let x = rnd() * w, y = rnd() * h;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 70; y += (rnd() - 0.5) * 70; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    }),
    { repeatX: 8, repeatY: 8 }
  );
}

/* ---------- Земля/гравий для разгонной кромки ---------- */
export function makeGravelTexture() {
  return canvasTexture(
    makeCanvas(512, 512, (ctx, w, h) => {
      const rnd = mulberry32(99);
      ctx.fillStyle = '#817663';
      ctx.fillRect(0, 0, w, h);
      blotches(ctx, w, h, rnd, 24, ['rgba(95,80,58,A)', 'rgba(152,137,108,A)', 'rgba(67,64,45,A)', 'rgba(120,95,60,A)'], 20, 90, 0.45);
      speckle(ctx, w, h, rnd, 4200, ['#4f473a', '#b6a98e', '#6b5f4c', '#3f3a31', '#8b7350', '#c2b496'], 0.6, 3.2, 0.55);
      // листья
      for (let i = 0; i < 56; i++) {
        ctx.save();
        ctx.translate(rnd() * w, rnd() * h);
        ctx.rotate(rnd() * 6.28);
        ctx.fillStyle = ['#a25b2f', '#c48838', '#7c4a2a', '#7c7a3b', '#bb7c30'][(rnd() * 5) | 0];
        ctx.globalAlpha = 0.55 + rnd() * 0.35;
        ctx.beginPath(); ctx.ellipse(0, 0, 4 + rnd() * 5, 2 + rnd() * 2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }),
    { repeatX: 2, repeatY: 10 }
  );
}

/* ---------- Кирпичный фасад ---------- */
export function makeBrickTexture(seed = 5, tint = '#9a5341') {
  return canvasTexture(
    makeCanvas(512, 512, (ctx, w, h) => {
      const rnd = mulberry32(seed);
      ctx.fillStyle = '#c4b8a8';
      ctx.fillRect(0, 0, w, h);
      const bh = 16, bw = 42;
      for (let row = 0; row < h / bh; row++) {
        const off = row % 2 ? bw / 2 : 0;
        for (let x = -bw; x < w + bw; x += bw) {
          const c = new THREE.Color(tint);
          c.offsetHSL((rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.16);
          ctx.fillStyle = `#${c.getHexString()}`;
          ctx.fillRect(x + off + 1, row * bh + 1, bw - 2, bh - 2);
        }
      }
      blotches(ctx, w, h, rnd, 24, ['rgba(40,30,26,A)', 'rgba(210,180,150,A)', 'rgba(72,50,42,A)'], 25, 100, 0.35);
      speckle(ctx, w, h, rnd, 900, ['#4f352c', '#d3b6a0', '#6f4a3c'], 0.5, 2, 0.3);
    }),
    { repeatX: 3, repeatY: 3 }
  );
}

/* ---------- Сетка рабица (alpha) ---------- */
export function makeFenceTexture() {
  return canvasTexture(
    makeCanvas(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(92, 96, 98, 0.92)';
      ctx.lineWidth = 3;
      const step = 32;
      for (let i = -h; i < w + h; i += step) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i + h, 0); ctx.lineTo(i, h); ctx.stroke();
      }
      // ржавчина
      ctx.strokeStyle = 'rgba(128, 72, 40, 0.55)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 10; k++) {
        const x = Math.random() * w;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 40, 140); ctx.stroke();
      }
    }),
    { repeatX: 4, repeatY: 2 }
  );
}

/* ---------- Небо: равнопромежуточная панорама с облаками ---------- */
export function makeSkyTexture() {
  const canvas = makeCanvas(2048, 1024, (ctx, w, h) => {
    const rnd = mulberry32(2024);
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.52);
    sky.addColorStop(0, '#6e8fae');
    sky.addColorStop(0.35, '#9eb6ca');
    sky.addColorStop(0.72, '#d9dfe0');
    sky.addColorStop(1, '#f3efe4');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.52);
    const ground = ctx.createLinearGradient(0, h * 0.52, 0, h);
    ground.addColorStop(0, '#d4cdbf');
    ground.addColorStop(0.25, '#807a70');
    ground.addColorStop(1, '#57534e');
    ctx.fillStyle = ground;
    ctx.fillRect(0, h * 0.52, w, h * 0.48);

    // мягкие облака
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w;
      const y = h * 0.08 + rnd() * h * 0.4;
      const rx = 90 + rnd() * 300;
      const ry = 20 + rnd() * 70;
      const bright = rnd() > 0.35;
      const g = ctx.createRadialGradient(x, y, 2, x, y, rx);
      if (bright) {
        g.addColorStop(0, `rgba(255,252,244,${0.5 + rnd() * 0.35})`);
        g.addColorStop(0.55, 'rgba(247,242,232,0.25)');
        g.addColorStop(1, 'rgba(247,242,232,0)');
      } else {
        g.addColorStop(0, `rgba(112,124,138,${0.28 + rnd() * 0.25})`);
        g.addColorStop(1, 'rgba(112,124,138,0)');
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // яркая дымка у горизонта
    const haze = ctx.createLinearGradient(0, h * 0.36, 0, h * 0.58);
    haze.addColorStop(0, 'rgba(255,249,235,0)');
    haze.addColorStop(0.55, 'rgba(255,249,235,0.78)');
    haze.addColorStop(1, 'rgba(255,249,235,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, h * 0.36, w, h * 0.24);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ---------- Вывеска магазина ---------- */
export function makeSignTexture(text, bg = '#e9e2d2', fg = '#8e2d25') {
  return canvasTexture(
    makeCanvas(512, 128, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = fg;
      ctx.font = '900 66px Arial Black, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2 + 4);
    }),
    { clamp: true }
  );
}

/* ---------- Доски кикера ---------- */
export function makeWoodTexture() {
  return canvasTexture(
    makeCanvas(512, 512, (ctx, w, h) => {
      const rnd = mulberry32(303);
      ctx.fillStyle = '#7e5a3a';
      ctx.fillRect(0, 0, w, h);
      const planks = 8;
      const pw = w / planks;
      for (let i = 0; i < planks; i++) {
        const c = new THREE.Color('#8a643f');
        c.offsetHSL((rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.12);
        ctx.fillStyle = `#${c.getHexString()}`;
        ctx.fillRect(i * pw + 1.5, 0, pw - 3, h);
        ctx.strokeStyle = 'rgba(40,25,14,0.35)';
        ctx.lineWidth = 1.4;
        for (let k = 0; k < 8; k++) {
          const x = i * pw + 5 + rnd() * (pw - 10);
          ctx.beginPath(); ctx.moveTo(x, 0);
          ctx.bezierCurveTo(x + (rnd() - 0.5) * 8, h * 0.3, x + (rnd() - 0.5) * 8, h * 0.7, x, h);
          ctx.stroke();
        }
      }
      // грязь и потёртости
      blotches(ctx, w, h, rnd, 22, ['rgba(35,24,15,A)', 'rgba(160,128,92,A)', 'rgba(60,45,30,A)'], 18, 80, 0.4);
      speckle(ctx, w, h, rnd, 900, ['#3b2c1e', '#ad8d66', '#5f4832'], 0.5, 2.2, 0.35);
    }),
    { repeatX: 1, repeatY: 6 }
  );
}

/* ---------- Ржавый потёк на бетоне ---------- */
export function makeStainTexture() {
  return canvasTexture(
    makeCanvas(256, 1024, (ctx, w, h) => {
      const rnd = mulberry32(61);
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) {
        const y = (i / 46) * h;
        const g = ctx.createRadialGradient(w / 2 + (rnd() - 0.5) * 90, y, 2, w / 2, y, 80 + rnd() * 40);
        g.addColorStop(0, `rgba(168,96,38,${0.12 + rnd() * 0.2})`);
        g.addColorStop(1, 'rgba(168,96,38,0)');
        ctx.save();
        ctx.translate(w / 2 + (rnd() - 0.5) * 70, y);
        ctx.scale(1, 0.35);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, 110, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }),
    { clamp: true }
  );
}

/* ---------- Трафаретная стрелка на кикере ---------- */
export function makeArrowDecalTexture() {
  return canvasTexture(
    makeCanvas(256, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(244,238,225,0.82)';
      ctx.beginPath();
      ctx.moveTo(w * 0.5, 30);
      ctx.lineTo(w * 0.9, h * 0.42);
      ctx.lineTo(w * 0.64, h * 0.42);
      ctx.lineTo(w * 0.64, h * 0.94);
      ctx.lineTo(w * 0.36, h * 0.94);
      ctx.lineTo(w * 0.36, h * 0.42);
      ctx.lineTo(w * 0.1, h * 0.42);
      ctx.closePath();
      ctx.fill();
      // потёртости
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 70; i++) {
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 9, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
    { clamp: true }
  );
}

/* ---------- Табличка-указатель на парковке ---------- */
export function makeParkingSignTexture() {
  return canvasTexture(
    makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#1563c9';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f2f2ee';
      ctx.lineWidth = 10;
      ctx.strokeRect(9, 9, w - 18, h - 18);
      ctx.fillStyle = '#fff';
      ctx.font = '900 150px Arial Black, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P', w / 2, h / 2 + 8);
    }),
    { clamp: true }
  );
}
