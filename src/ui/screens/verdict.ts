import type { App } from '../../app/app';
import { fmtScore } from '../../core/format';
import { achievementById } from '../../meta/achievements';
import { verdict } from '../../meta/praise';
import { addRecord, nextGoal, recordGame, recordRank } from '../../meta/progression';
import type { GameSummary } from '../../rules/types';
import { getTable } from '../../tables/index';
import type { TableDef } from '../../tables/types';
import { button, h } from '../dom';
import { VERBE_ENCORE } from './title';

const plural = (n: number, word: string): string => `${n} ${word}${n > 1 ? 's' : ''}`;

/**
 * Écran de fin de partie. Les éléments arrivent en file (un toutes les 300 ms, voir `.stag`) :
 * titre, score, phrase qui nomme la performance, succès, table ouverte, et la prochaine
 * récompense en dernier. Les boutons sont là tout de suite : rejouer se fait en un toucher.
 * Enregistre la partie dans le profil (statistiques, succès, déblocages).
 */
export function renderVerdict(app: App, def: TableDef, summary: GameSummary): HTMLElement {
  const score = summary.score;
  const rank = recordRank(app.profile, def.id, score);
  const news = recordGame(app.profile, summary);
  const goal = nextGoal(app.profile, def.id, score);
  app.save();
  const v = verdict({ summary, rank, unlocked: news.unlocked.length, games: app.profile.stats.games, goal });
  const achList = news.achievements.map((id) => achievementById(id)).filter((a) => !!a);

  let i = 0;
  const stag = <T extends HTMLElement>(el: T): T => {
    el.classList.add('stag');
    el.style.setProperty('--i', String(i++));
    return el;
  };
  const head = stag(h('div', { class: 'over-head' }, h('p', { class: 'muted' }, def.name), h('h2', { 'data-testid': 'verdict-title' }, v.title)));
  const panel = h(
    'div',
    { class: `overlay-panel over-panel ${v.win ? 'win' : 'fail'}`, 'data-testid': 'verdict', 'data-verdict': v.win ? 'victoire' : 'defaite' },
    head,
    stag(h('p', { class: 'final-score', 'data-testid': 'final-score', 'aria-label': fmtScore(score) }, ...tambours(fmtScore(score)))),
    stag(h('p', { class: 'verdict-line', 'data-testid': 'verdict-line' }, v.line)),
    v.win
      ? stag(h('div', { class: 'over-stats' }, h('span', {}, plural(summary.missions, 'mission')), h('span', {}, plural(summary.ramps, 'rampe')), h('span', {}, plural(summary.jackpots, 'jackpot')), h('span', {}, `combo x${Math.max(1, summary.maxCombo)}`)))
      : null,
    achList.length ? stag(h('div', { class: 'news' }, h('h4', {}, 'Succès débloqués'), ...achList.map((a) => h('p', { class: 'ach-new' }, `★ ${a!.name}`)))) : null,
    news.unlocked.length ? stag(h('div', { class: 'news unlock', 'data-testid': 'unlocked' }, ...news.unlocked.map((id) => h('p', {}, `Nouvelle table ouverte : ${getTable(id).name}`)))) : null,
    stag(h('p', { class: 'verdict-next', 'data-testid': 'verdict-next' }, h('span', { class: 'next-ico', 'aria-hidden': 'true' }, '➜'), v.next)),
  );
  panel.style.setProperty('--n', String(i));
  const actions = h(
    'div',
    { class: 'over-actions' },
    button(VERBE_ENCORE, () => app.go('game', def.id), { testid: 'replay', cls: 'primary' }),
    h('div', { class: 'over-links' }, button('Changer de table', () => app.go('tables'), { testid: 'to-tables', cls: 'quiet' }), button('Menu', () => app.go('title'), { testid: 'to-title', cls: 'quiet' })),
  );
  panel.append(rank >= 0 ? initialsEntry(app, def.id, rank, score, actions) : actions);
  return panel;
}

/** Le score final sur des rouleaux arrêtés : un tambour par chiffre, les milliers séparés. */
function tambours(txt: string): HTMLElement[] {
  return [...txt].map((c) => (/\d/.test(c) ? h('span', { class: 'tambour' }, c) : h('span', { class: 'ecart' }, c)));
}

/** Saisie des initiales quand le score entre au tableau ; les actions suivent une fois le record inscrit. */
function initialsEntry(app: App, tableId: string, rank: number, score: number, actions: HTMLElement): HTMLElement {
  const letters = (app.profile.lastInitials + 'AAA').slice(0, 3).split('');
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const slots = letters.map((_, i) => {
    const el = h('span', { class: 'ini-letter', 'data-testid': `ini-${i}` }, letters[i]);
    const shift = (d: number): void => {
      const k = (ABC.indexOf(letters[i]) + d + ABC.length) % ABC.length;
      letters[i] = ABC[k];
      el.textContent = letters[i];
    };
    return h('div', { class: 'ini-slot' }, h('button', { class: 'ini-btn', onclick: () => shift(-1), 'aria-label': 'Lettre précédente' }, '▲'), el, h('button', { class: 'ini-btn', onclick: () => shift(1), 'aria-label': 'Lettre suivante' }, '▼'));
  });
  const box = h(
    'div',
    { class: 'initials', 'data-testid': 'initials' },
    h('h4', {}, `Nouveau record · ${rank + 1}${rank === 0 ? 're' : 'e'} place !`),
    h('div', { class: 'ini-row' }, ...slots),
    button(
      'Valider',
      () => {
        addRecord(app.profile, tableId, letters.join(''), score);
        app.save();
        box.replaceWith(h('p', { class: 'saved', 'data-testid': 'record-saved' }, `✓ Record enregistré : ${letters.join('')}`), actions);
      },
      { testid: 'ini-ok', cls: 'primary' },
    ),
  );
  return box;
}
