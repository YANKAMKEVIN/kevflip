import type { App, ScreenName } from '../../app/app';
import { fmtDuration, fmtScore } from '../../core/format';
import { ACHIEVEMENTS } from '../../meta/achievements';
import { bestScore, isUnlocked, records } from '../../meta/progression';
import { allTables, getTable } from '../../tables/index';
import { artBg, artUrl } from '../art';
import { button, h, setScreen } from '../dom';

function backBar(app: App, title: string): HTMLElement {
  return h('header', { class: 'bar' }, button('‹ Retour', () => app.go('title'), { testid: 'back', cls: 'ghost' }), h('h2', {}, title), h('span', { class: 'bar-spacer' }));
}

/**
 * Accueil : un seul gros bouton d'action sous le pouce (« Jouer » ou « Reprendre »), qui mène droit
 * à la table. Tables, records, succès, aide et réglages restent en boutons discrets en bas d'écran.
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
    h('span', { class: 'cta-label' }, resume ? 'Reprendre' : 'Jouer'),
    h('span', { class: 'cta-sub' }, resume ? `${table.name} · bille ${resume.ball}` : table.name),
  );
  const link = (label: string, screen: ScreenName): HTMLButtonElement => button(label, () => app.go(screen), { testid: screen, cls: 'quiet' });
  const screen = h(
    'section',
    { class: 'screen title-screen', style: artBg('titre', 0.35) },
    h(
      'div',
      { class: 'title-top' },
      h('h1', { class: 'logo', 'data-testid': 'logo' }, h('span', { class: 'logo-kev' }, 'KEV'), h('span', { class: 'logo-flip' }, 'FLIP')),
      h('p', { class: 'tagline' }, 'Quatre tables peintes. Une bille d’argent.'),
      p.stats.games ? h('p', { class: 'title-stats' }, `${p.stats.games} partie${p.stats.games > 1 ? 's' : ''} · ${fmtDuration(p.playTime)} de jeu · ${p.achievements.length}/${ACHIEVEMENTS.length} succès`) : null,
      app.notice ? h('p', { class: 'notice', 'data-testid': 'notice' }, app.notice) : null,
    ),
    h('div', { class: 'title-cta' }, cta),
    h('nav', { class: 'title-nav', 'aria-label': 'Menu' }, link('Tables', 'tables'), link('Records', 'records'), link('Succès', 'achievements'), link('Aide', 'howto'), link('Réglages', 'settings')),
  );
  app.notice = null;
  app.root.append(screen);
}

/** Jauge vers l'ouverture d'une table : ton meilleur score sur la table requise / objectif. */
export function unlockProgress(best: number, goal: number): HTMLElement {
  const ratio = goal > 0 ? Math.max(0, Math.min(1, best / goal)) : 0;
  const pct = Math.floor(ratio * 100);
  return h(
    'div',
    { class: 'unlock', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct, 'data-testid': 'unlock-progress' },
    h('div', { class: 'unlock-bar' }, h('div', { class: 'unlock-fill', style: `width:${pct}%` })),
    h('span', { class: 'unlock-text' }, best > 0 ? `${fmtScore(best)} / ${fmtScore(goal)}` : `0 / ${fmtScore(goal)}`),
  );
}

export function renderTables(app: App): void {
  setScreen('tables');
  const p = app.profile;
  const cards = allTables().map((t) => {
    const open = isUnlocked(p, t.id);
    const best = bestScore(p, t.id);
    const req = t.unlock ? `Fais ${fmtScore(t.unlock.score)} points sur ${getTable(t.unlock.table).name} pour l’ouvrir.` : '';
    const portrait = artUrl(t.portrait);
    return h(
      'article',
      {
        class: `table-card ${open ? '' : 'locked'}`,
        style: `--accent:${t.theme.primary};--accent2:${t.theme.secondary}`,
        'data-testid': `table-${t.id}`,
        tabindex: 0,
        onclick: () => {
          if (!open) return;
          app.audio.unlock();
          p.lastTable = t.id;
          app.go('game', t.id);
        },
        onkeydown: (e: Event) => {
          if ((e as KeyboardEvent).key === 'Enter' && open) app.go('game', t.id);
        },
      },
      h('div', { class: 'card-art', style: portrait ? `background-image:url('${portrait}')` : `background:radial-gradient(circle,${t.theme.primary},#0b0818)` }),
      h(
        'div',
        { class: 'card-body' },
        h('p', { class: 'card-sub' }, t.subtitle),
        h('h3', {}, t.name),
        h('p', { class: 'card-line' }, `« ${t.guardianLine} » — ${t.guardian}`),
        h('p', { class: 'card-best' }, open ? (best ? `Ton record : ${fmtScore(best)}` : 'Pas encore de record') : req),
        open || !t.unlock ? null : unlockProgress(bestScore(p, t.unlock.table), t.unlock.score),
        open ? h('span', { class: 'card-cta' }, 'Jouer ›') : h('span', { class: 'card-lock' }, '🔒 Verrouillée'),
      ),
    );
  });
  app.root.append(h('section', { class: 'screen tables-screen', style: artBg('titre', 0.75) }, backBar(app, 'Choisis ta table'), h('div', { class: 'table-cards' }, ...cards)));
}

