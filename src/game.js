import * as THREE from 'three';
import { createWorld } from './world.js';
import { createSeanRig, createGuyRig, createBoombox, createBottle, createCan } from './characters.js';
import { Rider, surfaceHeight, STORY } from './rider.js';
import { AudioManager } from './audio.js';
import { createPost } from './post.js';
import { Cutscene, CUTSCENE_DURATION, SPEAKERS } from './cutscene.js';
import { CAMERA_SLOTS, TARGET, FREE_START } from './config.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeInOut = (t) => t * t * (3 - 2 * t);
const pad2 = (n) => String(n).padStart(2, '0');

const POST = {
  menu: { fisheye: 0.055, chroma: 0.16, vignette: 0.36, grain: 0.045, warmth: 0.16, contrast: 1.035, saturation: 1.03 },
  ride: { fisheye: 0.09, chroma: 0.22, vignette: 0.34, grain: 0.05, warmth: 0.12, contrast: 1.045, saturation: 1.04 },
  gopro: { fisheye: 0.5, chroma: 0.8, vignette: 0.52, grain: 0.095, warmth: 0.04, contrast: 1.05, saturation: 1.02 },
  impact: { fisheye: 0.26, chroma: 0.7, vignette: 0.46, grain: 0.07, warmth: 0.08, contrast: 1.06, saturation: 1.05 },
  // Слоу-мо десанта: GoPro у земли, как в катсцене
  slowmo: { fisheye: 0.46, chroma: 0.82, vignette: 0.5, grain: 0.085, warmth: 0.05, contrast: 1.055, saturation: 1.04 },
  free: { fisheye: 0.1, chroma: 0.22, vignette: 0.34, grain: 0.05, warmth: 0.14, contrast: 1.04, saturation: 1.045 },
};

const INTRO_LINE_1 = { from: 0.5, to: 3.0, who: 'sean', en: 'I like your music, man.', ru: 'Мне нравится твоя музыка, мужик.' };
const INTRO_LINE_2 = { from: 3.15, to: 6.25, who: 'guy', en: 'Oh, she plays beautiful.', ru: 'Ох, как же она красиво играет.' };
const INTRO_DURATION = 6.55;

export class Game {
  constructor() {
    this.dom = {
      viewport: $('viewport'),
      hud: $('hud'), modeLabel: $('mode-label'),
      objectiveTitle: $('objective-title'), objectiveSub: $('objective-sub'),
      speedValue: $('speed-value'), speedFill: $('speed-fill'),
      prompt: $('prompt'), promptKey: $('prompt').querySelector('.key'), promptText: $('prompt-text'),
      toast: $('toast'),
      btnSound: $('btn-sound'), btnPause: $('btn-pause'),
      subtitleLayer: $('subtitle-layer'), subSpeaker: $('sub-speaker'), subEn: $('sub-en'), subRu: $('sub-ru'),
      skipBtn: $('btn-skip'),
      tcLeft: $('tc-steer-left'), tcRight: $('tc-steer-right'),
      tcGas: $('tc-gas'), tcBrake: $('tc-brake'), tcJump: $('tc-jump'),
      menu: $('menu'), btnPlay: $('btn-play'), btnFree: $('btn-free'), freeLock: $('free-lock'), btnAbout: $('btn-about'),
      pause: $('pause'), btnResume: $('btn-resume'), btnRestart: $('btn-restart'), btnToMenu: $('btn-to-menu'),
      finale: $('finale'), finaleEyebrow: $('finale-eyebrow'), finaleTitle: $('finale-title'), finaleRank: $('finale-rank'),
      statScore: $('stat-score'), statSpeed: $('stat-speed'), statBest: $('stat-best'),
      btnAgain: $('btn-again'), btnAfterFree: $('btn-after-free'), btnFinaleMenu: $('btn-finale-menu'),
      about: $('about'), btnAboutClose: $('btn-about-close'), btnAboutOk: $('btn-about-ok'),
      loading: $('loading'), loaderFill: $('loader-fill'), loaderText: $('loader-text'),
      fade: $('fade'), flash: $('flash'),
    };

    /* ---------- Тач-устройство: экранные кнопки + тап по экрану как ПРОБЕЛ ---------- */
    this.isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints || 0) > 0;
    // На телефонах ниже кап разрешения рендера: bloom и тени там заметно дороже
    this.dprCap = this.isTouch ? 1.3 : 1.6;
    if (this.isTouch) document.body.classList.add('touch');

