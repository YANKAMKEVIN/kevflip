import { h } from '../dom';

/**
 * Rangée d'ampoules en chenillard : trois calques d'ampoules décalés d'un tiers, allumés à tour de
 * rôle. Seule l'opacité des calques est animée (voir `skin/chenillard.css`) ; rien ne tourne en
 * JavaScript. Purement décoratif : caché aux lecteurs d'écran.
 */
export function chenillard(cls = ''): HTMLElement {
  return h('span', { class: `chenillard ${cls}`.trim(), 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('i', {}));
}