export function renderRecords(app: App, tableId?: string): void {
  setScreen('records');
  const current = tableId ?? app.profile.lastTable ?? 'lagon';
  const tab = (label: string, id: string): HTMLButtonElement => {
    const b = button(label, () => app.go('records', id), { testid: `rec-tab-${id}`, cls: id === current ? 'tab active' : 'tab' });
    b.setAttribute('aria-pressed', String(id === current));
    return b;
  };
  const tabs = h(
    'div',
    { class: 'tabs' },
    ...allTables().map((t) => tab(t.name.replace(/^(Le |La )/, ''), t.id)),
  );
  const t = getTable(current);
  const list = records(app.profile, current);
  const rows = list.map((r, i) =>
    h('li', { class: `rec ${r.date ? 'mine' : ''}` }, h('span', { class: 'rank' }, `${i + 1}`), h('span', { class: 'ini' }, r.initials), h('span', { class: 'sc' }, fmtScore(r.score)), h('span', { class: 'dt' }, r.date ? `★ ${new Date(r.date).toLocaleDateString('fr-FR')}` : 'maison')),
  );
  const st = app.profile.stats;
  const stats = h(
    'dl',
    { class: 'stats' },
    ...(
      [
        ['Parties', st.games],
        ['Points cumulés', fmtScore(st.totalScore)],
        ['Rampes', st.ramps],
        ['Jackpots', st.jackpots],
        ['Multibilles', st.multiballs],
        ['Missions', st.missions],
        ['Modes finaux', st.wizards],
        ['Meilleur combo', st.bestCombo ? `x${st.bestCombo}` : '—'],
      ] as [string, string | number][]
    ).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))]),
  );
  app.root.append(
    h(
      'section',
      { class: 'screen records-screen', style: artBg(t.art, 0.8) },
      backBar(app, 'Records'),
      tabs,
      h('div', { class: 'panel' }, h('h3', { style: `color:${t.theme.secondary}` }, t.name), h('ol', { class: 'rec-list', 'data-testid': 'rec-list' }, ...rows)),
      h('div', { class: 'panel' }, h('h3', {}, 'Statistiques'), stats),
    ),
  );
}

export function renderAchievements(app: App): void {
  setScreen('achievements');
  const got = new Set(app.profile.achievements);
  const items = ACHIEVEMENTS.map((a) => h('li', { class: `ach ${got.has(a.id) ? 'got' : ''}`, 'data-testid': `ach-${a.id}` }, h('span', { class: 'ach-ico' }, got.has(a.id) ? '★' : '☆'), h('div', {}, h('strong', {}, a.name), h('p', {}, a.desc))));
  app.root.append(
    h('section', { class: 'screen ach-screen', style: artBg('titre', 0.85) }, backBar(app, `Succès ${got.size}/${ACHIEVEMENTS.length}`), h('ul', { class: 'ach-grid' }, ...items)),
  );
}

