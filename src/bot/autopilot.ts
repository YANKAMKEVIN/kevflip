import type { Rng } from '../core/rng';
import { flipperTip } from '../physics/flipper';
import type { World } from '../physics/world';

/**
 * Pilote automatique : actionne les batteurs quand une bille arrive dessus, tire le lanceur.
 * Sert au parcours de test complet et à la démonstration de l'écran titre.
 */
export class Autopilot {
  private holdL = 0;
  private holdR = 0;
  /** Temps de repos imposé entre deux frappes (laisse rouler une bille bercée). */
  private coolL = 0;
  private coolR = 0;
  private pull = 0;
  private wantPower = 0.8;
  private plungeWait = 0;

  constructor(private rng: Rng) {}

  /** Renvoie l'entrée à appliquer pour ce pas. */
  decide(w: World, dt: number): { left: boolean; right: boolean; plungerPull: number; plungerRelease: boolean } {
    if (this.holdL > 0 && this.holdL - dt <= 0) this.coolL = 0.3;
    if (this.holdR > 0 && this.holdR - dt <= 0) this.coolR = 0.3;
    this.holdL = Math.max(0, this.holdL - dt);
    this.holdR = Math.max(0, this.holdR - dt);
    this.coolL = Math.max(0, this.coolL - dt);
    this.coolR = Math.max(0, this.coolR - dt);
    for (const f of w.flippers) {
      const tip = flipperTip(f);
      for (const b of w.balls) {
        if (b.layer !== 'field' || b.v.y < -50) continue;
        const minX = Math.min(f.pivot.x, tip.x) - 14;
        const maxX = Math.max(f.pivot.x, tip.x) + 14;
        const nearY = b.p.y > Math.min(f.pivot.y, tip.y) - 46 && b.p.y < Math.max(f.pivot.y, tip.y) + 6;
        // Viser un peu : on frappe plus ou moins tôt selon la position le long du batteur.
        const busy = f.side === 'left' ? this.holdL > 0 || this.coolL > 0 : this.holdR > 0 || this.coolR > 0;
        if (!busy && nearY && b.p.x > minX && b.p.x < maxX && this.rng.next() < 0.5) {
          const hold = 0.16 + this.rng.next() * 0.1;
          if (f.side === 'left') this.holdL = hold;
          else this.holdR = hold;
        }
      }
    }
    let release = false;
    const pb = w.plungerBall();
    if (pb) {
      this.plungeWait += dt;
      if (this.plungeWait > 0.4) {
        this.pull = Math.min(this.wantPower, this.pull + dt * 1.6);
        if (this.pull >= this.wantPower) {
          release = true;
          this.plungeWait = 0;
          this.wantPower = 0.55 + this.rng.next() * 0.45;
        }
      }
    } else {
      this.pull = 0;
      this.plungeWait = 0;
    }
    const out = { left: this.holdL > 0, right: this.holdR > 0, plungerPull: release ? 0 : this.pull, plungerRelease: release };
    if (release) this.pull = 0;
    return out;
  }
}
