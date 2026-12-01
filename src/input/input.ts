import type { Controls } from '../app/session';

export interface InputHooks {
  controls: () => Controls | null;
  /** Le lanceur a-t-il une bille (zone droite = lanceur) ? */
  plungerReady: () => boolean;
  nudge: (dir: -1 | 1) => void;
  pause: () => void;
  firstGesture: () => void;
}

const LEFT = new Set(['ShiftLeft', 'KeyZ', 'KeyA', 'ArrowLeft', 'KeyQ']);
const RIGHT = new Set(['ShiftRight', 'Slash', 'KeyM', 'ArrowRight', 'KeyL', 'Period']);
const PLUNGER = new Set(['Space', 'Enter', 'ArrowDown', 'KeyS']);
const NUDGE_L = new Set(['KeyX']);
const NUDGE_R = new Set(['KeyN', 'ArrowUp']);

/**
 * Clavier, tactile multi-doigts et manette. Le tactile : moitié gauche = batteur gauche,
 * moitié droite = batteur droit (ou lanceur tant qu'une bille l'attend).
 */
export class Input {
  private pointers = new Map<number, 'left' | 'right' | 'plunger'>();
  private keys = new Set<string>();
  private padPrev: boolean[] = [];
  private gestured = false;

  constructor(
    private zone: HTMLElement,
    private hooks: InputHooks,
  ) {
    window.addEventListener('keydown', this.onKey, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.releaseAll);
    zone.addEventListener('pointerdown', this.onDown, { passive: false });
    zone.addEventListener('pointerup', this.onUp);
    zone.addEventListener('pointercancel', this.onUp);
    zone.addEventListener('pointerleave', this.onUp);
    zone.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.releaseAll);
  }

  private gesture(): void {
    if (!this.gestured) {
      this.gestured = true;
      this.hooks.firstGesture();
    }
  }

  private onKey = (e: KeyboardEvent): void => {
    const c = this.hooks.controls();
    if (!c) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      this.hooks.pause();
      e.preventDefault();
      return;
    }
    if (LEFT.has(e.code) || RIGHT.has(e.code) || PLUNGER.has(e.code) || NUDGE_L.has(e.code) || NUDGE_R.has(e.code)) e.preventDefault();
    this.gesture();
    if (e.repeat) return;
    this.keys.add(e.code);
    if (NUDGE_L.has(e.code)) this.hooks.nudge(-1);
    if (NUDGE_R.has(e.code)) this.hooks.nudge(1);
    this.sync();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    this.sync();
  };

  private releaseAll = (): void => {
    this.keys.clear();
    this.pointers.clear();
    this.sync();
  };

  private onDown = (e: PointerEvent): void => {
    if (!this.hooks.controls()) return;
    // Un bouton posé sur la table (pause, secouer) garde son toucher : ni batteur, ni capture du pointeur.
    if (e.target instanceof Element && e.target.closest('button')) return;
    e.preventDefault();
    this.gesture();
    const r = this.zone.getBoundingClientRect();
    const right = e.clientX > r.left + r.width / 2;
    const role = right ? (this.hooks.plungerReady() ? 'plunger' : 'right') : 'left';
    this.pointers.set(e.pointerId, role);
    try {
      this.zone.setPointerCapture(e.pointerId);
    } catch {
      /* certains navigateurs refusent la capture */
    }
    this.sync();
  };

  private onUp = (e: PointerEvent): void => {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    this.sync();
  };

  /** Interroge la manette (à appeler à chaque image). */
  pollGamepad(): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = pads && pads[0];
    if (!p) return;
    const b = p.buttons.map((x) => x.pressed);
    const edge = (i: number): boolean => !!b[i] && !this.padPrev[i];
    if (edge(9)) this.hooks.pause();
    if (edge(3)) this.hooks.nudge(1);
    if (edge(2)) this.hooks.nudge(-1);
    this.padPrev = b;
    this.padState = { left: !!(b[4] || b[6] || b[14]), right: !!(b[5] || b[7] || b[15]), plunger: !!(b[0] || b[13]) };
    if (b.some(Boolean)) this.gesture();
    this.sync();
  }

  private padState = { left: false, right: false, plunger: false };

  private sync(): void {
    const c = this.hooks.controls();
    if (!c) return;
    const roles = [...this.pointers.values()];
    const has = (set: Set<string>): boolean => [...this.keys].some((k) => set.has(k));
    c.left = has(LEFT) || roles.includes('left') || this.padState.left;
    c.right = has(RIGHT) || roles.includes('right') || this.padState.right;
    c.plunger = has(PLUNGER) || roles.includes('plunger') || this.padState.plunger;
  }
}
