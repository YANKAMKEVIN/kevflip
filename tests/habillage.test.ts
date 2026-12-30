// Habillage « flipper électromécanique » : afficheur à rouleaux, verbe du jeu, police embarquée,
// composants du moule commun bannis, cibles tactiles et mouvement réduit.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GLYPHES_CANVAS, POLICES_CANVAS, prechargerPolices } from '../src/ui/polices';
import { chiffres, NB_ROULEAUX, PAS_EM, plafond, POSITIONS } from '../src/ui/widgets/rouleaux';

const lire = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const SKIN = new URL('../src/ui/skin/', import.meta.url);
const feuilles = readdirSync(SKIN).filter((f) => f.endsWith('.css'));
const css = feuilles.map((f) => readFileSync(new URL(f, SKIN), 'utf8')).join('\n');
/** Bloc de déclarations d'un sélecteur exact (première occurrence). */
const bloc = (sel: string): string => {
  const m = css.match(new RegExp(`(?:^|\\n)${sel.replace(/[.[\]:()'=*+]/g, '\\$&')} \\{([^}]*)\\}`));
  if (!m) throw new Error(`règle introuvable : ${sel}`);
  return m[1];
};
const px = (decl: string, prop: string): number => Number(decl.match(new RegExp(`(?:^|\\s)${prop}: (\\d+)px`))?.[1] ?? NaN);

