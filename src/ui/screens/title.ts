import type { App, ScreenName } from '../../app/app';
import { fmtDuration, fmtScore } from '../../core/format';
import { ACHIEVEMENTS } from '../../meta/achievements';
import { bestScore, isUnlocked } from '../../meta/progression';
import { getTable } from '../../tables/index';
import { artUrl } from '../art';
import { button, h, setScreen } from '../dom';
import { chenillard } from '../widgets/chenillard';
import { Rouleaux } from '../widgets/rouleaux';

/** Le verbe du jeu : on ne « joue » pas, on lance la bille. */
export const VERBE = 'Lancer';
export const VERBE_ENCORE = 'Relancer';

/**
 * Accueil : le flipper vu de face. En haut le fronton (enseigne à ampoules, glace peinte, compteur
 * à rouleaux du record) ; en bas la caisse laquée et sa porte : un seul bouton d'action sous le
 * pouce (« Lancer » ou « Reprendre »), qui mène droit à la table. Tables, records, succès, aide
 * et réglages sont des plaques chromées en bas d'écran.
 */
export function renderTitle(app: App): void {
  setScreen('title');
  const p = app.profile;
  const resume = p.resume;
  const table = getTable(resume ? resume.tableId : isUnlocked(p, p.lastTable) ? p.lastTable : 'lagon');
  const play = (): void => {
    app.audio.unlock();
    if (resume) app.resume();
    else app.go('game', table.id);
  };
  const cta = h(
    'button',
    { class: 'btn primary cta', 'data-testid': resume ? 'resume' : 'play', onclick: play },
    h('span', { class: 'cta-label' }, resume ? 'Reprendre' : VERBE),
    h('span', { class: 'cta-sub' }, resume ? `${table.name} · bille ${resume.ball}` : table.name),
  );
  const link = (label: string, screen: ScreenName): HTMLButtonElement => button(label, () => app.go(screen), { testid: screen, cls: 'quiet' });
  const best = bestScore(p, table.id);
  const record = new Rouleaux(undefined, `Record sur ${table.name} : ${fmtScore(best)}`);
  record.set(best);
  const glace = artUrl('titre');
  const screen = h(
    'section',
    { class: 'screen title-screen' },
    h(
      'div',
      { class: 'meuble' },
      h(
        'div',
        { class: 'caisson' },
        h(
          'div',
          { class: 'enseigne' },
          chenillard(),
          h('h1', { class: 'logo', 'data-testid': 'logo' }, h('span', { class: 'logo-kev' }, 'KEV'), h('span', { class: 'logo-flip' }, 'FLIP')),
          h('p', { class: 'tagline' }, 'Quatre tables peintes. Une bille d’argent.'),
          chenillard('envers'),
        ),
        h('div', { class: 'glace', style: glace ? `background-image:url('${glace}')` : '' }, app.notice ? h('p', { class: 'notice', 'data-testid': 'notice' }, app.notice) : null),
        h(
          'div',
          { class: 'tableau' },
          h('div', { class: 'compteur' }, h('span', { class: 'gravure' }, 'Record'), record.el),
          p.stats.games
            ? h('p', { class: 'title-stats' }, `${p.stats.games} partie${p.stats.games > 1 ? 's' : ''} · ${fmtDuration(p.playTime)} de jeu · ${p.achievements.length}/${ACHIEVEMENTS.length} succès`)
            : h('p', { class: 'title-stats' }, 'Première partie : la bille t’attend.'),
        ),
      ),
      h('div', { class: 'caisse', 'aria-hidden': 'true' }),
      h('div', { class: 'title-cta' }, h('div', { class: 'porte' }, cta)),
      h('nav', { class: 'title-nav', 'aria-label': 'Menu' }, link('Tables', 'tables'), link('Records', 'records'), link('Succès', 'achievements'), link('Aide', 'howto'), link('Réglages', 'settings')),
    ),
  );
  app.notice = null;
  app.root.append(screen);
}
