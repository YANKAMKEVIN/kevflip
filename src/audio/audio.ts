import type { SfxName } from '../rules/types';

/**
 * Sons synthétisés en direct (Web Audio) : aucun fichier à charger, latence minimale.
 * Musique d'ambiance générative propre à chaque table.
 */
export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private step = 0;
  private scale: number[] = [0, 3, 5, 7, 10];
  private root = 45;
  private lastPlay = new Map<string, number>();
  volumes = { master: 0.8, music: 0.45, sfx: 0.85 };

  /** À appeler sur un geste utilisateur (politique d'autoplay des navigateurs). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.sfxBus = this.ctx.createGain();
    this.musicBus = this.ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 0.5;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
  }

  applyVolumes(): void {
    if (!this.master || !this.sfxBus || !this.musicBus) return;
    this.master.gain.value = this.volumes.master;
    this.sfxBus.gain.value = this.volumes.sfx;
    this.musicBus.gain.value = this.volumes.music * 0.5;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0): void {
    const c = this.ctx;
    if (!c || !this.sfxBus) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hiss(dur: number, vol: number, freq: number, q = 1, delay = 0): void {
    const c = this.ctx;
    if (!c || !this.noise || !this.sfxBus) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private arp(notes: number[], gap: number, type: OscillatorType, vol: number): void {
    notes.forEach((n, i) => this.tone(440 * Math.pow(2, (n - 69) / 12), gap * 1.8, type, vol, 0, i * gap));
  }

  play(name: SfxName, vol = 1, pitch = 1): void {
    if (!this.ctx) return;
    // Anti-saturation : pas plus d'un même son toutes les 25 ms.
    const now = this.ctx.currentTime;
    if (now - (this.lastPlay.get(name) ?? -1) < 0.025) return;
    this.lastPlay.set(name, now);
    const v = Math.max(0.05, Math.min(1, vol));
    switch (name) {
      case 'relais':
        // Relais d'éclairage qui claque : coup sourd et petit grésillement.
        this.tone(70 * pitch, 0.14, 'square', 0.2 * v, 0.4);
        this.hiss(0.04, 0.35 * v, 3200, 0.6);
        break;
      case 'salve':
        this.arp([72, 79, 84].map((n) => n + 12 * (pitch - 1)), 0.035, 'triangle', 0.12 * v);
        break;
      case 'flipper':
        this.hiss(0.05, 0.5 * v, 1800, 0.8);
        this.tone(120, 0.06, 'square', 0.12 * v, 0.5);
        break;
      case 'frappe':
        // Le batteur frappe la bille : coup sourd, claquement de caoutchouc, tinte métallique sur un tir canon.
        this.tone(95, 0.09, 'square', 0.22 * v, 0.35);
        this.hiss(0.035, 0.55 * v, 4200, 0.9);
        if (pitch > 1) this.tone(1180, 0.14, 'triangle', 0.1 * v, 0.7, 0.01);
        break;
      case 'bumper':
        this.tone(220 * pitch, 0.12, 'square', 0.22 * v, 2.2);
        this.hiss(0.06, 0.3 * v, 3000);
        break;
      case 'sling':
        this.tone(330, 0.07, 'triangle', 0.25 * v, 1.8);
        this.hiss(0.04, 0.35 * v, 2400);
        break;
      case 'wall':
        this.hiss(0.04, 0.25 * v, 900, 2);
        break;
      case 'drop':
        this.tone(520, 0.08, 'square', 0.18 * v, 0.6);
        this.hiss(0.05, 0.3 * v, 1500);
        break;
      case 'target':
        this.tone(880, 0.09, 'triangle', 0.22 * v, 0.9);
        break;
      case 'lane':
        this.tone(1320 * pitch, 0.08, 'sine', 0.2 * v);
        break;
      case 'spinner':
        for (let i = 0; i < 6; i++) this.tone(1600 - i * 120, 0.03, 'square', 0.06 * v, 1, i * 0.035);
        break;
      case 'ramp':
        this.tone(200, 0.5, 'sawtooth', 0.08 * v, 3);
        this.hiss(0.45, 0.12 * v, 1200, 0.5);
        break;
      case 'rampFail':
        this.tone(300, 0.25, 'sawtooth', 0.08 * v, 0.4);
        break;
      case 'saucer':
        this.tone(90, 0.25, 'sine', 0.35 * v, 0.6);
        break;
      case 'eject':
        this.hiss(0.08, 0.4 * v, 700);
        this.tone(160, 0.1, 'square', 0.15 * v, 2);
        break;
      case 'launch':
        this.hiss(0.18, 0.45 * v, 600, 0.6);
        break;
      case 'drain':
        this.tone(330, 0.6, 'sawtooth', 0.12, 0.25);
        break;
      case 'jackpot':
        this.arp([72, 76, 79, 84, 88, 91].map((n) => n * pitch), 0.06, 'square', 0.12);
        this.hiss(0.6, 0.15, 5000, 0.4);
        break;
      case 'mission':
        this.arp([67, 71, 74, 79, 83], 0.08, 'triangle', 0.2);
        break;
      case 'missionStart':
        this.arp([60, 67, 72], 0.1, 'square', 0.12);
        break;
      case 'fail':
        this.arp([67, 63, 60], 0.12, 'triangle', 0.15);
        break;
      case 'multiball':
        this.arp([60, 64, 67, 72, 76, 79, 84, 88], 0.05, 'sawtooth', 0.1);
        break;
      case 'extraBall':
        this.arp([72, 79, 84, 79, 84, 91], 0.07, 'square', 0.12);
        break;
      case 'skill':
        this.arp([76, 83, 88], 0.06, 'square', 0.15);
        break;
      case 'tilt':
        this.tone(80, 1.2, 'sawtooth', 0.3, 0.5);
        break;
      case 'warning':
        this.tone(140, 0.25, 'square', 0.2);
        break;
      case 'bonus':
        for (let i = 0; i < 8; i++) this.tone(600 + i * 60, 0.05, 'square', 0.07, 1, i * 0.09);
        break;
      case 'gameOver':
        this.arp([72, 67, 64, 60, 55], 0.18, 'triangle', 0.18);
        break;
      case 'lock':
        this.arp([64, 71], 0.08, 'square', 0.14 * v);
        break;
      case 'combo':
        this.arp([76, 81].map((n) => n + Math.round((pitch - 1) * 12)), 0.05, 'square', 0.12);
        break;
    }
  }

  /** Musique d'ambiance : basse + arpège sur une gamme propre à la table. */
  startMusic(tableId: string): void {
    this.stopMusic();
    if (!this.ctx) return;
    const moods: Record<string, { root: number; scale: number[]; bpm: number }> = {
      lagon: { root: 45, scale: [0, 2, 4, 7, 9], bpm: 112 },
      forge: { root: 40, scale: [0, 3, 5, 6, 7, 10], bpm: 120 },
      jardin: { root: 50, scale: [0, 2, 5, 7, 9, 11], bpm: 92 },
      neon: { root: 42, scale: [0, 3, 5, 7, 10], bpm: 128 },
    };
    const m = moods[tableId] ?? moods.lagon;
    this.root = m.root;
    this.scale = m.scale;
    const stepMs = 60000 / m.bpm / 2;
    this.step = 0;
    this.musicTimer = window.setInterval(() => this.musicStep(), stepMs);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private musicStep(): void {
    const c = this.ctx;
    if (!c || !this.musicBus || c.state !== 'running') return;
    const s = this.step++;
    const bar = Math.floor(s / 16) % 4;
    const prog = [0, 3, 4, 2][bar];
    const note = (deg: number, oct: number): number => this.root + oct * 12 + this.scale[(deg + this.scale.length * 4) % this.scale.length] + Math.floor(deg / this.scale.length) * 12;
    const t = c.currentTime;
    const play = (midi: number, dur: number, type: OscillatorType, vol: number): void => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.musicBus!);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    if (s % 4 === 0) play(note(prog, 0), 0.35, 'triangle', 0.22);
    if (s % 2 === 1) play(note(prog + [0, 2, 4, 2, 1, 3, 4, 5][(s >> 1) % 8], 2), 0.18, 'square', 0.035);
  }
}
