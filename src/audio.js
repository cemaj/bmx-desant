// Звуковой движок: оригинальные реплики, трек из бумбокса и синтезированные эффекты.

// Пути собираются от BASE_URL, а не от корня сайта: прод-сборка должна
// работать и в подпапке (GitHub Pages), и в корне домена.
const B = import.meta.env.BASE_URL;

const FILES = {
  music: `${B}audio/boombox.mp3`,
  lineMusic: `${B}audio/line_music.mp3`,
  lineBeautiful: `${B}audio/line_beautiful.mp3`,
  lineFuck: `${B}audio/line_fuck.mp3`,
  cutscene: `${B}audio/cutscene.mp3`,
};

function makeAudio(src, { loop = false, volume = 1 } = {}) {
  const a = new Audio();
  a.preload = 'auto';
  a.src = src;
  a.loop = loop;
  a.volume = volume;
  a.crossOrigin = 'anonymous';
  return a;
}

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = localStorage.getItem('bmx-desant-muted') === '1';
    this.music = makeAudio(FILES.music, { loop: true, volume: 0.001 });
    this.lineMusic = makeAudio(FILES.lineMusic, { volume: 0.95 });
    this.lineBeautiful = makeAudio(FILES.lineBeautiful, { volume: 0.95 });
    this.lineFuck = makeAudio(FILES.lineFuck, { volume: 1 });
    this.cutscene = makeAudio(FILES.cutscene, { volume: 0.98 });
    this.musicBase = 0.52;
    this.musicProximity = 1;
    this.duck = 1;
    this.musicWanted = false;
    this.lineBusy = false;
    this.activeLine = null;
    this.cutsceneWanted = false;
    this.cutsceneEndedHandler = null;
    this.slowmo = false;

    // Событие ended от старой реплики не должно глушить новую, уже начавшуюся
    this.lineMusic.addEventListener('ended', () => this._endLine(this.lineMusic));
    this.lineBeautiful.addEventListener('ended', () => this._endLine(this.lineBeautiful));
    this.cutscene.addEventListener('ended', () => {
      this.cutsceneWanted = false;
      if (this.cutsceneEndedHandler) this.cutsceneEndedHandler();
    });
    this.music.addEventListener('error', () => console.warn('[audio] не загрузился', this.music.src));
  }

  async preload() {
    const load = (a) => new Promise((resolve) => {
      if (a.readyState >= 3) return resolve();
      const done = () => { cleanup(); resolve(); };
      const cleanup = () => { a.removeEventListener('canplaythrough', done); a.removeEventListener('loadeddata', done); a.removeEventListener('error', done); };
      a.addEventListener('canplaythrough', done, { once: true });
      a.addEventListener('loadeddata', done, { once: true });
      a.addEventListener('error', done, { once: true });
      a.load();
      setTimeout(done, 3500);
    });
    await Promise.all([this.music, this.lineMusic, this.lineBeautiful, this.lineFuck, this.cutscene].map(load));
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.85;
      this.master.connect(this.ctx.destination);
      // буфер шума
      const len = Math.floor(this.ctx.sampleRate * 1.2);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem('bmx-desant-muted', m ? '1' : '0');
    if (this.master) this.master.gain.value = m ? 0 : 0.85;
    this._applyMusicVolume();
    this.lineMusic.muted = m;
    this.lineBeautiful.muted = m;
    this.lineFuck.muted = m;
    this.cutscene.muted = m;
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setProximity(v) {
    this.musicProximity = Math.max(0, Math.min(1, v));
    this._applyMusicVolume();
  }

  _applyMusicVolume() {
    const prox = 0.22 + 0.78 * this.musicProximity;
    const v = this.muted ? 0 : this.musicBase * prox * this.duck;
    this.music.volume = Math.max(0, Math.min(1, v));
  }

  startMusic(restart = true) {
    this.musicWanted = true;
    if (restart) {
      try { this.music.currentTime = 0; } catch { /* ignore */ }
    }
    this.duck = 1;
    this._applyMusicVolume();
    this.music.play().catch(() => {});
  }

  pauseMusic() {
    this.music.pause();
  }

  resumeMusic() {
    if (this.musicWanted) this.music.play().catch(() => {});
  }

  stopMusic() {
    this.musicWanted = false;
    this.music.pause();
  }

  playLine(which) {
    const a = which === 'music' ? this.lineMusic : this.lineBeautiful;
    const other = a === this.lineMusic ? this.lineBeautiful : this.lineMusic;
    // предыдущая реплика могла ещё не закончиться — глушим её, чтобы не наложилась
    other.pause();
    try { other.currentTime = 0; } catch { /* ignore */ }
    this.activeLine = a;
    this.lineBusy = true;
    this.duck = 0.42;
    this._applyMusicVolume();
    try { a.currentTime = 0; } catch { /* ignore */ }
    a.muted = this.muted;
    a.play().catch(() => { if (this.activeLine === a) this._endLine(); });
    // страховка, если ended не сработает
    clearTimeout(this._lineTimer);
    this._lineTimer = setTimeout(() => { if (this.activeLine === a) this._endLine(); }, 4200);
  }

  _endLine(which) {
    // Если пришёл ended от уже неактуальной реплики — игнорируем
    if (which && this.activeLine !== which) return;
    this.activeLine = null;
    if (!this.lineBusy) return;
    this.lineBusy = false;
    this.lineMusic.pause();
    this.lineBeautiful.pause();
    this.duck = 1;
    this._applyMusicVolume();
    clearTimeout(this._lineTimer);
  }

  // Короткий вопль «FUCK!» при повторном бонке по голове в свободном заезде
  playFuck() {
    const a = this.lineFuck;
    if (this.muted) return;
    try { a.currentTime = 0; } catch { /* ignore */ }
    a.muted = false;
    a.play().catch(() => {});
  }

  // Слоу-мо: музыка из бумбокса замедляется и «проседает» по тону
  setSlowmo(on) {
    on = !!on;
    this.slowmo = on;
    const rate = on ? 0.72 : 1;
    for (const a of [this.music, this.lineMusic, this.lineBeautiful]) {
      try {
        a.preservesPitch = false;
        a.webkitPreservesPitch = false;
        a.mozPreservesPitch = false;
      } catch { /* ignore */ }
      try { a.playbackRate = rate; } catch { /* ignore */ }
    }
  }

  startCutscene() {
    this.setSlowmo(false);
    this.stopMusic();
    this._endLine();
    this.lineFuck.pause();
    try { this.cutscene.currentTime = 0; } catch { /* ignore */ }
    this.cutscene.muted = this.muted;
    this.cutsceneWanted = true;
    this.cutscene.play().catch(() => {});
  }

  stopCutscene() {
    this.cutsceneWanted = false;
    this.cutscene.pause();
    try { this.cutscene.currentTime = 0; } catch { /* ignore */ }
  }

  pauseAll() {
    this.music.pause();
    this.lineMusic.pause();
    this.lineBeautiful.pause();
    this.lineFuck.pause();
    this.cutscene.pause();
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend();
  }

  resumeAll() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    if (this.cutsceneWanted) this.cutscene.play().catch(() => {});
    else if (this.lineBusy && this.activeLine) this.activeLine.play().catch(() => {});
    else if (this.musicWanted) this.music.play().catch(() => {});
  }

  /* ---------- Синтезированные эффекты ---------- */
  sfx(name) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.master;

    const tone = ({ type = 'sine', from = 440, to = 220, dur = 0.2, gain = 0.3, delay = 0, curve = 'exp' }) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, now + delay);
      if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + delay + dur);
      else o.frequency.linearRampToValueAtTime(Math.max(20, to), now + delay + dur);
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.exponentialRampToValueAtTime(gain, now + delay + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      o.connect(g).connect(out);
      o.start(now + delay);
      o.stop(now + delay + dur + 0.05);
    };

    const noise = ({ dur = 0.2, gain = 0.25, type = 'lowpass', freq = 800, q = 0.7, delay = 0, freqTo = null }) => {
      if (!this.noiseBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(freq, now + delay);
      if (freqTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, freqTo), now + delay + dur);
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.exponentialRampToValueAtTime(gain, now + delay + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      src.connect(f).connect(g).connect(out);
      src.start(now + delay, Math.random() * 0.5);
      src.stop(now + delay + dur + 0.05);
    };

    switch (name) {
      case 'ui':
        tone({ type: 'triangle', from: 760, to: 520, dur: 0.06, gain: 0.1 });
        break;
      case 'uiBig':
        tone({ type: 'triangle', from: 520, to: 880, dur: 0.1, gain: 0.14 });
        tone({ type: 'triangle', from: 880, to: 1320, dur: 0.14, gain: 0.1, delay: 0.07 });
        break;
      case 'bump':
        tone({ from: 95, to: 42, dur: 0.13, gain: 0.38 });
        noise({ dur: 0.07, gain: 0.18, freq: 460 });
        break;
      case 'launch':
        noise({ dur: 0.42, gain: 0.26, type: 'bandpass', freq: 380, freqTo: 1600, q: 0.9 });
        tone({ type: 'sine', from: 110, to: 190, dur: 0.28, gain: 0.16 });
        break;
      case 'air':
        noise({ dur: 0.55, gain: 0.14, type: 'bandpass', freq: 500, freqTo: 1150, q: 0.6 });
        break;
      case 'whoosh':
        noise({ dur: 0.22, gain: 0.28, type: 'bandpass', freq: 300, freqTo: 2200, q: 1.2 });
        break;
      case 'bonk':
        tone({ from: 240, to: 78, dur: 0.22, gain: 0.55 });
        tone({ type: 'triangle', from: 520, to: 160, dur: 0.16, gain: 0.28 });
        noise({ dur: 0.1, gain: 0.34, freq: 900 });
        tone({ type: 'sine', from: 920, to: 1300, dur: 0.12, gain: 0.1, delay: 0.06 });
        break;
      case 'land':
        tone({ from: 120, to: 46, dur: 0.22, gain: 0.45 });
        noise({ dur: 0.16, gain: 0.3, freq: 600 });
        break;
      case 'bail':
        tone({ type: 'sawtooth', from: 230, to: 55, dur: 0.42, gain: 0.18 });
        noise({ dur: 0.4, gain: 0.25, freq: 1200, freqTo: 200 });
        break;
      case 'chime':
        [660, 880, 1320, 1760].forEach((f, i) => tone({ type: 'triangle', from: f, to: f, dur: 0.3, gain: 0.12, delay: i * 0.085 }));
        break;
      case 'miss':
        tone({ type: 'triangle', from: 330, to: 220, dur: 0.22, gain: 0.2 });
        tone({ type: 'triangle', from: 220, to: 130, dur: 0.3, gain: 0.18, delay: 0.12 });
        break;
      case 'camera':
        noise({ dur: 0.05, gain: 0.22, freq: 2500 });
        tone({ type: 'square', from: 1600, to: 900, dur: 0.035, gain: 0.05 });
        break;
      case 'hop':
        tone({ from: 130, to: 70, dur: 0.1, gain: 0.24 });
        noise({ dur: 0.08, gain: 0.12, type: 'bandpass', freq: 900, freqTo: 1500, q: 0.8 });
        break;
      case 'trick':
        [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'triangle', from: f, to: f, dur: 0.22, gain: 0.13, delay: i * 0.07 }));
        noise({ dur: 0.2, gain: 0.1, type: 'highpass', freq: 2500 });
        break;
      case 'hitSlow':
        tone({ from: 160, to: 38, dur: 0.7, gain: 0.5 });
        noise({ dur: 0.5, gain: 0.28, freq: 300, freqTo: 90 });
        break;
      default:
        break;
    }
  }
}
