import { fmtScore } from '../core/format';
import type { DmdMessage } from '../rules/types';
import { dmdText, glyph, GLYPH_H, GLYPH_W } from './font5x7';

export const DMD_W = 128;
export const DMD_H = 32;
/** Avance d'une espace fine (séparateur de milliers). */
const THIN = 3;

/** Tampon de l'afficheur à points : intensité 0..3 par point. Logique pure, testable sans DOM. */
export class DmdBuffer {
  readonly px = new Uint8Array(DMD_W * DMD_H);

  clear(): void {
    this.px.fill(0);
  }

  set(x: number, y: number, v: number): void {
    if (x < 0 || y < 0 || x >= DMD_W || y >= DMD_H) return;
    const i = y * DMD_W + x;
    if (v > this.px[i]) this.px[i] = v;
  }

  /** Largeur en points d'un texte à l'échelle donnée. */
  static width(s: string, scale: number): number {
    const t = dmdText(s);
    let w = 0;
    for (const ch of t) w += ch === '|' ? THIN * scale : (GLYPH_W + 1) * scale;
    return w ? w - scale : 0;
  }

  text(s: string, x: number, y: number, scale = 1, v = 3, align: 'left' | 'center' | 'right' = 'center'): void {
    const t = dmdText(s);
    const w = DmdBuffer.width(t, scale);
    let cx = align === 'center' ? Math.round(x - w / 2) : align === 'right' ? x - w : x;
    for (const ch of t) {
      if (ch === '|') {
        cx += THIN * scale;
        continue;
      }
      const g = glyph(ch);
      for (let r = 0; r < GLYPH_H; r++)
        for (let c = 0; c < GLYPH_W; c++)
          if (g[r * GLYPH_W + c] === '1') for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) this.set(cx + c * scale + sx, y + r * scale + sy, v);
      cx += (GLYPH_W + 1) * scale;
    }
  }

  /** Plus grande échelle (1 ou 2) qui fait tenir le texte dans la largeur. */
  static fitScale(s: string, max = 2): number {
    for (let sc = max; sc >= 1; sc--) if (DmdBuffer.width(s, sc) <= DMD_W - 2) return sc;
    return 1;
  }

  /**
   * Texte centré à la plus grande échelle qui tient ; s'il dépasse même à l'échelle 1,
   * il glisse en va-et-vient (pause au début et à la fin) au lieu d'être rogné des deux côtés.
   */
  textFit(s: string, y: number, maxScale: number, v: number, t: number): number {
    const scale = DmdBuffer.fitScale(s, maxScale);
    const w = DmdBuffer.width(s, scale);
    if (w <= DMD_W - 2) {
      this.text(s, DMD_W / 2, y, scale, v);
      return scale;
    }
    this.text(s, 1 - panOffset(w - (DMD_W - 2), t), y, scale, v, 'left');
    return scale;
  }

  rect(x: number, y: number, w: number, h: number, v: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, v);
  }

  lit(): number {
    let n = 0;
    for (const p of this.px) if (p) n++;
    return n;
  }
}

/** Décalage du va-et-vient d'un texte trop large : pause, glisse, pause, retour. */
export function panOffset(overflow: number, t: number): number {
  if (overflow <= 0) return 0;
  const hold = 0.5;
  const travel = Math.max(0.3, overflow / 45);
  const cycle = 2 * (hold + travel);
  const u = ((t % cycle) + cycle) % cycle;
  if (u < hold) return 0;
  if (u < hold + travel) return Math.round(((u - hold) / travel) * overflow);
  if (u < 2 * hold + travel) return overflow;
  return Math.round((1 - (u - 2 * hold - travel) / travel) * overflow);
}

export interface DmdState {
  score: number;
  ball: number;
  balls: number;
  mult: number;
  status: { title: string; time: number } | null;
  phase: string;
}

/** Gère la file des messages et compose chaque image de l'afficheur. */
export class DmdDirector {
  readonly buf = new DmdBuffer();
  private current: DmdMessage | null = null;
  private t = 0;
  private queue: DmdMessage[] = [];

  push(msgs: DmdMessage[]): void {
    for (const m of msgs) {
      // Les messages éclair remplacent un message simple en cours ; sinon file d'attente courte.
      if (this.current && (m.style === 'jackpot' || m.style === 'mission') && this.current.style !== 'jackpot' && this.current.style !== 'mission') {
        this.current = m;
        this.t = 0;
      } else this.queue.push(m);
    }
    if (this.queue.length > 4) this.queue.splice(0, this.queue.length - 4);
  }

  get message(): DmdMessage | null {
    return this.current;
  }