describe('afficheur à rouleaux', () => {
  it('donne un chiffre par rouleau, du plus fort au plus faible', () => {
    expect([...chiffres(0, new Uint8Array(8))]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect([...chiffres(24_770, new Uint8Array(8))]).toEqual([0, 0, 0, 2, 4, 7, 7, 0]);
    expect([...chiffres(12_345_678, new Uint8Array(8))]).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...chiffres(905.9, new Uint8Array(3))]).toEqual([9, 0, 5]);
  });

  it('reste au plafond au-delà de sa capacité et à zéro pour un score invalide', () => {
    expect(plafond(NB_ROULEAUX)).toBe(99_999_999);
    expect([...chiffres(1e12, new Uint8Array(4))]).toEqual([9, 9, 9, 9]);
    expect([...chiffres(-5, new Uint8Array(3))]).toEqual([0, 0, 0]);
    expect([...chiffres(NaN, new Uint8Array(3))]).toEqual([0, 0, 0]);
  });

  it('écrit dans le tampon reçu, sans en créer un autre', () => {
    const out = new Uint8Array(8);
    expect(chiffres(42, out)).toBe(out);
  });

  it('prépare une fois les dix positions : une translation par chiffre, au pas de la bande', () => {
    expect(POSITIONS).toHaveLength(10);
    expect(POSITIONS[0]).toBe('translateY(0em)');
    expect(POSITIONS[3]).toBe(`translateY(-${(3 * PAS_EM).toFixed(1)}em)`);
    expect(new Set(POSITIONS).size).toBe(10);
    expect(bloc('.rouleau-bande span')).toContain(`height: ${PAS_EM}em`);
    expect(bloc('.rouleau')).toContain(`height: ${PAS_EM}em`);
  });

  it('ne s’anime que par transform, et ne construit rien dans set()', () => {
    expect(bloc('.rouleau-bande')).toMatch(/transition: transform [\d.]+s/);
    const src = lire('ui/widgets/rouleaux.ts');
    const set = src.slice(src.indexOf('  set(score: number): void {'));
    expect(set).toContain('if (v === this.dernier) return;');
    expect(set).toContain('this.bandes[i].style.transform = POSITIONS[d];');
    expect(set).not.toMatch(/\bnew |\[\s*\.\.\.|\.map\(|\.split\(|innerHTML|createElement|`/);
  });

  it('tourne en jeu : le fronton est mis à jour à chaque image, sans toucher au DOM si rien ne change', () => {
    expect(lire('ui/screens/play.ts')).toContain('this.fronton.update(g.score, g.ball);');
    const src = lire('ui/widgets/fronton.ts');
    expect(src).toContain('if (bille === this.bille) return;');
  });
});

describe('le verbe du jeu', () => {
  it('on lance la bille : « Lancer » à l’accueil et sur les tables, « Relancer » en fin de partie', () => {
    const titre = lire('ui/screens/title.ts');
    expect(titre).toContain("export const VERBE = 'Lancer';");
    expect(titre).toContain("export const VERBE_ENCORE = 'Relancer';");
    expect(titre).toContain("resume ? 'Reprendre' : VERBE");
    expect(lire('ui/screens/menus.ts')).toContain('`${VERBE} ›`');
    expect(lire('ui/screens/verdict.ts')).toContain("button(VERBE_ENCORE, () => app.go('game', def.id), { testid: 'replay', cls: 'primary' })");
  });

  it('plus aucun bouton « Jouer » ou « Rejouer » dans l’interface', () => {
    for (const f of ['ui/screens/title.ts', 'ui/screens/menus.ts', 'ui/screens/verdict.ts', 'ui/screens/play.ts']) {
      expect(lire(f), f).not.toMatch(/'(Jouer|Rejouer)( ›)?'/);
    }
  });
});

describe('lettrage', () => {
  it('Monoton est embarquée dans le dépôt avec sa licence, sans appel extérieur', () => {
    expect(existsSync(new URL('../src/assets/fonts/monoton-latin-400-normal.woff2', import.meta.url))).toBe(true);
    expect(readFileSync(new URL('../src/assets/fonts/Monoton-OFL.txt', import.meta.url), 'utf8')).toContain('SIL Open Font License');
    expect(css).toContain("src: url('../../assets/fonts/monoton-latin-400-normal.woff2') format('woff2');");
    expect(css).not.toMatch(/https?:\/\//);
  });

  it('le néon sert au logo et aux titres d’écran', () => {
    expect(bloc('.logo')).toContain('var(--neon)');
    expect(bloc('.bar h2')).toContain('var(--neon)');
    expect(bloc('.overlay-panel h2')).toContain('var(--neon)');
  });
});

describe('matière et moule commun', () => {
  it('le bouton est une plaque chromée à angles vifs, jamais une pastille dorée arrondie', () => {
    const btn = bloc('.btn');
    expect(btn).toContain('background: var(--tole);');
    expect(px(btn, 'border-radius')).toBeLessThanOrEqual(4);
    expect(px(bloc('.btn.primary'), 'border-radius')).toBeLessThanOrEqual(6);
    expect(css).not.toMatch(/linear-gradient\(135deg, var\(--gold\)/);
    expect(css).not.toMatch(/border-radius: (1[2-9]|[2-9]\d|\d{3,})px(?! 1[2-9]px 6px 6px)/);
  });

  it('aucun flou d’arrière-plan ni filtre coûteux dans l’interface', () => {
    expect(css).not.toContain('backdrop-filter');
    expect(css).not.toMatch(/filter: (blur|drop-shadow)/);
  });

  it('l’accueil n’est plus une affiche plein écran : la peinture est sous la glace du fronton', () => {
    const titre = lire('ui/screens/title.ts');
    expect(titre).not.toContain('artBg(');
    expect(titre).toContain("class: 'glace'");
    expect(bloc('.logo')).not.toContain('text-align: center');
  });

  it('les animations ne touchent que transform et opacity', () => {
    for (const m of css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)) {
      const props = [...m[1].matchAll(/^\s+([a-z-]+):/gm)].map((p) => p[1]);
      expect(props.every((p) => p === 'transform' || p === 'opacity'), m[0].slice(0, 40)).toBe(true);
    }
    for (const m of css.matchAll(/transition:\s*([^;]+);/g)) expect(m[1]).toMatch(/^(transform|opacity|none)/);
  });
});

describe('cibles tactiles et repos', () => {
  it('chaque bouton fait au moins 48 px', () => {
    expect(px(bloc('.btn'), 'min-height')).toBeGreaterThanOrEqual(48);
    for (const sel of ['.hud-btn', '.ini-btn']) {
      const b = bloc(sel);
      expect(px(b, 'width'), sel).toBeGreaterThanOrEqual(48);
      expect(px(b, 'height'), sel).toBeGreaterThanOrEqual(48);
    }
    expect(px(bloc(".set-row input[type='range']"), 'height')).toBeGreaterThanOrEqual(48);
    expect(px(bloc('.set-row select'), 'min-height')).toBeGreaterThanOrEqual(48);
    expect(px(bloc('.set-row'), 'min-height')).toBeGreaterThanOrEqual(48);
  });

  it('aucun texte sous 12 px', () => {
    const tailles = [...css.matchAll(/font(?:-size)?:[^;]*?(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
    expect(tailles.length).toBeGreaterThan(20);
    expect(Math.min(...tailles)).toBeGreaterThanOrEqual(12);
  });

  it('mouvement réduit : ampoules fixes, rouleaux sans glissement, file sans délai', () => {
    const repos = readFileSync(new URL('repos.css', SKIN), 'utf8');
    expect(repos).toContain('@media (prefers-reduced-motion: reduce)');
    expect(repos).toMatch(/\.chenillard i \{\s*animation: none;/);
    expect(repos).toMatch(/\.rouleau-bande \{\s*transition: none;/);
    expect(repos).toMatch(/\.stag \{\s*animation: none;/);
  });

  it('le chenillard est décoratif (caché aux lecteurs d’écran) et n’anime que l’opacité', () => {
    expect(lire('ui/widgets/chenillard.ts')).toContain("'aria-hidden': 'true'");
    expect(bloc('.title-screen .chenillard i')).toMatch(/animation: chenillard [\d.]+s steps\(1, end\) \d;/);
  });

  it('le chenillard ne tourne que quelques tours, au titre : ampoules fixes dans les menus', () => {
    const feuille = readFileSync(new URL('chenillard.css', SKIN), 'utf8');
    expect(feuille).not.toMatch(/infinite/);
    expect(bloc('.chenillard i')).not.toMatch(/animation/);
    expect(bloc('.chenillard i')).toMatch(/opacity: 0\.85;/);
  });

  it('en partie, les décors du HUD sont fixes : ni calque forcé, ni ampoule qui clignote, ni rouleau qui glisse', () => {
    expect(css).not.toMatch(/will-change/);
    expect(bloc('.game-screen .chenillard i')).toMatch(/animation: none;/);
    expect(bloc('.game-screen .rouleau-bande')).toMatch(/transition: none;/);
    // En partie, des tambours arrêtés : cases de texte, seul le texte d'un tambour qui change est remplacé.
    expect(lire('ui/widgets/fronton.ts')).toContain('new TamboursFixes()');
    const tambours = lire('ui/widgets/tambours.ts');
    const set = tambours.slice(tambours.indexOf('  set(score: number): void {'));
    expect(set).toContain('if (v === this.dernier) return;');
    expect(set).toContain('this.textes[i].data = CHIFFRES[d];');
    expect(set).not.toMatch(/\bnew |\[\s*\.\.\.|\.map\(|createElement|innerHTML|getContext/);
    expect(tambours).not.toMatch(/getContext|h\('canvas'|\.style\.transform/);
    const jeu = readFileSync(new URL('jeu.css', SKIN), 'utf8');
    expect(jeu).not.toMatch(/(?:^|[\s;{])(?:filter|backdrop-filter|clip-path|mix-blend-mode|animation):/);
  });
});

describe('polices du canvas', () => {
  const faux = (etat: DocumentReadyState) => {
    const demandes: string[] = [];
    const textes: Array<string | undefined> = [];
    const ecoutes = new Set<() => void>();
    const doc = {
      readyState: etat,
      fonts: { load: (f: string, text?: string) => (demandes.push(f), textes.push(text), Promise.resolve([])) },
      addEventListener: (_: string, fn: () => void) => ecoutes.add(fn),
      removeEventListener: (_: string, fn: () => void) => ecoutes.delete(fn),
    };
    return { doc, demandes, ecoutes, textes };
  };

  it('charge Bungee tout de suite si les feuilles de style sont lues', () => {
    const { doc, demandes, textes } = faux('complete');
    prechargerPolices(doc);
    expect(demandes).toEqual([...POLICES_CANVAS]);
    expect(POLICES_CANVAS.some((f) => f.includes('Bungee'))).toBe(true);
    expect(textes).toEqual([GLYPHES_CANVAS]);
  });

  it('attend la fin du chargement du document avant de demander Bungee', () => {
    const { doc, demandes, ecoutes } = faux('loading');
    prechargerPolices(doc);
    expect(demandes).toEqual([]);
    doc.readyState = 'interactive';
    for (const fn of [...ecoutes]) fn();
    expect(demandes).toEqual([]);
    doc.readyState = 'complete';
    for (const fn of [...ecoutes]) fn();
    expect(demandes).toEqual([...POLICES_CANVAS]);
    expect(ecoutes.size).toBe(0);
  });
});
