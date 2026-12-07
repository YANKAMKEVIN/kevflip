import { h } from '../dom';
import { chiffres, NB_ROULEAUX, plafond } from './rouleaux';

/** Les dix chiffres, préparés une fois. */
const CHIFFRES: readonly string[] = Array.from({ length: 10 }, (_, d) => String(d));
/** Géométrie d'un tambour, en pixels CSS. */
const TW = 17;
const TH = 25;
const ECART = 2;
const MILLIER = 5;
const BORD = 4;

/**
 * Compteur de partie : les tambours crème du fronton, peints dans un petit canvas à chaque
 * changement de score, et à aucun autre moment. Même aspect que l'afficheur à rouleaux du titre
 * (`Rouleaux`), mais sans bandes de chiffres découpées dans le DOM : au-dessus de la table, cet
 * assemblage de fenêtres figeait l'émulateur Android de la CI (rendu sans carte graphique) dès
 * l'ouverture de la partie. Le canvas porte `data-score` (le score) et `data-lu` (les chiffres
 * réellement peints) ; son nom accessible est le score.
 */
export class TamboursFixes {
  readonly el: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly tampon = new Uint8Array(NB_ROULEAUX);
  private readonly x: number[] = [];
  private readonly largeur: number;
  private dernier = -1;

  constructor() {
    let x = BORD;
    for (let i = 0; i < NB_ROULEAUX; i++) {
      if ((NB_ROULEAUX - i) % 3 === 0 && i > 0) x += MILLIER;
      this.x.push(x);
      x += TW + ECART;
    }
    this.largeur = x - ECART + BORD;
    const hauteur = TH + 2 * BORD;
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    this.el = h('canvas', {
      class: 'tambours',
      'data-testid': 'rouleaux',
      'data-score': '0',
      role: 'img',
      'aria-label': '0 point',
      width: Math.round(this.largeur * dpr),
      height: Math.round(hauteur * dpr),
      style: `width:${this.largeur}px;height:${hauteur}px`,
    });
    // Canvas tenu en mémoire ordinaire (`willReadFrequently`), pas sur la carte graphique : peint
    // avec le fronton, il ne devient pas un calque composé de plus au-dessus de la table, qui en
    // entraînerait d'autres (inscriptions, plaques) pour respecter l'ordre d'empilement.
    this.ctx = this.el.getContext('2d', { willReadFrequently: true });
    this.ctx?.scale(dpr, dpr);
    this.set(0);
    // Chiffres repeints une fois la police du jeu prête (le premier dessin a pu se faire sans elle).
    void (typeof document !== 'undefined' ? document.fonts?.ready : undefined)?.then(() => {
      const v = this.dernier;
      this.dernier = -1;
      this.set(v);
    });
  }

  set(score: number): void {
    const v = Math.min(plafond(NB_ROULEAUX), Math.max(0, Math.floor(score)));
    if (v === this.dernier) return;
    this.dernier = v;
    chiffres(v, this.tampon);
    this.peindre();
    this.el.dataset.score = String(v);
    this.el.dataset.lu = this.tampon.join('');
    this.el.setAttribute('aria-label', `${v} point${v > 1 ? 's' : ''}`);
  }

  private peindre(): void {
    const c = this.ctx;
    if (!c) return;
    const hauteur = TH + 2 * BORD;
    c.fillStyle = '#050505';
    c.fillRect(0, 0, this.largeur, hauteur);
    c.fillStyle = '#d7dbe0';
    c.fillRect(0, 0, this.largeur, 1.5);
    c.fillStyle = '#6c727a';
    c.fillRect(0, hauteur - 1.5, this.largeur, 1.5);
    c.font = `800 ${Math.round(TH * 0.8)}px Outfit, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < NB_ROULEAUX; i++) {
      const x = this.x[i];
      // Le galbe du tambour : sombre en haut et en bas, clair au milieu (bandes pleines, sans dégradé).
      c.fillStyle = '#8a8578';
      c.fillRect(x, BORD, TW, TH);
      c.fillStyle = '#d9d2bf';
      c.fillRect(x, BORD + 3, TW, TH - 6);
      c.fillStyle = '#f3ecd8';
      c.fillRect(x, BORD + 6, TW, TH - 12);
      c.fillStyle = '#121212';
      c.fillText(CHIFFRES[this.tampon[i]], x + TW / 2, BORD + TH / 2 + 1);
    }
  }
}
