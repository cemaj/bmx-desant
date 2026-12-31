import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* =====================================================================
   Пост-обработка: «рыбий глаз» GoPro, хроматика, виньетка, зерно,
   лёгкий грейд и мягкий bloom.
   ===================================================================== */

const GoProShader = {
  name: 'GoProShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uFisheye: { value: 0.06 },
    uChroma: { value: 0.2 },
    uVignette: { value: 0.35 },
    uGrain: { value: 0.05 },
    uAspect: { value: 16 / 9 },
    uWarmth: { value: 0.0 },
    uContrast: { value: 1.04 },
    uSaturation: { value: 1.02 },
    uShadowTint: { value: new THREE.Color(0.03, 0.05, 0.07) },
    uHighlightTint: { value: new THREE.Color(0.05, 0.025, -0.01) },
    uFlash: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uFisheye;
    uniform float uChroma;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uAspect;
    uniform float uWarmth;
    uniform float uContrast;
    uniform float uSaturation;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uFlash;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec2 barrelUV(vec2 uv, float k, float aspect) {
      vec2 p = uv - 0.5;
      p.x *= aspect;
      float r2 = dot(p, p);
      float rmax2 = 0.25 * (aspect * aspect + 1.0);
      float f = (1.0 + k * r2) / (1.0 + k * rmax2);
      p *= f;
      p.x /= aspect;
      return p + 0.5;
    }

    vec3 sampleRGB(vec2 uv, vec2 p, float ca) {
      // хроматическая аберрация: R и B расходятся к краям
      vec2 pR = p * (1.0 + ca);
      vec2 pB = p * (1.0 - ca);
      vec2 uvR = vec2(pR.x / uAspect + 0.5, pR.y + 0.5);
      vec2 uvB = vec2(pB.x / uAspect + 0.5, pB.y + 0.5);
      float r = texture2D(tDiffuse, clamp(uvR, 0.001, 0.999)).r;
      float g = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).g;
      float b = texture2D(tDiffuse, clamp(uvB, 0.001, 0.999)).b;
      return vec3(r, g, b);
    }

    void main() {
      vec2 uv = vUv;
      float k = uFisheye;

      // координаты с учётом соотношения сторон
      vec2 p0 = uv - 0.5;
      p0.x *= uAspect;
      float r2 = dot(p0, p0);
      float rmax2 = 0.25 * (uAspect * uAspect + 1.0);
      float f = (1.0 + k * r2) / (1.0 + k * rmax2);
      vec2 p = p0 * f;
      vec2 duv = vec2(p.x / uAspect + 0.5, p.y + 0.5);

      float edge = sqrt(r2 / rmax2);
      float ca = uChroma * 0.012 * (0.15 + edge * edge * 2.2);
      vec3 col = sampleRGB(duv, p, ca);

      // лёгкое размытие выборки у самых краёв (как у широкоугольной оптики)
      float blurW = smoothstep(0.72, 1.0, edge) * (0.25 + 0.75 * k);
      if (blurW > 0.01) {
        vec2 texel = 1.0 / vec2(1024.0, 640.0);
        vec3 acc = col;
        acc += texture2D(tDiffuse, clamp(duv + vec2(texel.x, 0.0), 0.001, 0.999)).rgb;
        acc += texture2D(tDiffuse, clamp(duv + vec2(-texel.x, 0.0), 0.001, 0.999)).rgb;
        acc += texture2D(tDiffuse, clamp(duv + vec2(0.0, texel.y), 0.001, 0.999)).rgb;
        acc += texture2D(tDiffuse, clamp(duv + vec2(0.0, -texel.y), 0.001, 0.999)).rgb;
        col = mix(col, acc * 0.2, blurW);
      }

      // виньетка
      float vig = smoothstep(1.08, 0.34, edge);
      col *= mix(1.0, vig, uVignette);

      // грейд
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;
      col += uShadowTint * (1.0 - smoothstep(0.0, 0.45, luma));
      col += uHighlightTint * smoothstep(0.45, 1.0, luma);
      col.r += uWarmth * 0.05;
      col.b -= uWarmth * 0.04;

      // зерно
      float g = hash12(uv * vec2(1920.0, 1080.0) + fract(uTime * 7.13) * 91.7) - 0.5;
      col += g * uGrain * (1.0 - luma * 0.55);

      // вспышка
      col = mix(col, vec3(1.0, 0.97, 0.9), clamp(uFlash, 0.0, 1.0));

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export function createPost(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const isWebGL2 = renderer.capabilities.isWebGL2;
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    samples: isWebGL2 ? 4 : 0,
  });
  const composer = new EffectComposer(renderer, rt);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.24, 0.6, 0.9);
  composer.addPass(bloom);

  const gopro = new ShaderPass(GoProShader);
  gopro.uniforms.uAspect.value = size.x / Math.max(1, size.y);
  composer.addPass(gopro);

  const output = new OutputPass();
  composer.addPass(output);

  const state = {
    fisheye: 0.06,
    chroma: 0.2,
    vignette: 0.35,
    grain: 0.05,
    warmth: 0.0,
    contrast: 1.04,
    saturation: 1.02,
    flash: 0,
  };
  const target = { ...state };
  const uniform = gopro.uniforms;

  return {
    composer,
    bloom,
    gopro,
    uniforms: uniform,
    setTarget(partial, instant = false) {
      Object.assign(target, partial);
      if (instant) {
        Object.assign(state, partial);
        this.applyUniforms(0, true);
      }
    },
    applyUniforms(time, force = false) {
      if (force) {
        state.fisheye = target.fisheye;
        state.chroma = target.chroma;
        state.vignette = target.vignette;
        state.grain = target.grain;
        state.warmth = target.warmth;
        state.contrast = target.contrast;
        state.saturation = target.saturation;
        state.flash = target.flash;
      }
      uniform.uTime.value = time;
      uniform.uFisheye.value = state.fisheye;
      uniform.uChroma.value = state.chroma;
      uniform.uVignette.value = state.vignette;
      uniform.uGrain.value = state.grain;
      uniform.uWarmth.value = state.warmth;
      uniform.uContrast.value = state.contrast;
      uniform.uSaturation.value = state.saturation;
      uniform.uFlash.value = state.flash;
    },
    update(dt, time) {
      // плавное сглаживание параметров
      const k = 1 - Math.exp(-dt * 6);
      for (const key of Object.keys(state)) {
        if (key === 'flash') {
          state.flash = target.flash > state.flash ? target.flash : state.flash + (target.flash - state.flash) * Math.min(1, dt * 9);
        } else {
          state[key] += (target[key] - state[key]) * k;
        }
      }
      // затухание вспышки, если её не сбрасывают вручную
      if (target.flash > 0) target.flash = Math.max(0, target.flash - dt * 3.2);
      this.applyUniforms(time);
    },
    setSize(w, h) {
      composer.setSize(w, h);
      bloom.setSize(w, h);
      uniform.uAspect.value = w / Math.max(1, h);
    },
    render(dt) {
      composer.render(dt);
    },
  };
}
