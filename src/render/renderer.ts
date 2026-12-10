import type { Session } from '../app/session';
import { flipperTip } from '../physics/flipper';
import type { Ball } from '../physics/types';
import type { TableDef } from '../tables/types';
import { Fx } from './fx';
import { COMETE_POINTS, intensiteComete } from './juice';
import { alphaBalayage, classeFrappe, eclat, ECART_FRAPPES, effetFrappe, lueur } from './batteurs';
import { DUREE as DUREE_ALLUMAGE, MONTEE, NOIR, front, lampe } from './allumage';
import { buildRamps, buildStatic, hexA, insertShape } from './staticLayer';

/** Rendu Canvas 2D d'une table : couche fixe pré-calculée + éléments animés. */
export class Renderer {
  readonly fx = new Fx();
  private ctx: CanvasRenderingContext2D;
  private staticLayer: HTMLCanvasElement | null = null;
  private rampLayer: HTMLCanvasElement | null = null;
  private scale = 1;
  private spin = new Map<string, { a: number; v: number }>();
  private t = 0;
  quality: 'basse' | 'haute' = 'haute';
  /** Temps écoulé depuis la mise sous tension (s) ; DUREE_ALLUMAGE ou plus = table allumée. */
  allumage = 0;
  /** Lueur (0 à 1) et angle précédent de chaque batteur, éclats en étoile des frappes. */
  private lueurs = new Map<string, number>();
  private anglesAvant = new Map<string, number>();
  private derniereFrappe = new Map<string, number>();
  private eclats: { x: number; y: number; taille: number; age: number }[] = [];
  /** Compteurs pour les tests : frappes vues, images avec un éventail de balayage. */
  readonly batteurs = { frappes: 0, canons: 0, balayages: 0 };

