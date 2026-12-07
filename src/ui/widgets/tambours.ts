import { h } from '../dom';
import { chiffres, NB_ROULEAUX, plafond } from './rouleaux';

/** Les dix chiffres, préparés une fois. */
const CHIFFRES: readonly string[] = Array.from({ length: 10 }, (_, d) => String(d));

/**
 * Compteur de partie : les tambours crème du fronton, arrêtés. Chaque tambour est une simple case
 * de texte peinte avec le fronton : quand le score change, seul le texte des tambours dont le
 * chiffre change est remplacé (une chaîne déjà prête), et rien d'autre. Ni canvas, ni bande qui
 * glisse, ni fenêtre découpée : au-dessus de la table, ces assemblages faisaient des calques de
 * plus que l'émulateur Android de la CI (rendu sans carte graphique) mettait des secondes à
 * peindre à l'ouverture de la partie. Le compteur porte `data-score` (le score) et son nom
 * accessible est le score ; les chiffres lus sont ceux des tambours.
 */
export class TamboursFixes {
  readonly el: HTMLElement;
  private readonly textes: Text[] = [];
  private readonly tampon = new Uint8Array(NB_ROULEAUX);
  private readonly vus = new Uint8Array(NB_ROULEAUX);
  private dernier = -1;

  constructor() {
    const cases: HTMLElement[] = [];
    for (let i = 0; i < NB_ROULEAUX; i++) {
      const t = document.createTextNode(CHIFFRES[0]);
      this.textes.push(t);
      // Un petit écart tous les trois tambours en partant de la droite : les milliers se lisent.
      cases.push(h('span', { class: (NB_ROULEAUX - i) % 3 === 0 && i > 0 ? 'tambour millier' : 'tambour' }, t));
    }
    this.el = h('div', { class: 'tambours', 'data-testid': 'rouleaux', 'data-score': '0', role: 'img', 'aria-label': '0 point' }, ...cases);
    this.dernier = 0;
  }

  set(score: number): void {
    const v = Math.min(plafond(NB_ROULEAUX), Math.max(0, Math.floor(score)));
    if (v === this.dernier) return;
    this.dernier = v;
    chiffres(v, this.tampon);
    for (let i = 0; i < NB_ROULEAUX; i++) {
      const d = this.tampon[i];
      if (d === this.vus[i]) continue;
      this.vus[i] = d;
      this.textes[i].data = CHIFFRES[d];
    }
    this.el.dataset.score = String(v);
    this.el.setAttribute('aria-label', `${v} point${v > 1 ? 's' : ''}`);
  }
}
