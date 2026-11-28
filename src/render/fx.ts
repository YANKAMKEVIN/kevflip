/** Particules, textes flottants et éclairs, avec réserve bornée pour le mobile. */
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
  life: number;
  color: string;
}

export const MAX_PARTICLES = 260;

export class Fx {
  particles: Particle[] = [];
  popups: Popup[] = [];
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

  popup(text: string, x: number, y: number, color: string): void {
    if (this.popups.length > 12) this.popups.shift();
    this.popups.push({ text, x, y, life: 1.1, color });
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
    for (const p of this.popups) {
      p.life -= dt;
      p.y -= 40 * dt;
    }
    this.popups = this.popups.filter((p) => p.life > 0);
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
    ctx.restore();
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '400 17px Bungee, Impact, sans-serif';
    for (const p of this.popups) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.restore();
  }
}