    /* ---------- Рендерер ---------- */
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.dprCap));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.dom.viewport.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.06, 420);

    /* ---------- Мир и персонажи ---------- */
    this.world = createWorld(this.scene);
    this.obstacles = this.world.obstacles;

    this.seanRig = createSeanRig();
    this.scene.add(this.seanRig.root);
    this.guyRig = createGuyRig();
    this.scene.add(this.guyRig.root);

    // Бумбокс, бутылка и банка у лежащего
    const boombox = createBoombox();
    boombox.position.set(1.42, 0.15, 2.95);
    boombox.rotation.y = 0.5;
    this.scene.add(boombox);
    this.boombox = boombox;
    const bottle = createBottle();
    bottle.position.set(2.02, 0, 2.5);
    bottle.rotation.y = 0.4;
    this.scene.add(bottle);
    const can = createCan();
    can.position.set(2.3, 0.02, 2.72);
    this.scene.add(can);

    // Мягкий контактный «затемнитель» под лежащим, бумбоксом и бутылкой
    const blobTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, 'rgba(0,0,0,0.55)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.28)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    for (const [x, z, sx, sz] of [[2.05, 2.15, 2.6, 1.7], [1.42, 2.95, 1.0, 0.7], [2.02, 2.5, 0.45, 0.45], [2.3, 2.72, 0.35, 0.35]]) {
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.7 }));
      blob.rotation.x = -Math.PI / 2;
      blob.rotation.z = 0.3;
      blob.position.set(x, 0.021, z);
      blob.renderOrder = 1;
      this.scene.add(blob);
    }

    this.rider = new Rider(this.seanRig, (name, data) => this.onRiderEvent(name, data));
    this.cutscene = new Cutscene(this.seanRig, this.guyRig);
    this.audio = new AudioManager();
    this.audio.setMuted(this.audio.muted);
    this.audio.cutsceneEndedHandler = () => {
      if (this.state === 'cutscene' && this.cutscene.active) this.finishCutscene(false);
    };

    /* ---------- Пост-обработка ---------- */
    this.post = createPost(renderer, this.scene, this.camera);
    this.post.setTarget({ ...POST.menu, flash: 0 }, true);

    /* ---------- Состояние игры ---------- */
    const savedBest = parseInt(localStorage.getItem('bmx-desant-best') || '0', 10);
    this.best = Number.isFinite(savedBest) ? savedBest : 0;
    this.unlocked = localStorage.getItem('bmx-desant-free') === '1';
    this.state = 'loading';
    this.storyPhase = 'intro';
    this.aboutOpen = false;
    this.paused = false;
    this.busy = false;
    this.time = 0;
    this.timeScale = 1;
    this.slowmo = 0;
    this.impactT = 0;
    this.impactDuration = 1.25;
    // Слоу-мо десанта: 'flight' — полёт в замедлении к голове, 'hit' — удар и отлёт
    this.slowmoStage = '';
    this.slowmoT = 0;
    this.slowmoScale = 0.26;
    this.slowmoFlightReal = 2.0;
    this.slowmoEnding = false;
    this.shake = 0;
    this.take = 0;
    this.introT = 0;
    this.introFlags = { l1: false, l2: false };
    this.result = { score: 0, speed: 58, rank: '' };
    this.lastSubKey = '';
    this.guyReaction = 0;
    this.cutsceneEnding = false;
    this.lastTime = 0;
    this.raf = 0;

    // Камера-сглаживание
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camFov = 55;
    this.camRoll = 0;
    this.camInit = false;
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();
    this._targetPoint = new THREE.Vector3(TARGET.x, TARGET.headY + 0.25, TARGET.z);

    // Ввод
    this.keys = new Set();
    this.jumpQueued = false;
    this.promptAction = '';
    this._timers = [];
    this._toastTimer = 0;

    // Чувак изначально лежит
    this.guyRig.setPose('lie', true);
    this.guyRig.root.rotation.set(0, this.guyRig.current.yaw, 0);

    this.bindUI();
    this.bindInput();
    window.addEventListener('resize', () => this.onResize());
    this.onResize();
  }

  /* ===================== Загрузка ===================== */
  async boot() {
    const setLoader = (pct, text) => {
      this.dom.loaderFill.style.width = `${pct}%`;
      if (text) this.dom.loaderText.textContent = text;
    };
    setLoader(30, 'Замешиваем бетон…');
    await new Promise((r) => requestAnimationFrame(() => r()));
    setLoader(55, 'Ставим кассету в бумбокс…');
    const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    await Promise.race([Promise.all([this.audio.preload(), fonts]), new Promise((r) => setTimeout(r, 3800))]);
    setLoader(90, 'Наклеиваем трафареты…');
    await new Promise((r) => setTimeout(r, 120));
    // Прогреваем шейдеры одним кадром
    this.enterMenu(true);
    this.post.update(0.016, 0);
    this.renderer.compile(this.scene, this.camera);
    setLoader(100, 'Готово');
    await new Promise((r) => setTimeout(r, 220));
    this.dom.loading.classList.add('hidden');
    this.dom.menu.classList.remove('hidden');
    this.lastTime = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  /* ===================== UI ===================== */
  bindUI() {
    const d = this.dom;
    const click = (el, fn) => el.addEventListener('click', (e) => { e.preventDefault(); this.audio.unlock(); fn(e); });
    click(d.btnPlay, () => this.startStory());
    click(d.btnFree, () => { if (this.unlocked) this.startFree(); });
    click(d.btnAbout, () => this.openAbout());
    click(d.btnAboutClose, () => this.closeAbout());
    click(d.btnAboutOk, () => this.closeAbout());
    click(d.btnSound, () => this.toggleSound());
    click(d.btnPause, () => this.togglePause());
    click(d.btnResume, () => this.togglePause());
    click(d.btnRestart, () => { this.unpause(); this.startStory(); });
    click(d.btnToMenu, () => { this.unpause(); this.transition(() => this.enterMenu(false)); });
    click(d.btnAgain, () => this.startStory());
    click(d.btnAfterFree, () => this.startFree());
    click(d.btnFinaleMenu, () => this.transition(() => this.enterMenu(false)));
    click(d.skipBtn || $('btn-skip'), () => this.requestSkip());
    // клик по фону About закрывает панель
    d.about.addEventListener('click', (e) => { if (e.target === d.about) this.closeAbout(); });
  }

  bindInput() {
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && (this.state === 'story' || this.state === 'free') && !this.paused) this.togglePause();
    });
    this.bindTouchControls();
  }

  /* Экранное управление (телефоны/планшеты). Кнопки «нажимают» те же коды,
     что и клавиатура, тап по экрану работает как ПРОБЕЛ. */
  bindTouchControls() {
    const hold = (el, code) => {
      const press = (e) => {
        e.preventDefault();
        this.audio.unlock();
        try { el.setPointerCapture(e.pointerId); } catch { /* синтетический тап без активного пойнтера */ }
        el.classList.add('held');
        if (code) this.keys.add(code);
        else this.touchAction();
      };
      const release = () => {
        el.classList.remove('held');
        if (code) this.keys.delete(code);
      };
      el.addEventListener('pointerdown', press);
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
    };
    hold(this.dom.tcLeft, 'KeyA');
    hold(this.dom.tcRight, 'KeyD');
    hold(this.dom.tcGas, 'KeyW');
    hold(this.dom.tcBrake, 'KeyS');
    hold(this.dom.tcJump, null);

    // Тап по экрану = ПРОБЕЛ (прыжок/десант); клики мышью на десктопе не считаются
    this.dom.viewport.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      this.audio.unlock();
      this.touchAction();
    });

    // Тап по подсказке: «ЕЩЁ ДУБЛЬ» перезапускает дубль, «ДЕСАНТ!» — прыжок
    this.dom.prompt.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      this.audio.unlock();
      if (this.promptAction === 'restart') {
        if (!this.busy && !this.paused) this.startStory();
      } else {
        this.touchAction();
      }
    });

    // Долгий тап по кнопкам не должен открывать контекстное меню
    document.getElementById('touch-controls').addEventListener('contextmenu', (e) => e.preventDefault());
  }

  touchAction() {
    if (this.busy || this.paused) return;
    if ((this.state === 'story' && this.storyPhase === 'ride') || this.state === 'free') {
      this.jumpQueued = true;
    }
  }

  onKeyDown(e) {
    const code = e.code;
    const active = document.activeElement;
    const onButton = active && active.tagName === 'BUTTON';
    const inMenuLike = this.state === 'menu' || this.state === 'finale' || this.aboutOpen || this.paused;
    const isSpace = code === 'Space' || code === 'Enter';

    // На кнопках в меню/панелях не мешаем нативной активации
    if (inMenuLike && onButton && isSpace && this.aboutOpen) return;
    if (code === 'Space' || code.startsWith('Arrow')) {
      if (!(inMenuLike && onButton)) e.preventDefault();
    }

    if (e.repeat) {
      if (this.state === 'cutscene' || this.state === 'story') e.preventDefault();
      return;
    }
    this.keys.add(code);

    if (code === 'Space') {
      if (this.state === 'story' && this.storyPhase === 'intro') { this.requestSkip(); return; }
      if (this.state === 'cutscene') { this.requestSkip(); return; }
      if ((this.state === 'story' && this.storyPhase === 'ride') || this.state === 'free') {
        if (!this.paused && !this.busy) this.jumpQueued = true;
      }
      return;
    }
    if (code === 'Enter') {
      if (this.aboutOpen) { this.closeAbout(); return; }
      if (this.state === 'cutscene') { this.requestSkip(); return; }
      if (this.state === 'story' && this.storyPhase === 'intro' && !this.paused) { this.requestSkip(); return; }
      if (onButton) return;
      if (this.state === 'menu') this.startStory();
      else if (this.state === 'finale') this.startStory();
      else if (this.paused) this.togglePause();
      return;
    }
    if (code === 'Escape') {
      if (this.aboutOpen) { this.closeAbout(); return; }
      if (this.state === 'cutscene') { this.requestSkip(); return; }
      if (this.state === 'story' && this.storyPhase === 'intro' && !this.paused) { this.requestSkip(); return; }
      if (this.state === 'story' || this.state === 'free') this.togglePause();
      return;
    }
    if (code === 'KeyM') { this.audio.unlock(); this.toggleSound(); return; }
    if (code === 'KeyR') {
      if (this.paused) return;
      if (this.state === 'finale') { this.startStory(); return; }
      if (this.state === 'free') { this.startStory(); return; }
      if (this.state === 'story' && this.storyPhase === 'ride' && !this.busy) { this.startStory(); return; }
    }
  }

  toggleSound() {
    const muted = this.audio.toggleMute();
    this.dom.btnSound.classList.toggle('off', muted);
    this.dom.btnSound.textContent = muted ? '✕' : '♪';
    this.dom.btnSound.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }

  openAbout() {
    this.aboutOpen = true;
    this.dom.about.classList.remove('hidden');
    this.audio.unlock();
  }

  closeAbout() {
    this.aboutOpen = false;
    this.dom.about.classList.add('hidden');
  }

  requestSkip() {
    if (this.busy || this.paused) return;
    if (this.state === 'cutscene') { this.skipCutscene(); return; }
    if (this.state === 'story' && this.storyPhase === 'intro') this.skipIntro();
  }

  togglePause() {
    if (this.state !== 'story' && this.state !== 'free') return;
    if (this.busy) return;
    if (this.paused) {
      this.unpause();
      return;
    }
    this.paused = true;
    this.keys.clear();
    this.audio.pauseAll();
    this.dom.pause.classList.remove('hidden');
  }

  unpause() {
    if (!this.paused) return;
    this.paused = false;
    this.dom.pause.classList.add('hidden');
    this.audio.resumeAll();
  }

  showToast(html, { bad = false, time = 2000 } = {}) {
    const t = this.dom.toast;
    t.innerHTML = html;
    t.classList.remove('hidden', 'pop', 'bad');
    void t.offsetWidth;
    t.classList.add('pop');
    if (bad) t.classList.add('bad');
    clearTimeout(this._toastHide);
    this._toastHide = setTimeout(() => { t.classList.add('hidden'); }, time);
  }

  showPrompt(text, { key, urgent = false, action = '' } = {}) {
    // На тач-устройствах вместо «ПРОБЕЛ»/«R» пишем «ТАП» — подсказку можно тапнуть
    this.dom.promptKey.textContent = key || (this.isTouch ? 'ТАП' : 'ПРОБЕЛ');
    this.dom.promptText.textContent = text;
    this.dom.prompt.classList.remove('hidden');
    this.dom.prompt.classList.toggle('impact', urgent);
    this.promptAction = action;
  }

  hidePrompt() {
    this.dom.prompt.classList.add('hidden');
    this.dom.prompt.classList.remove('impact');
    this.promptAction = '';
  }

  showSubtitle(sub) {
    const layer = this.dom.subtitleLayer;
    if (!sub) {
      if (this.lastSubKey !== '') {
        this.lastSubKey = '';
        layer.classList.add('hidden');
      }
      return;
    }
    const key = `${sub.from}|${sub.en}`;
    if (key === this.lastSubKey) return;
    this.lastSubKey = key;
    this.dom.subSpeaker.textContent = SPEAKERS[sub.who] || '';
    this.dom.subEn.textContent = sub.en;
    this.dom.subRu.textContent = sub.ru;
    layer.classList.remove('hidden');
    layer.classList.toggle('radio', sub.who === 'guy' && false);
  }

  hideSubtitle() { this.showSubtitle(null); }

  /* ===================== Переходы ===================== */
  after(delay, fn) {
    this._timers.push({ t: delay, fn });
  }

  transition(fn) {
    if (this.busy) return false;
    this.busy = true;
    this.dom.fade.classList.add('on');
    this.after(0.34, () => {
      fn();
      this.after(0.14, () => {
        this.dom.fade.classList.remove('on');
        this.busy = false;
      });
    });
    return true;
  }

  hideAllOverlays() {
    const d = this.dom;
    d.menu.classList.add('hidden');
    d.finale.classList.add('hidden');
    d.pause.classList.add('hidden');
    d.about.classList.add('hidden');
    this.aboutOpen = false;
  }

  resetProps() {
    this.boombox.position.set(1.42, 0.15, 2.95);
    this.boombox.rotation.set(0, 0.5, 0);
    this.boombox.visible = true;
  }

  /* ---------- Меню ---------- */
  enterMenu(instant = false) {
    const d = this.dom;
    this.state = 'menu';
    this.paused = false;
    this._resetSlowmo();
    this.shake = 0;
    this.cutsceneEnding = false;
    this.sendAwayTimers();
    this.audio.stopCutscene();
    this.audio._endLine();
    this.audio.stopMusic();
    d.pause.classList.add('hidden');
    d.finale.classList.add('hidden');
    d.about.classList.add('hidden');
    this.aboutOpen = false;
    d.menu.classList.remove('hidden');
    d.hud.classList.add('hidden');
    d.skipBtn.classList.add('hidden');
    this.hidePrompt();
    this.hideSubtitle();
    document.body.classList.remove('riding', 'gopro', 'cinema');
    d.btnFree.disabled = !this.unlocked;
    d.freeLock.textContent = this.unlocked ? '' : 'откроется после дубля';
    d.btnFree.querySelector('span').textContent = this.unlocked ? 'Свободный заезд' : 'Свободный заезд';
    this.guyRig.setPose('lie', true);
    this.guyRig.root.rotation.set(0, this.guyRig.current.yaw, 0);
    this.guyRig.root.position.set(this.guyRig.current.x, this.guyRig.current.y, this.guyRig.current.z);
    this.rider.resetStory();
    this.rider.rig.setRidePose();
    this.post.setTarget({ ...POST.menu, flash: 0 }, instant);
    this.camInit = false;
    this.jumpQueued = false;
    this.lastSubKey = '';
  }

  sendAwayTimers() {
    // используется при принудительном возврате в меню
    this._forceTimersClean = true;
  }

  /* ---------- Сюжетный заезд ---------- */
  startStory() {
    if (this.busy) return;
    if (this.paused) this.unpause();
    if (this.state === 'story' && this.storyPhase === 'intro') return;
    this.transition(() => this._enterIntro());
  }

  _enterIntro() {
    const d = this.dom;
    this.state = 'story';
    this.storyPhase = 'intro';
    this.introT = 0;
    this.introFlags = { l1: false, l2: false };
    this.take += 1;
    this.paused = false;
    this._resetSlowmo();
    this.cutsceneEnding = false;
    this.hideAllOverlays();
    d.hud.classList.add('hidden');
    d.finale.classList.add('hidden');
    d.skipBtn.classList.remove('hidden');
    this.hidePrompt();
    this.hideSubtitle();
    document.body.classList.remove('riding');
    document.body.classList.add('cinema', 'gopro');
    this.audio.unlock();
    this.audio.stopCutscene();
    this.audio._endLine();
    this.audio.startMusic(true);
    this.audio.setProximity(0.55);
    this.guyRig.setPose('lie', true);
    this.rider.resetStory();
    this.rider.rig.setRidePose();
    this.jumpQueued = false;
    this.camInit = false;
    this.post.setTarget({ ...POST.gopro, flash: 0 });
    this.shake = 0;
    this.audio.sfx('camera');
  }

  skipIntro() {
    if (this.state !== 'story' || this.storyPhase !== 'intro' || this.busy) return;
    this._beginRide();
  }

  _beginRide() {
    const d = this.dom;
    this.storyPhase = 'ride';
    this.audio._endLine();
    this.hideSubtitle();
    d.skipBtn.classList.add('hidden');
    document.body.classList.remove('gopro', 'cinema');
    document.body.classList.add('riding');
    d.hud.classList.remove('hidden');
    d.modeLabel.textContent = `ДУБЛЬ ${pad2(this.take)} · СЮЖЕТ`;
    d.objectiveTitle.textContent = 'Приземлись на лежащего чувака';
    d.objectiveSub.textContent = this.isTouch
      ? 'Разгонись по кромке (держи ГАЗ) и тапни по экрану в полёте — Шон спикирует точно в голову'
      : 'Разгонись по кромке и жми ПРОБЕЛ в полёте — Шон спикирует точно в голову';
    this.hidePrompt();
    this.showToast(`ДУБЛЬ ${pad2(this.take)}`, { content: '', time: 1600 });
    d.toast.innerHTML = `ДУБЛЬ ${pad2(this.take)}<small>${this.isTouch ? 'ДЕРЖИ ГАЗ ▲' : 'ЖМИ W — РАЗГОН'}</small>`;
    this.dom.tcJump.textContent = 'ДЕСАНТ';
    this.rider.mode = 'story';
    this.rider.storyState = 'rail';
    this.slamZ = undefined;
    this.jumpQueued = false;
    this._resetSlowmo();
    this.camInit = false;
    this.post.setTarget({ ...POST.ride });
    this.audio.sfx('uiBig');
  }

  _enterCutscene() {
    const d = this.dom;
    this.state = 'cutscene';
    this.storyPhase = 'cutscene';
    this._resetSlowmo();
    this.cutsceneEnding = false;
    d.hud.classList.add('hidden');
    this.hidePrompt();
    document.body.classList.remove('riding');
    document.body.classList.add('cinema', 'gopro');
    d.skipBtn.classList.remove('hidden');
    d.subtitleLayer.classList.remove('hidden');
    this.lastSubKey = '';
    this.audio.stopMusic();
    this.audio._endLine();
    this.audio.startCutscene();
    this.cutscene.start();
    this.post.setTarget({ ...POST.gopro, flash: 0 });
    this.shake = 0.3;
  }

  finishCutscene() {
    if (this.cutsceneEnding || this.state !== 'cutscene') return;
    this.cutsceneEnding = true;
    this.cutscene.stop();
    this.audio.stopCutscene();
    this.hideSubtitle();
    this.dom.skipBtn.classList.add('hidden');
    // Аудио катсцены могло закончиться чуть раньше — досматриваем в тишине
    if (this.cutscene.t < CUTSCENE_DURATION - 0.35) this.cutscene.t = CUTSCENE_DURATION - 0.35;
    const wait = Math.max(0.05, CUTSCENE_DURATION - this.cutscene.t);
    this.after(wait, () => {
      if (this.state !== 'cutscene') return;
      this.busy = false;
      this.transition(() => this._enterFinale());
    });
  }

  skipCutscene() {
    if (this.state !== 'cutscene' || this.busy || this.cutsceneEnding) return;
    this.finishCutscene(true);
  }

  _enterFinale() {
    const d = this.dom;
    this.state = 'finale';
    this.cutsceneEnding = false;
    this.paused = false;
    this._resetSlowmo();
    this.sendAwayTimers();
    this.audio.stopCutscene();
    this.hideSubtitle();
    d.skipBtn.classList.add('hidden');
    d.hud.classList.add('hidden');
    this.hidePrompt();
    document.body.classList.remove('riding', 'gopro', 'cinema');
    this.hideAllOverlays();
    this.guyRig.setPose('lie', true);
    d.finaleEyebrow.textContent = `ДУБЛЬ ${pad2(this.take)} СНЯТ`;
    d.finaleTitle.textContent = 'СНЯТО!';
    d.finaleRank.textContent = this.result.rank || 'ДЕСАНТ ЗАСЧИТАН';
    d.statScore.textContent = String(this.result.score);
    d.statSpeed.textContent = `${this.result.speed} км/ч`;
    d.statBest.textContent = String(this.best);
    d.finale.classList.remove('hidden');
    this.audio.unlock();
    this.audio.startMusic(true);
    this.audio.setProximity(0.62);
    this.post.setTarget({ ...POST.menu, flash: 0 });
    this.camInit = false;
  }

  /* ---------- Свободный заезд ---------- */
  startFree() {
    if (this.busy || !this.unlocked) return;
    if (this.paused) this.unpause();
    this.transition(() => this._enterFree());
  }

  _enterFree() {
    const d = this.dom;
    this.state = 'free';
    this.paused = false;
    this._resetSlowmo();
    this.hideAllOverlays();
    d.skipBtn.classList.add('hidden');
    d.hud.classList.remove('hidden');
    document.body.classList.remove('gopro', 'cinema');
    document.body.classList.add('riding');
    this.hidePrompt();
    this.hideSubtitle();
    d.modeLabel.textContent = 'СВОБОДНЫЙ ЗАЕЗД';
    d.objectiveTitle.textContent = 'Катайся по каналу, банку и парковке';
    d.objectiveSub.textContent = this.isTouch
      ? 'Тап по экрану — прыжок · ◀ ▶ в воздухе — вертушка'
      : 'ПРОБЕЛ — прыжок · A/D в воздухе — вертушка · R — снять сюжетный дубль заново';
    // resetFree также сбрасывает позу Шона на «в седле» (после катсцены/финала
    // он мог остаться в пешей позе — в свободном заезде это выглядело как «слез с велика»)
    this.rider.resetFree();
    this.guyRig.setPose('lie', true);
    this.guyReaction = 0;
    this.audio.unlock();
    this.audio.stopCutscene();
    this.audio._endLine();
    this.audio.startMusic(true);
    this.audio.setProximity(0.72);
    this.camInit = false;
    this.jumpQueued = false;
    this.post.setTarget({ ...POST.free });
    this.showToast(this.isTouch
      ? `СВОБОДНЫЙ ЗАЕЗД<small>ТАП — ПРЫЖОК · ◀ ▶ В ВОЗДУХЕ — ВЕРТУШКА</small>`
      : `СВОБОДНЫЙ ЗАЕЗД<small>ПРОБЕЛ — ПРЫЖОК · A/D В ВОЗДУХЕ — ВЕРТУШКА</small>`);
    this.dom.tcJump.textContent = 'ПРЫЖОК';
    this.audio.sfx('uiBig');
  }

  /* ===================== События райдера ===================== */
  onRiderEvent(name, data) {
    if (this.state === 'story' && this.storyPhase === 'ride') {
      switch (name) {
        case 'bump':
          this.audio.sfx('bump');
          this.shake = Math.max(this.shake, 0.32);
          break;
        case 'launch':
          this.audio.sfx('launch');
          this.shake = Math.max(this.shake, 0.18);
          // подсказка появляется сразу на отрыве и висит до удара/промаха
          this.showPrompt('ДЕСАНТ!');
          break;
        case 'window':
          this.showPrompt('ДЕСАНТ!');
          break;
        case 'urgent':
          this.dom.prompt.classList.add('impact');
          break;
        case 'slam':
          this.audio.sfx('whoosh');
          this.hidePrompt();
          this.slamZ = data.z;
          this._startSlowmoFlight(data);
          break;
        case 'impact':
          this.handleImpact(data);
          break;
        case 'miss':
          this.handleMiss();
          break;
        case 'missLand':
          this.audio.sfx('land');
          this.shake = Math.max(this.shake, 0.45);
          break;
        default:
          break;
      }
      return;
    }
    if (this.state === 'free') {
      switch (name) {
        case 'jump':
          this.audio.sfx('hop');
          break;
        case 'takeoff':
          this.audio.sfx('hop');
          break;
        case 'land': {
          this.audio.sfx('land');
          this.shake = Math.max(this.shake, clamp(data.impactVy / 11, 0.15, 0.85));
          if (data.spin >= Math.PI * 2 - 0.9 && data.airTime > 0.3) {
            this.audio.sfx('trick');
            this.showToast('360°!<small>ЧИСТАЯ ВЕРТУШКА</small>');
          } else if (data.impactVy > 11.5) {
            this.showToast('ЖЁСТКОЕ ПРИЗЕМЛЕНИЕ', { bad: true, time: 1300 });
          }
          break;
        }
        case 'wallHit':
          this.audio.sfx('bump');
          this.shake = Math.max(this.shake, 0.5);
          break;
        case 'headBonk':
          this.audio.sfx('bonk');
          this.audio.playFuck();
          this.shake = 1.0;
          this.post.setTarget({ flash: 0.85 });
          this.showToast('FUCK!<small>ОПЯТЬ ПО ГОЛОВЕ — ОН ЖЕ ПРОСИЛ</small>', { bad: true });
          this.guyRig.setPose('recoil');
          this.guyReaction = 2.6;
          break;
        default:
          break;
      }
    }
  }

  handleImpact(data) {
    const base = 1000;
    const speedBonus = Math.round(clamp((data.speed - STORY.minLaunch) / (STORY.maxLaunch - STORY.minLaunch), 0, 1) * 600);
    const slamZ = Number.isFinite(this.slamZ) ? this.slamZ : STORY.slamMinZ;
    const span = (TARGET.z - STORY.slamDeadline) - STORY.slamMinZ;
    const late = clamp(((TARGET.z - STORY.slamDeadline) - slamZ) / span, 0, 1);
    const lateBonus = Math.round(late * 400);
    const score = base + speedBonus + lateBonus;
    let rank = 'ДЕСАНТ ЗАСЧИТАН';
    if (score >= 1820) rank = 'ИДЕАЛЬНЫЙ ДЕСАНТ';
    else if (score >= 1560) rank = 'ЧИСТО В ГОЛОВУ';
    else if (score >= 1280) rank = 'ТОЧНО В ГОЛОВУ';
    const kmh = Math.round(data.speed * 3.6);
    this.result = { score, speed: kmh, rank };
    if (score > this.best) {
      this.best = score;
      localStorage.setItem('bmx-desant-best', String(score));
    }
    if (!this.unlocked) {
      this.unlocked = true;
      localStorage.setItem('bmx-desant-free', '1');
    }

    this.audio.sfx('bonk');
    this.audio.sfx('hitSlow');
    this.hidePrompt();
    this.shake = 1.0;
    if (this.slowmoStage === 'flight') {
      // Полёт в слоу-мо закончился ударом — продолжаем замедление уже с колесом на голове
      this.slowmoStage = 'hit';
      this.slowmoT = 0;
      this.slowmoEnding = false;
      this.post.setTarget({ ...POST.slowmo, flash: 0.62 });
      this.audio.setSlowmo(true);
    } else if (this.slowmoStage !== 'hit') {
      // Совсем поздний тап: удар сразу, но его всё равно показываем в слоу-мо с GoPro-ракурса
      this.slowmoStage = 'hit';
      this.slowmoT = 0;
      this.slowmoEnding = false;
      this.slowmo = 1;
      this.slowmoScale = 0.26;
      this.audio.setSlowmo(true);
      this.audio.sfx('camera');
      this.post.setTarget({ ...POST.slowmo, flash: 0.62 });
    }
    this.showToast(`ДЕСАНТ!<small>${rank} · ${score} ОЧКОВ</small>`, { time: 1700 });
    this.guyRig.setPose('recoil');
  }

  handleMiss() {
    this.audio.sfx('miss');
    this.showToast('ПРОМАХ<small>ОН ЛЕЖИТ И СЛУШАЕТ МУЗЫКУ</small>', { bad: true, time: 2200 });
    this.showPrompt('ЕЩЁ ДУБЛЬ', { key: this.isTouch ? 'ТАП' : 'R', action: 'restart' });
  }

  /* ===================== Слоу-мо десанта ===================== */
  _resetSlowmo() {
    this.timeScale = 1;
    this.slowmo = 0;
    this.impactT = 0;
    this.slowmoStage = '';
    this.slowmoT = 0;
    this.slowmoEnding = false;
    if (this.audio) this.audio.setSlowmo(false);
  }

  _startSlowmoFlight(data) {
    if (this.slowmoStage) return;
    // Полёт от края плато до головы растягиваем примерно на 2 секунды реального времени
    const tRemain = Math.max(0.12, data && data.tRemain ? data.tRemain : 0.42);
    this.slowmoScale = clamp(tRemain / 2.0, 0.1, 0.34);
    this.slowmoFlightReal = tRemain / this.slowmoScale;
    this.slowmoStage = 'flight';
    this.slowmoT = 0;
    this.slowmoEnding = false;
    this.slowmo = 1;
    this.audio.setSlowmo(true);
    this.audio.sfx('camera');
    this.post.setTarget({ ...POST.slowmo });
  }

  /* ===================== Цикл ===================== */
  loop(now) {
    this.raf = requestAnimationFrame(this.loop);
    const realDt = Math.min(0.05, Math.max(0.0001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.paused) {
      this.updateTimers(realDt);
      this.update(realDt);
    }
    this.post.update(realDt, this.time);
    this.post.render(realDt);
  }

  updateTimers(dt) {
    if (!this._timers.length) return;
    const due = [];
    for (const t of this._timers) {
      t.t -= dt;
      if (t.t <= 0) due.push(t);
    }
    if (due.length) {
      this._timers = this._timers.filter((t) => !due.includes(t));
      for (const t of due) t.fn();
    }
  }

  update(realDt) {
    const dt = Math.min(0.05, realDt);
    this.time += dt;
    // затухание тряски
    this.shake = Math.max(0, this.shake - realDt * 2.4);
    // светодиод бумбокса
    const led = this.boombox.userData.ledMat;
    if (led) led.emissiveIntensity = 0.7 + (this.audio.musicWanted ? 1.5 : 0.2) * (0.5 + 0.5 * Math.sin(this.time * 7.2 + Math.sin(this.time * 1.7)));

    switch (this.state) {
      case 'menu': this.updateMenu(realDt); break;
      case 'story':
        if (this.storyPhase === 'intro') this.updateIntro(realDt);
        else if (this.storyPhase === 'ride') this.updateStoryRide(realDt);
        break;
      case 'cutscene': this.updateCutscene(realDt); break;
      case 'finale': this.updateFinale(realDt); break;
      case 'free': this.updateFree(realDt); break;
      default: break;
    }
  }

  /* ---------- Меню ---------- */
  updateMenu(dt) {
    const slot = CAMERA_SLOTS.menu;
    const t = this.time;
    const px = slot.pos[0] + Math.sin(t * 0.11) * 0.35;
    const py = slot.pos[1] + Math.sin(t * 0.17 + 0.5) * 0.1;
    const pz = slot.pos[2] + Math.cos(t * 0.09) * 0.3;
    this._v1.set(px, py, pz);
    this._v2.set(slot.look[0], slot.look[1], slot.look[2]);
    this.smoothCam(this._v1, this._v2, slot.fov + Math.sin(t * 0.13) * 0.8, 0, 2.5, 2.5, dt, !this.camInit);
    this.camInit = true;
    // чувак дышит и слушает (update() каждый кадр выставляет базовую позу заново)
    this.guyRig.update(dt);
    this.guyRig.headGroup.rotation.x = this.guyRig.current.headX + Math.sin(t * 2.6) * 0.025;
  }

  /* ---------- Интро (диалог из клипа) ---------- */
  updateIntro(dt) {
    const d = this.dom;
    this.introT += dt;
    const it = this.introT;

    if (!this.introFlags.l1 && it >= INTRO_LINE_1.from) {
      this.introFlags.l1 = true;
      this.audio.playLine('music');
    }
    if (!this.introFlags.l2 && it >= INTRO_LINE_2.from) {
      this.introFlags.l2 = true;
      this.audio.playLine('beautiful');
    }
    let sub = null;
    if (it >= INTRO_LINE_1.from && it <= INTRO_LINE_1.to) sub = INTRO_LINE_1;
    else if (it >= INTRO_LINE_2.from && it <= INTRO_LINE_2.to) sub = INTRO_LINE_2;
    this.showSubtitle(sub);

    // чувак пританцовывает под музыку: update() сбрасывает позу к базовой,
    // поэтому прибавки ниже задаём явно от базовых углов и они не накапливаются
    const guy = this.guyRig;
    guy.update(dt);
    const c = guy.current;
    const beat = Math.max(0, Math.sin(it * 10.8));
    guy.headGroup.rotation.x = c.headX + Math.sin(it * 5.4) * 0.03 + Math.sin(it * 1.3) * 0.015;
    guy.headGroup.rotation.y = c.headY + Math.sin(it * 1.1) * 0.1;
    guy.legR.userData.knee.rotation.x = c.kneeR + beat * 0.22;
    guy.legR.rotation.x = c.hipR + beat * 0.04;
    // бумбокс слегка «подпрыгивает» на басах
    this.boombox.position.y = 0.15 + Math.abs(Math.sin(it * 5.4)) * 0.012;
    this.boombox.rotation.z = Math.sin(it * 5.4) * 0.025;

    // Камера GoPro: медленный наезд на лежащего
    const k = easeInOut(clamp(it / INTRO_DURATION, 0, 1));
    const px = 0.62 - 0.36 * k + Math.sin(it * 1.9) * 0.02;
    const py = 0.56 + 0.14 * k + Math.sin(it * 2.7 + 0.6) * 0.014;
    const pz = 5.95 - 0.8 * k + Math.sin(it * 1.3) * 0.018;
    this._v1.set(px, py, pz);
    this._v2.set(2.56 - 0.06 * k, 0.56 - 0.04 * k, 2.14);
    this.placeCam(this._v1, this._v2, 83, 0.025 * Math.sin(it * 0.9) + 0.02 * Math.sin(it * 2.1));

    if (it >= INTRO_DURATION) {
      this._beginRide();
    }
  }

  /* ---------- Заезд ---------- */
  readInput() {
    const k = this.keys;
    return {
      throttle: (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0),
      steer: (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0),
      jumpPressed: this.jumpQueued,
    };
  }

  updateStoryRide(dt) {
    const rider = this.rider;
    const input = this.readInput();

    // Слоу-мо десанта: полёт к голове, затем удар и отлёт — всё с GoPro-ракурса у земли
    let ts = 1;
    if (this.slowmoStage === 'flight') {
      this.slowmoT += dt;
      ts = this.slowmoScale;
    } else if (this.slowmoStage === 'hit') {
      this.slowmoT += dt;
      ts = 0.26;
      if (this.slowmoT >= this.impactDuration && !this.slowmoEnding) {
        this.slowmoEnding = this.transition(() => this._enterCutscene());
      }
    }
    rider.update(dt * ts, input, this.obstacles);
    this.jumpQueued = false;

    // Чувак в слоу-мо: отлёт-реакция на удар + тряска головой
    if (this.slowmoStage) {
      const g = this.guyRig;
      g.update(dt);
      if (this.slowmoStage === 'hit') {
        const k = Math.max(0, 1 - this.slowmoT / 0.85);
        g.root.position.x += Math.sin(this.slowmoT * 46) * 0.016 * k;
        g.headGroup.rotation.x = g.current.headX + Math.sin(this.slowmoT * 40) * 0.16 * k;
      }
    }

    // Спидометр
    const speed = Math.abs(rider.speed);
    this.dom.speedValue.textContent = String(Math.round(speed * 3.6));
    this.dom.speedFill.style.width = `${clamp(speed / STORY.maxSpeed, 0, 1) * 100}%`;

    // Музыка из бумбокса: чем ближе, тем громче
    const dist = Math.hypot(rider.x - this.boombox.position.x, rider.z - this.boombox.position.z);
    this.audio.setProximity(clamp(1 - (dist - 4) / 36, 0.1, 1));

    this.updateStoryCamera(dt);
    this.post.uniforms; // no-op
  }

  updateStoryCamera(dt) {
    const r = this.rider;
    const st = r.storyState;
    let pos = this._v1, look = this._v2, fov = 62, roll = 0, kPos = 6, kLook = 8;

    if (this.slowmoStage) {
      // GoPro у земли (тот же ракурс, что в катсцене): Шон спикирует из глубины
      // канала прямо в голову чувака, камера медленно наезжает и слегка покачивается.
      const hit = this.slowmoStage === 'hit';
      const p = hit ? 1 : clamp(this.slowmoT / Math.max(0.3, this.slowmoFlightReal), 0, 1);
      const e = easeInOut(p);
      const h = hit ? clamp(this.slowmoT / this.impactDuration, 0, 1) : 0;
      const sx = Math.sin(this.time * 1.6) * 0.012;
      const sy = Math.sin(this.time * 2.1 + 0.5) * 0.01;
      pos.set(
        0.94 + (0.72 - 0.94) * e - h * 0.05 + sx,
        0.54 + (0.6 - 0.54) * e + h * 0.02 + sy,
        6.56 + (6.26 - 6.56) * e - h * 0.1
      );
      look.set(
        2.5 + (2.38 - 2.5) * e - h * 0.01,
        0.92 + (0.64 - 0.92) * e - h * 0.03,
        1.95 + (2.03 - 1.95) * e + h * 0.01
      );
      fov = 86 + (84 - 86) * e;
      roll = 0.045 + (0.02 - 0.045) * e + Math.sin(this.time * 0.9) * 0.008;
      kPos = 9; kLook = 11;
      this.post.setTarget({ ...POST.slowmo });
      this.smoothCam(pos, look, fov, roll, kPos, kLook, dt, false);
      this.camInit = true;
      return;
    }

    if (st === 'impact' || st === 'rollout') {
      // Камера у чувака (как в клипе): видно, как колесо задевает голову
      const wob = Math.sin(this.time * 0.7) * 0.1;
      pos.set(0.32 + wob, 0.8, 5.15 - wob * 0.4);
      look.set(2.72, 0.72 + Math.min(0.12, r.stateTime * 0.1), 2.02);
      fov = 64;
      kPos = 7; kLook = 9;
      this.post.setTarget({ ...POST.impact });
    } else {
      const yaw = st === 'flight' ? Math.atan2(r.vx, r.vz) : r.yaw;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const lx = Math.cos(yaw), lz = -Math.sin(yaw);
      if (st === 'rail') {
        const inRamp = r.z > -13.8;
        const back = 4.3 + (inRamp ? 0.55 : 0);
        // камера чуть левее райдера — со стороны парковки, подальше от забора и листвы
        const side = -0.95 + (r.lat || 0) * 0.3;
        const up = 2.0 + (inRamp ? 0.15 : 0);
        pos.set(r.x - fx * back + lx * side, r.y + up, r.z - fz * back + lz * side);
        look.set(r.x + fx * 4.6, r.y + 1.0, r.z + fz * 4.6);
        fov = 56 + clamp(r.speed / STORY.maxSpeed, 0, 1) * 8;
        roll = -r.roll * 0.15;
        kPos = 6.5; kLook = 8.5;
      } else {
        // полёт: камера сзади-слева (над каналом), смотрит вдоль траектории на цель
        const back = 5.2;
        const side = -2.7;
        pos.set(r.x - fx * back + lx * side, r.y + 2.2, r.z - fz * back + lz * side);
        const minY = surfaceHeight(pos.x, pos.z) + 1.1;
        if (pos.y < minY) pos.y = minY;
        this._v3.set(r.x + fx * 3.2, r.y + 0.6, r.z + fz * 3.2);
        look.copy(this._v3).lerp(this._targetPoint, 0.46);
        fov = 62 + clamp(r.speed / STORY.maxSpeed, 0, 1) * 5;
        kPos = 5.5; kLook = 7;
      }
      this.post.setTarget({ ...POST.ride, fisheye: 0.09 + clamp(r.speed / STORY.maxSpeed, 0, 1) * 0.035 });
    }
    this.smoothCam(pos, look, fov, roll, kPos, kLook, dt, !this.camInit);
    this.camInit = true;
  }

  /* ---------- Катсцена ---------- */
  updateCutscene(dt) {
    if (!this.cutscene.active) return;
    this.cutscene.update(dt, this.time);
    const cam = this.cutscene.camera;
    this._v1.set(cam.pos[0], cam.pos[1], cam.pos[2]);
    this._v2.set(cam.look[0], cam.look[1], cam.look[2]);
    this.placeCam(this._v1, this._v2, cam.fov, cam.roll);
    const sub = this.cutscene.getSubtitle();
    this.showSubtitle(sub);
    // тряска ушла в первые полсекунды
    if (this.cutscene.t > 1.0) this.shake = Math.min(this.shake, 0.15);
    if (this.cutscene.t >= CUTSCENE_DURATION - 0.05) {
      this.finishCutscene(false);
    }
  }

  /* ---------- Финал ---------- */
  updateFinale(dt) {
    const slot = CAMERA_SLOTS.finale;
    const t = this.time;
    this._v1.set(slot.pos[0] + Math.sin(t * 0.12) * 0.28, slot.pos[1] + Math.sin(t * 0.19) * 0.07, slot.pos[2] + Math.cos(t * 0.1) * 0.22);
    this._v2.set(slot.look[0], slot.look[1], slot.look[2]);
    this.smoothCam(this._v1, this._v2, slot.fov + Math.sin(t * 0.15) * 0.7, 0, 2.5, 2.5, dt, !this.camInit);
    this.camInit = true;
    this.guyRig.update(dt);
    this.guyRig.headGroup.rotation.x = this.guyRig.current.headX + Math.sin(t * 3.2) * 0.03;
    this.boombox.rotation.z = Math.sin(t * 3.2) * 0.02;
  }

  /* ---------- Свободный заезд ---------- */
  updateFree(dt) {
    const rider = this.rider;
    const input = this.readInput();
    rider.update(dt, input, this.obstacles);
    this.jumpQueued = false;

    // реакция чувака на бонк
    if (this.guyReaction > 0) {
      this.guyReaction -= dt;
      if (this.guyReaction <= 0) this.guyRig.setPose('lie');
    }
    const guy = this.guyRig;
    guy.update(dt);
    if (this.guyReaction > 0) {
      // реакция на повторный бонк (базовая поза уже выставлена в update)
      guy.root.position.x += Math.sin(this.time * 22) * 0.012;
      guy.headGroup.rotation.x += Math.sin(this.time * 26) * 0.12;
    }

    const speed = Math.abs(rider.grounded ? rider.speed : Math.hypot(rider.vx, rider.vz));
    this.dom.speedValue.textContent = String(Math.round(speed * 3.6));
    this.dom.speedFill.style.width = `${clamp(speed / 12, 0, 1) * 100}%`;
    this.audio.setProximity(0.72);

    // Камера-преследование
    const yaw = rider.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const lx = Math.cos(yaw), lz = -Math.sin(yaw);
    const air = !rider.grounded;
    const back = 4.5 + Math.min(1.3, speed * 0.08) + (air ? 0.9 : 0);
    const up = 2.05 + (air ? 0.45 : 0);
    let cx = rider.x - fx * back + lx * 0.6;
    let cz = rider.z - fz * back + lz * 0.6;
    let cy = rider.y + up;
    const minY = surfaceHeight(cx, cz) + 0.5;
    if (cy < minY) cy = minY;
    this._v1.set(cx, cy, cz);
    this._v2.set(rider.x + fx * 2.8, rider.y + 1.05 + (air ? -0.15 : 0), rider.z + fz * 2.8);
    const fov = 60 + clamp(speed / 11.5, 0, 1) * 9 + (air ? 3 : 0);
    this.smoothCam(this._v1, this._v2, fov, -rider.visRoll * 0.25, 7, 9, dt, !this.camInit);
    this.camInit = true;
    this.post.setTarget({ ...POST.free, fisheye: 0.095 + clamp(speed / 11.5, 0, 1) * 0.035 });
  }

  /* ===================== Камера ===================== */
  smoothCam(desiredPos, desiredLook, fov, roll, kPos, kLook, dt, snap = false) {
    if (snap || !this.camInit) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(desiredLook);
      this.camFov = fov;
      this.camRoll = roll;
    } else {
      const a = 1 - Math.exp(-dt * kPos);
      const b = 1 - Math.exp(-dt * kLook);
      this.camPos.lerp(desiredPos, a);
      this.camLook.lerp(desiredLook, b);
      this.camFov += (fov - this.camFov) * a;
      this.camRoll += (roll - this.camRoll) * a;
    }
    this.placeCam(this.camPos, this.camLook, this.camFov, this.camRoll);
  }

  placeCam(pos, look, fov, roll = 0) {
    const cam = this.camera;
    cam.position.copy(pos);
    cam.lookAt(look);
    if (roll) cam.rotateZ(roll);
    if (this.shake > 0.001) {
      const s = this.shake;
      cam.position.x += Math.sin(this.time * 83.0) * 0.055 * s;
      cam.position.y += Math.sin(this.time * 97.0 + 1.3) * 0.05 * s;
      cam.rotateZ(Math.sin(this.time * 71.0) * 0.014 * s);
    }
    if (Math.abs(cam.fov - fov) > 0.03) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }

  onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.dprCap);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.post) {
      this.post.composer.setPixelRatio(pr);
      this.post.setSize(w, h);
    }
  }
}