  constructor(
    private canvas: HTMLCanvasElement,
    private def: TableDef,
    private art: HTMLImageElement | null,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  setArt(img: HTMLImageElement | null): void {
    this.art = img;
    this.staticLayer = null;
  }

  /** Taille CSS du canvas → résolution interne (plafonnée selon la qualité). */
  resize(cssW: number, cssH: number): void {
    const dprMax = this.quality === 'basse' ? 1.25 : 2;
    const dpr = Math.min(dprMax, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    this.scale = this.canvas.width / this.def.width;
    this.staticLayer = null;
    this.fx.density = this.quality === 'basse' ? 0.5 : 1;
  }

  draw(s: Session, dt: number): void {
    const ctx = this.ctx;
    const def = this.def;
    this.t += dt;
    this.allumage += dt;
    if (!this.staticLayer) {
      this.staticLayer = buildStatic(def, this.art, this.scale, 0);
      this.rampLayer = buildRamps(def, this.scale, 0);
    }
    for (const e of s.recent) {
      if (e.type === 'flipper') this.frappe(e.id, e.at.x, e.at.y, e.speed, e.n ?? 0);
      if (e.type === 'spinner') {
        const st = this.spin.get(e.id) ?? { a: 0, v: 0 };
        st.v = Math.min(60, (e.n ?? 1) * 9);
        this.spin.set(e.id, st);
      }
    }
    s.recent.length = 0;
    this.fx.update(dt);
    for (const f of s.world.flippers) this.lueurs.set(f.id, lueur(this.lueurs.get(f.id) ?? 0, f.angle !== f.rest, dt));
    for (const e of this.eclats) e.age += dt;
    this.eclats = this.eclats.filter((e) => eclat(e.age) !== null);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sh = this.fx.shake;
    const ox = sh > 0 ? (Math.random() - 0.5) * sh : 0;
    const oy = sh > 0 ? (Math.random() - 0.5) * sh : 0;
    ctx.fillStyle = '#05040a';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.staticLayer, ox, oy);
    ctx.setTransform(this.scale, 0, 0, this.scale, ox, oy);

    this.drawInserts(s);
    this.drawRollovers(s);
    this.drawTargets(s);
    this.drawBumpers(s);
    this.drawSpinners(dt);
    this.drawPlunger(s);
    this.drawFlippers(s);
    for (const b of s.world.balls) if (b.layer !== 'ramp') this.drawBall(b, false);
    ctx.setTransform(1, 0, 0, 1, ox, oy);
    if (this.rampLayer) ctx.drawImage(this.rampLayer, 0, 0);
    ctx.setTransform(this.scale, 0, 0, this.scale, ox, oy);
    for (const b of s.world.balls) if (b.layer === 'ramp') this.drawBall(b, true);
    this.drawEclats();
    this.drawAllumage();
    this.fx.draw(ctx);
    if (this.fx.flash > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = Math.min(0.55, this.fx.flash * 0.5);
      ctx.fillStyle = this.fx.flashColor;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 1;
    }
  }

  /** Vrai tant que la table s'allume (vague et salves). */
  get allumageEnCours(): boolean {
    return this.allumage < DUREE_ALLUMAGE;
  }

  /** Lampe forcée par l'allumage à l'ordonnée y. */
  private allumee(y: number): boolean {
    return this.allumage < DUREE_ALLUMAGE && lampe(this.allumage, y, this.def.height);
  }

  /** Voile de la table encore éteinte et bande de lumière qui la remonte. */
  private drawAllumage(): void {
    if (this.allumage >= MONTEE) return;
    const ctx = this.ctx;
    const w = this.def.width;
    const f = front(this.allumage, this.def.height);
    ctx.fillStyle = `rgba(3,2,8,${NOIR})`;
    ctx.fillRect(-20, -20, w + 40, f + 20);
    const bande = 70;
    const g = ctx.createLinearGradient(0, f - bande, 0, f + bande);
    g.addColorStop(0, 'rgba(255,236,180,0)');
    g.addColorStop(0.5, 'rgba(255,236,180,0.42)');
    g.addColorStop(1, 'rgba(255,236,180,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-20, f - bande, w + 40, bande * 2);
  }

  private glow(color: string, blur: number): void {
    if (this.quality === 'basse') return;
    this.ctx.shadowColor = color;
    this.ctx.shadowBlur = blur;
  }

  private noGlow(): void {
    this.ctx.shadowBlur = 0;
    this.ctx.shadowColor = 'transparent';
  }

  private drawInserts(s: Session): void {
    const ctx = this.ctx;
    const blinkOn = Math.floor(this.t * 6) % 2 === 0;
    for (const i of this.def.inserts) {
      const st = s.game.light(i.key);
      if (!this.allumee(i.c.y) && (st === 0 || (st === 2 && !blinkOn))) continue;
      ctx.save();
      insertShape(ctx, i.shape, i.c, i.size ?? 10, i.angle ?? 0);
      this.glow(i.color, 16);
      const g = ctx.createRadialGradient(i.c.x, i.c.y, 1, i.c.x, i.c.y, (i.size ?? 10) * 1.3);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, i.color);
      g.addColorStop(1, hexA(i.color, 0.6));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }
  }

  private drawRollovers(s: Session): void {
    const ctx = this.ctx;
    const t = this.def.theme;
    const blinkOn = Math.floor(this.t * 6) % 2 === 0;
    for (const r of this.def.rollovers) {
      const st = s.game.light(`lane:${r.id}`);
      const on = st === 1 || (st === 2 && blinkOn);
      ctx.save();
      if (on) this.glow(t.secondary, 14);
      ctx.fillStyle = on ? t.secondary : 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.ellipse(r.c.x, r.c.y, 5, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private recent(s: Session, id: string, window = 0.18): number {
    const h = s.hits.get(id);
    if (h === undefined) return 0;
    const d = s.time - h;
    return d < window ? 1 - d / window : 0;
  }

  private drawTargets(s: Session): void {
    const ctx = this.ctx;
    const t = this.def.theme;
    ctx.lineCap = 'round';
    for (const d of s.world.drops) {
      const def = this.def.drops.find((x) => x.id === d.id);
      ctx.save();
      if (d.down) {
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 4;
      } else {
        this.glow(t.accent, 10);
        ctx.strokeStyle = t.accent;
        ctx.lineWidth = 7;
      }
      ctx.beginPath();
      ctx.moveTo(d.a.x, d.a.y);
      ctx.lineTo(d.b.x, d.b.y);
      ctx.stroke();
      ctx.restore();
      if (!d.down && def?.label) this.label(def.label, (d.a.x + d.b.x) / 2, (d.a.y + d.b.y) / 2, '#120c18');
    }
    for (const tg of this.def.targets) {
      const k = this.recent(s, tg.id, 0.3);
      ctx.save();
      this.glow(t.secondary, 8 + k * 16);
      ctx.strokeStyle = k > 0 ? '#ffffff' : t.secondary;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(tg.a.x, tg.a.y);
      ctx.lineTo(tg.b.x, tg.b.y);
      ctx.stroke();
      ctx.restore();
      if (tg.label) this.label(tg.label, (tg.a.x + tg.b.x) / 2, (tg.a.y + tg.b.y) / 2, '#120c18');
    }
  }

  private label(txt: string, x: number, y: number, color: string): void {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.font = '700 7px Outfit, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, x, y + 0.5);
  }

  private drawBumpers(s: Session): void {
    const ctx = this.ctx;
    const t = this.def.theme;
    for (const b of this.def.bumpers) {
      const k = this.allumee(b.c.y) ? 1 : this.recent(s, b.id, 0.2);
      const r = b.r * (1 + k * 0.08);
      ctx.save();
      // Socle et jupe.
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.arc(b.c.x + 3, b.c.y + 5, r + 3, 0, Math.PI * 2);
      ctx.fill();
      this.glow(t.bumperRing, 12 + k * 30);
      ctx.fillStyle = k > 0 ? '#ffffff' : t.bumperRing;
      ctx.beginPath();
      ctx.arc(b.c.x, b.c.y, r, 0, Math.PI * 2);
      ctx.fill();
      this.noGlow();
      const g = ctx.createRadialGradient(b.c.x - r * 0.3, b.c.y - r * 0.35, 2, b.c.x, b.c.y, r * 0.8);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.3, t.bumperCap);
      g.addColorStop(1, hexA(t.bumperCap, 0.75));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.c.x, b.c.y, r * 0.74, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Étoile centrale.
      insertShape(ctx, 'star', b.c, r * 0.32, 0);
      ctx.fillStyle = hexA('#000000', 0.25 + k * 0.4);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawSpinners(dt: number): void {
    const ctx = this.ctx;
    for (const sp of this.def.spinners) {
      const st = this.spin.get(sp.id) ?? { a: 0, v: 0 };
      st.a += st.v * dt;
      st.v = Math.max(0, st.v - dt * 18);
      this.spin.set(sp.id, st);
      const w = Math.abs(Math.cos(st.a));
      const cx = (sp.a.x + sp.b.x) / 2;
      const cy = (sp.a.y + sp.b.y) / 2;
      const half = Math.hypot(sp.b.x - sp.a.x, sp.b.y - sp.a.y) / 2 - 4;
      ctx.save();
      ctx.fillStyle = Math.cos(st.a) > 0 ? '#e8e8f0' : this.def.theme.secondary;
      ctx.fillRect(cx - half, cy - 5 * w, half * 2, 10 * w + 1);
      ctx.restore();
    }
  }

  private drawPlunger(s: Session): void {
    const ctx = this.ctx;
    const pl = this.def.plunger;
    const charge = s.plungerCharge();
    const x = (pl.laneX0 + pl.laneX1) / 2;
    const top = pl.rest.y + 12 + charge * 26;
    ctx.save();
    const g = ctx.createLinearGradient(x - 8, 0, x + 8, 0);
    g.addColorStop(0, '#6d6d78');
    g.addColorStop(0.5, '#f0f0f6');
    g.addColorStop(1, '#55555e');
    ctx.fillStyle = g;
    ctx.fillRect(x - 7, top, 14, 8);
    ctx.fillRect(x - 3, top + 8, 6, 60);
    if (charge > 0) {
      ctx.fillStyle = hexA(this.def.theme.primary, 0.85);
      ctx.fillRect(pl.laneX1 + 2, pl.rest.y + 40 - charge * 70, 4, charge * 70);
    }
    ctx.restore();
  }

  private drawFlippers(s: Session): void {
    const ctx = this.ctx;
    const t = this.def.theme;
    for (const f of s.world.flippers) {
      const tip = flipperTip(f);
      const ang = f.angle;
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const avant = this.anglesAvant.get(f.id) ?? ang;
      this.anglesAvant.set(f.id, ang);
      this.drawBalayage(f.pivot.x, f.pivot.y, f.length + f.r1, avant, ang, f.omega);
      ctx.save();
      // Ombre portée.
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      this.capsule(f.pivot.x + 3, f.pivot.y + 6, tip.x + 3, tip.y + 6, f.r0, f.r1, nx, ny);
      ctx.fill();
      // Caoutchouc puis corps.
      this.capsule(f.pivot.x, f.pivot.y, tip.x, tip.y, f.r0, f.r1, nx, ny);
      ctx.fillStyle = t.flipperRubber;
      ctx.fill();
      this.capsule(f.pivot.x, f.pivot.y, tip.x, tip.y, f.r0 - 2.5, f.r1 - 2, nx, ny);
      const g = ctx.createLinearGradient(f.pivot.x + nx * f.r0, f.pivot.y + ny * f.r0, f.pivot.x - nx * f.r0, f.pivot.y - ny * f.r0);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, t.flipper);
      g.addColorStop(1, hexA(t.flipper, 0.7));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.fillStyle = t.rail;
      ctx.beginPath();
      ctx.arc(f.pivot.x, f.pivot.y, 4, 0, Math.PI * 2);
      ctx.fill();
      // Lueur du batteur levé : liseré de lumière et pivot allumé.
      const l = this.lueurs.get(f.id) ?? 0;
      if (l > 0.01) {
        ctx.globalCompositeOperation = 'lighter';
        this.capsule(f.pivot.x, f.pivot.y, tip.x, tip.y, f.r0 + 1.5, f.r1 + 1.5, nx, ny);
        ctx.globalAlpha = 0.7 * l;
        ctx.strokeStyle = t.primary;
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.globalAlpha = 0.8 * l;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = t.primary;
        ctx.beginPath();
        ctx.arc(f.pivot.x, f.pivot.y, 4 + 3 * l, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** Éventail de lumière entre l'angle précédent et l'angle courant d'un batteur qui balaie. */
  private drawBalayage(px: number, py: number, r: number, a0: number, a1: number, omega: number): void {
    const alpha = alphaBalayage(omega);
    if (alpha <= 0 || Math.abs(a1 - a0) < 0.01 || this.quality === 'basse') return;
    this.batteurs.balayages++;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(px, py, r * 0.25, px, py, r);
    g.addColorStop(0, hexA(this.def.theme.primary, 0));
    g.addColorStop(0.7, hexA(this.def.theme.primary, alpha * 0.6));
    g.addColorStop(1, `rgba(255,255,255,${alpha})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, r, Math.min(a0, a1), Math.max(a0, a1));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** Une frappe du batteur sur la bille : éclat en étoile, étincelles, onde, secousse sur un tir canon. */
  private frappe(id: string, x: number, y: number, vitesse: number, omega: number): void {
    const c = classeFrappe(vitesse, omega);
    if (!c) return;
    if (this.t - (this.derniereFrappe.get(id) ?? -1) < ECART_FRAPPES) return;
    this.derniereFrappe.set(id, this.t);
    this.batteurs.frappes++;
    if (c === 'canon') this.batteurs.canons++;
    const ef = effetFrappe(c);
    if (this.eclats.length > 6) this.eclats.shift();
    this.eclats.push({ x, y, taille: ef.eclat, age: 0 });
    this.fx.burst(x, y, '#ffe9a8', ef.etincelles);
    this.fx.burst(x, y, this.def.theme.primary, Math.round(ef.etincelles / 2));
    if (ef.onde) this.fx.ring(x, y, ef.onde, '#ffffff');
    if (ef.secousse) this.fx.doShake(ef.secousse);
  }

  /** Éclats en étoile à quatre branches au point de chaque frappe. */
  private drawEclats(): void {
    if (!this.eclats.length) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const e of this.eclats) {
      const k = eclat(e.age);
      if (!k) continue;
      const L = e.taille * k.echelle;
      const w = L * 0.16;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(k.rotation);
      ctx.globalAlpha = k.alpha;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, L * 0.45);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(1, hexA(this.def.theme.primary, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, L * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff6d8';
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.moveTo(-L, 0);
        ctx.lineTo(0, -w);
        ctx.lineTo(L, 0);
        ctx.lineTo(0, w);
        ctx.closePath();
        ctx.fill();
        ctx.rotate(Math.PI / 2);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private capsule(ax: number, ay: number, bx: number, by: number, r0: number, r1: number, nx: number, ny: number): void {
    const ctx = this.ctx;
    const ang = Math.atan2(by - ay, bx - ax);
    ctx.beginPath();
    ctx.arc(ax, ay, r0, ang + Math.PI / 2, ang - Math.PI / 2);
    ctx.lineTo(bx - nx * r1, by - ny * r1);
    ctx.arc(bx, by, r1, ang - Math.PI / 2, ang + Math.PI / 2);
    ctx.lineTo(ax + nx * r0, ay + ny * r0);
    ctx.closePath();
  }

  private drawBall(b: Ball, elevated: boolean): void {
    const ctx = this.ctx;
    const r = b.r * (elevated ? 1.12 : 1);
    // Comète : une traînée lumineuse qui s'allonge et s'éclaire avec la vitesse.
    b.trail.push({ x: b.p.x, y: b.p.y });
    if (b.trail.length > COMETE_POINTS) b.trail.shift();
    const k = intensiteComete(Math.hypot(b.v.x, b.v.y));
    if (k > 0 && this.quality !== 'basse' && b.trail.length > 2) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const n = b.trail.length;
      for (let i = 1; i < n; i++) {
        const f = i / n;
        const p0 = b.trail[i - 1];
        const p1 = b.trail[i];
        ctx.globalAlpha = f * f * (0.25 + 0.55 * k);
        ctx.strokeStyle = this.def.theme.primary;
        ctx.lineWidth = r * 2 * f;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
        ctx.globalAlpha = f * f * 0.7 * k;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = r * 0.7 * f;
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(b.p.x + (elevated ? 7 : 3), b.p.y + (elevated ? 10 : 5), r, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(b.p.x - r * 0.4, b.p.y - r * 0.45, r * 0.1, b.p.x, b.p.y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, '#e6e9f2');
    g.addColorStop(0.65, '#7d8194');
    g.addColorStop(0.9, '#2b2d38');
    g.addColorStop(1, '#5e6272');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.p.x, b.p.y, r, 0, Math.PI * 2);
    ctx.fill();
    // Reflet coloré du plateau.
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = this.def.theme.primary;
    ctx.beginPath();
    ctx.arc(b.p.x + r * 0.25, b.p.y + r * 0.35, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