  update(dt: number, s: DmdState, time: number): void {
    if (this.current) {
      this.t += dt;
      // Accélère la file si des messages attendent.
      const dur = this.queue.length > 1 ? Math.min(this.current.dur, 1.1) : this.current.dur;
      if (this.t >= dur) this.current = null;
    }
    if (!this.current && this.queue.length) {
      this.current = this.queue.shift()!;
      this.t = 0;
    }
    const b = this.buf;
    b.clear();
    if (this.current) {
      this.drawMessage(this.current, this.t, time);
      return;
    }
    // Écran de jeu : score en grand, ligne d'état en petit.
    const sc = fmtScore(s.score);
    const scale = DmdBuffer.fitScale(sc, 3);
    b.text(sc, 64, scale === 3 ? 1 : 3, scale, 3);
    const line = s.status ? `${s.status.title}${s.status.time > 0 ? '  ' + Math.ceil(s.status.time) : ''}` : `BILLE ${s.ball}/${s.balls}   BONUS X${s.mult}`;
    b.textFit(line, 24, 1, 2, time);
  }

  private drawMessage(m: DmdMessage, t: number, time: number): void {
    const b = this.buf;
    const blink = m.style === 'flash' && Math.floor(t * 8) % 2 === 1;
    const v = blink ? 1 : 3;
    if (m.style === 'jackpot') {
      // Cadre d'éclairs qui défile.
      const phase = Math.floor(time * 30);
      for (let x = 0; x < DMD_W; x++) {
        if ((x + phase) % 6 < 3) {
          b.set(x, 0, 2);
          b.set(DMD_W - 1 - x, DMD_H - 1, 2);
        }
      }
    }
    if (m.style === 'mission') {
      const w = Math.min(DMD_W, Math.round(t * 260));
      b.rect(Math.round(64 - w / 2), 0, w, 1, 1);
      b.rect(Math.round(64 - w / 2), DMD_H - 1, w, 1, 1);
    }
    const bigScale = DmdBuffer.fitScale(m.big, 2);
    if (m.small) {
      b.textFit(m.big, bigScale === 2 ? 3 : 6, 2, v, t);
      const small = m.small;
      const w = DmdBuffer.width(small, 1);
      if (w <= DMD_W - 2) b.text(small, 64, 23, 1, 2);
      else {
        // Défilement horizontal des textes longs.
        const span = w + DMD_W;
        const x = DMD_W - ((t * 60) % span);
        b.text(small, Math.round(x), 23, 1, 2, 'left');
      }
    } else {
      b.textFit(m.big, bigScale === 2 ? 9 : 12, 2, v, t);
    }
  }
}

/** Dessine le tampon sur un canvas : points ronds, halo, points éteints visibles. */
export class DmdView {
  private low: HTMLCanvasElement;
  private lctx: CanvasRenderingContext2D;
  private img: ImageData;
  private mask: HTMLCanvasElement | null = null;
  private color: [number, number, number] = [255, 160, 60];

  constructor(private canvas: HTMLCanvasElement) {
    this.low = document.createElement('canvas');
    this.low.width = DMD_W;
    this.low.height = DMD_H;
    this.lctx = this.low.getContext('2d')!;
    this.img = this.lctx.createImageData(DMD_W, DMD_H);
  }

  setColor(hex: string): void {
    const n = parseInt(hex.replace('#', ''), 16);
    this.color = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(DMD_W, Math.round(r.width * dpr));
    this.canvas.height = Math.max(DMD_H, Math.round(r.height * dpr));
    this.mask = null;
  }

  private buildMask(): HTMLCanvasElement {
    const m = document.createElement('canvas');
    m.width = this.canvas.width;
    m.height = this.canvas.height;
    const c = m.getContext('2d')!;
    const cw = m.width / DMD_W;
    const ch = m.height / DMD_H;
    c.fillStyle = '#07050a';
    c.fillRect(0, 0, m.width, m.height);
    c.globalCompositeOperation = 'destination-out';
    const r = Math.min(cw, ch) * 0.42;
    for (let y = 0; y < DMD_H; y++)
      for (let x = 0; x < DMD_W; x++) {
        c.beginPath();
        c.arc((x + 0.5) * cw, (y + 0.5) * ch, r, 0, Math.PI * 2);
        c.fill();
      }
    return m;
  }

  draw(buf: DmdBuffer): void {
    const [r, g, b] = this.color;
    const d = this.img.data;
    const levels = [0.07, 0.35, 0.65, 1];
    for (let i = 0; i < buf.px.length; i++) {
      const k = levels[buf.px[i]];
      d[i * 4] = r * k;
      d[i * 4 + 1] = g * k;
      d[i * 4 + 2] = b * k;
      d[i * 4 + 3] = 255;
    }
    this.lctx.putImageData(this.img, 0, 0);
    const ctx = this.canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.low, 0, 0, this.canvas.width, this.canvas.height);
    if (!this.mask) this.mask = this.buildMask();
    ctx.drawImage(this.mask, 0, 0);
  }
}
