/** Particules, chiffres qui jaillissent, ondes de choc et éclairs, avec réserve bornée pour le mobile. */
import { animPopup, onde, placerPopup, stylePopup } from './juice';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

interface Popup {
  text: string;
  x: number;
  y: number;
  age: number;
  vie: number;
  taille: number;
  color: string;
}

interface Onde {
  x: number;
  y: number;
  r: number;
  age: number;
  color: string;
}

export const MAX_PARTICLES = 260;

export class Fx {
  particles: Particle[] = [];
  popups: Popup[] = [];
  ondes: Onde[] = [];
  flash = 0;
  flashColor = '#fff';
  shake = 0;
  /** Facteur de densité (qualité basse : moitié moins de particules). */
  density = 1;

  burst(x: number, y: number, color: string, n: number): void {
    const count = Math.round(n * this.density);
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const a = Math.random() * Math.PI * 2;
      const s = 60 + Math.random() * 260;
      const life = 0.35 + Math.random() * 0.45;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, color, size: 1.5 + Math.random() * 2.5 });
    }
  }

  /** Chiffre qui jaillit ; `points` règle sa taille (sans points : taille moyenne). */
  popup(text: string, x: number, y: number, color: string, points = 5_000): void {
    if (this.popups.length > 12) this.popups.shift();
    const { taille, vie } = stylePopup(points);
    this.popups.push({ text, x, y: placerPopup(x, y, taille, this.popups), age: 0, vie, taille, color });
  }

  /** Onde de choc autour d'un bumper ou d'un lance-bille. */
  ring(x: number, y: number, r: number, color: string): void {
    if (this.ondes.length > 10) this.ondes.shift();
    this.ondes.push({ x, y, r, age: 0, color });
  }

  doFlash(color: string, power: number): void {
    this.flash = Math.max(this.flash, power);
    this.flashColor = color;
  }

  doShake(power: number): void {
    this.shake = Math.min(18, this.shake + power);
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy = p.vy * 0.96 + 300 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.popups) p.age += dt;
    this.popups = this.popups.filter((p) => p.age < p.vie);
    for (const o of this.ondes) o.age += dt;
    this.ondes = this.ondes.filter((o) => onde(o.age) !== null);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.shake = Math.max(0, this.shake - dt * 40);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const o of this.ondes) {
      const k = onde(o.age);
      if (!k) continue;
      ctx.globalAlpha = k.alpha;
      ctx.strokeStyle = o.color;
      ctx.lineWidth = k.epaisseur;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r * k.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = k.alpha * 0.6;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = k.epaisseur * 0.4;
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of this.popups) {
      const a = animPopup(p.age, p.vie);
      ctx.save();
      ctx.globalAlpha = a.alpha;
      ctx.translate(p.x, p.y + a.dy);
      ctx.scale(a.echelle, a.echelle);
      ctx.font = `400 ${p.taille}px Bungee, Impact, sans-serif`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, p.taille * 0.26);
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
}