export function renderSettings(app: App, mode: 'menu' | 'pause', container?: HTMLElement, onBack?: () => void): void {
  if (mode === 'menu') setScreen('settings');
  const s = app.settings;
  const slider = (label: string, key: 'master' | 'music' | 'sfx'): HTMLElement =>
    h(
      'label',
      { class: 'set-row' },
      h('span', {}, label),
      h('input', {
        type: 'range',
        min: 0,
        max: 100,
        value: Math.round(s[key] * 100),
        'data-testid': `vol-${key}`,
        oninput: (e: Event) => {
          s[key] = Number((e.target as HTMLInputElement).value) / 100;
          app.saveSettings();
        },
      }),
    );
  const toggle = (label: string, get: () => boolean, set: (v: boolean) => void, id: string): HTMLElement =>
    h(
      'label',
      { class: 'set-row' },
      h('span', {}, label),
      h('input', {
        type: 'checkbox',
        checked: get(),
        'data-testid': id,
        onchange: (e: Event) => {
          set((e.target as HTMLInputElement).checked);
          app.saveSettings();
        },
      }),
    );
  const select = <T extends string | number>(label: string, value: T, options: [T, string][], set: (v: T) => void, id: string): HTMLElement =>
    h(
      'label',
      { class: 'set-row' },
      h('span', {}, label),
      h(
        'select',
        {
          'data-testid': id,
          onchange: (e: Event) => {
            const raw = (e.target as HTMLSelectElement).value;
            const opt = options.find(([v]) => String(v) === raw);
            if (opt) set(opt[0]);
            app.saveSettings();
          },
        },
        ...options.map(([v, l]) => h('option', { value: String(v), selected: v === value }, l)),
      ),
    );
  const back = onBack ?? (() => app.go('title'));
  const panel = h(
    'div',
    { class: 'panel settings' },
    slider('Volume général', 'master'),
    slider('Musique', 'music'),
    slider('Effets', 'sfx'),
    select('Billes par partie', s.balls, [[3, '3 billes'], [5, '5 billes']], (v) => (s.balls = v), 'balls'),
    select('Qualité graphique', s.quality, [['auto', 'Automatique'], ['haute', 'Haute'], ['basse', 'Économie (mobile)']], (v) => (s.quality = v), 'quality'),
    toggle('Vibrations', () => s.vibration, (v) => (s.vibration = v), 'vibration'),
    toggle('Afficher les images/s', () => s.showFps, (v) => (s.showFps = v), 'fps'),
    mode === 'menu'
      ? button(
          'Effacer ma progression',
          () => {
            if (!confirmReset(panel)) return;
            app.store.reset();
            app.profile = app.store.read().profile;
            app.go('title');
          },
          { testid: 'reset', cls: 'danger' },
        )
      : null,
  );
  const screen = h('section', { class: mode === 'menu' ? 'screen settings-screen' : 'overlay-panel', style: mode === 'menu' ? artBg('titre', 0.85) : '' }, h('header', { class: 'bar' }, button('‹ Retour', back, { testid: 'settings-back', cls: 'ghost' }), h('h2', {}, 'Réglages'), h('span', { class: 'bar-spacer' })), panel);
  (container ?? app.root).append(screen);
}

/** Confirmation en deux temps sans boîte de dialogue bloquante. */
function confirmReset(panel: HTMLElement): boolean {
  if (panel.dataset.confirm === '1') return true;
  panel.dataset.confirm = '1';
  const btn = panel.querySelector('[data-testid=reset]');
  if (btn) btn.textContent = 'Toucher encore pour confirmer';
  return false;
}

export function renderHowto(app: App): void {
  setScreen('howto');
  const sec = (title: string, ...lines: string[]): HTMLElement => h('div', { class: 'panel' }, h('h3', {}, title), h('ul', {}, ...lines.map((l) => h('li', {}, l))));
  app.root.append(
    h(
      'section',
      { class: 'screen howto-screen', style: artBg('titre', 0.85) },
      backBar(app, 'Comment jouer'),
      h(
        'div',
        { class: 'howto-grid' },
        sec('Commandes', 'Batteur gauche : Maj gauche, Z, A ou ←', 'Batteur droit : Maj droite, M, L ou →', 'Lanceur : maintiens Espace, Entrée ou ↓ puis relâche', 'Secouer : X (gauche) et N ou ↑ (droite)', 'Pause : Échap ou P'),
        sec('Sur téléphone', 'Touche la moitié gauche ou droite de l’écran pour les batteurs', 'Bille sur le lanceur : maintiens la moitié droite, relâche pour tirer', 'Bouton ⇆ en haut : secouer la table'),
        sec('Règles', 'Allume les trois passages du haut pour augmenter le bonus (jusqu’à x6)', 'Skill shot : au lancement, vise le passage qui clignote', 'Fais tomber toute la banque de cibles pour allumer le verrou, puis vise le trou : trois billes verrouillées = multibille', 'En multibille, les flèches qui clignotent donnent un jackpot, trois jackpots allument le super jackpot', 'Le trou lance aussi les missions ; cinq missions réussies ouvrent le mode final', 'Rampes et orbites enchaînées vite : combos', 'Trop secouer : TILT, bonus perdu'),
        sec('Sauvegarde', 'Records, statistiques et succès sont gardés sur cet appareil', 'Une partie quittée reprend au début de la bille en cours'),
      ),
    ),
  );
}
