import { HAND_PATH, HAND_TIP, type GuideView } from '../meta/guide';
import { h } from './dom';

const SVG = 'http://www.w3.org/2000/svg';
const HAND_SIZE = 64;

function handSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${HAND_SIZE} ${HAND_SIZE}`);
  svg.setAttribute('class', 'guide-hand');
  svg.setAttribute('data-testid', 'guide-hand');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', HAND_PATH);
  svg.append(path);
  return svg;
}

/**
 * Calque du premier geste, posé sur la table : voile sombre percé d'un rond de lumière, anneaux
 * sur les cibles, main fantôme et consigne. Il ne prend aucun toucher (`pointer-events: none`) :
 * le doigt posé « à travers » la main atteint la zone de jeu.
 */
export class GuideLayer {
  readonly el: HTMLElement;
  private veil = h('div', { class: 'guide-veil' });
  private rings = h('div', { class: 'guide-rings' });
  private hand = handSvg();
  private text = h('p', { class: 'guide-text', 'data-testid': 'guide-text', role: 'status' });
  private key = '';

  constructor() {
    this.el = h('div', { class: 'guide', 'data-testid': 'guide', hidden: true }, this.veil, this.rings, this.hand, this.text);
  }

  get shown(): boolean {
    return !this.el.hidden;
  }

  /**
   * Affiche l'étape (ou masque le calque si `view` est nul). `scale` et `ox`/`oy` placent les
   * coordonnées de la table dans la zone de jeu (pixels CSS).
   */
  update(view: GuideView | null, scale: number, ox: number, oy: number): void {
    if (!view) {
      if (!this.el.hidden) this.el.hidden = true;
      this.key = '';
      return;
    }
    const key = `${view.step}:${view.text}:${scale.toFixed(4)}:${ox.toFixed(1)}:${oy.toFixed(1)}`;
    if (key === this.key) return;
    this.key = key;
    const px = (x: number, y: number): [number, number] => [ox + x * scale, oy + y * scale];
    this.el.hidden = false;
    this.el.dataset.step = view.step;
    const spot = view.spots[0];
    const [sx, sy] = px(spot.x, spot.y);
    this.veil.hidden = !view.veil;
    this.veil.style.setProperty('--gx', `${sx.toFixed(1)}px`);
    this.veil.style.setProperty('--gy', `${sy.toFixed(1)}px`);
    this.veil.style.setProperty('--gr', `${(spot.r * scale).toFixed(1)}px`);
    this.rings.replaceChildren(
      ...view.spots.map((s) => {
        const [x, y] = px(s.x, s.y);
        const d = s.r * scale * 2;
        return h('span', { class: 'guide-ring', style: `left:${(x - d / 2).toFixed(1)}px;top:${(y - d / 2).toFixed(1)}px;width:${d.toFixed(1)}px;height:${d.toFixed(1)}px` });
      }),
    );
    const [hx, hy] = px(view.hand.x, view.hand.y);
    this.hand.style.left = `${(hx - HAND_TIP.x).toFixed(1)}px`;
    this.hand.style.top = `${(hy - HAND_TIP.y).toFixed(1)}px`;
    if (this.text.textContent !== view.text) this.text.textContent = view.text;
    if (view.textAt === 'haut') {
      this.text.style.top = `${(oy + 10).toFixed(1)}px`;
      this.text.style.bottom = 'auto';
    } else {
      const top = Math.min(...view.spots.map((s) => px(s.x, s.y - s.r)[1]));
      this.text.style.top = 'auto';
      this.text.style.bottom = `calc(100% - ${(top - 12).toFixed(1)}px)`;
    }
  }
}
