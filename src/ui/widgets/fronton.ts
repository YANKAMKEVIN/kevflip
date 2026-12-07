import { h } from '../dom';
import { TamboursFixes } from './tambours';

/**
 * Fronton de la table en jeu : voyants « bille en jeu » et afficheur à rouleaux du score.
 * `update()` est appelé à chaque image : il ne touche au DOM que si la bille ou le score change.
 */
export class Fronton {
  readonly el: HTMLElement;
  /** Tambours peints dans un canvas : en partie, le compteur ne change qu'avec le score. */
  readonly rouleaux = new TamboursFixes();
  private readonly voyants: HTMLElement[] = [];
  private bille = 0;

  constructor(billes: number) {
    for (let i = 1; i <= billes; i++) this.voyants.push(h('span', { class: 'voyant' }, String(i)));
    this.el = h(
      'div',
      { class: 'fronton-haut' },
      h('div', { class: 'billes', 'data-testid': 'billes' }, h('span', { class: 'gravure' }, 'Bille'), ...this.voyants),
      h('div', { class: 'compteur' }, this.rouleaux.el, h('span', { class: 'gravure' }, 'Points')),
    );
  }

  update(score: number, bille: number): void {
    this.rouleaux.set(score);
    if (bille === this.bille) return;
    this.bille = bille;
    for (let i = 0; i < this.voyants.length; i++) {
      const on = i + 1 === bille;
      this.voyants[i].classList.toggle('allume', on);
      if (on) this.voyants[i].setAttribute('aria-current', 'true');
      else this.voyants[i].removeAttribute('aria-current');
    }
  }
}
