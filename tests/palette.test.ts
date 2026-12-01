// Palette : contraste des textes (4,5:1), distinction des couleurs qui portent une règle en
// daltonisme (ΔE ≥ 10), et aucun état signalé par la couleur seule.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allTables } from '../src/tables/index';
import { type Deficiency, type Rgb, contrast, deltaE, hex, simulate } from './support/vision';

const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
const root = css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root')));
const token = (name: string): Rgb => {
  const m = root.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1]);
};
/** Jeton rgba() composé sur le fond de la page. */
const over = (name: string, under: Rgb): Rgb => {
  const m = root.match(new RegExp(`--${name}:\\s*rgba\\((\\d+),\\s*(\\d+),\\s*(\\d+),\\s*([\\d.]+)\\)`));
  if (!m) throw new Error(`jeton rgba introuvable : ${name}`);
  const a = Number(m[4]);
  return [1, 2, 3].map((k, i) => Math.round(Number(m[k]) * a + under[i] * (1 - a))) as Rgb;
};
const DEFICIENCIES: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : lisibilité', () => {
  const bg = token('bg');
  // Pire cas : la plaque ou le panneau posés sur une illustration claire (blanc pur dessous).
  const white: Rgb = [255, 255, 255];
  const fonds: [string, Rgb][] = [
    ['fond', bg],
    ['panneau sur le fond', over('panel', bg)],
    ['plaque sur une illustration blanche', over('plate', white)],
  ];

  it('les textes de l’interface tiennent 4,5:1 sur chaque fond', () => {
    for (const [nom, fond] of fonds) {
      for (const fg of ['ink', 'muted', 'gold', 'accent2', 'danger'] as const) {
        expect(contrast(token(fg), fond), `${fg} sur ${nom}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('le texte du bouton d’action tient 4,5:1 d’un bout à l’autre de son dégradé', () => {
    const m = css.match(/\.btn\.primary \{\s*background: linear-gradient\(135deg, var\(--gold\), (#[0-9a-f]{6})\);\s*color: (#[0-9a-f]{6});/);
    expect(m, 'règle .btn.primary').not.toBeNull();
    const text = hex(m![2]);
    expect(contrast(text, token('gold'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(text, hex(m![1]))).toBeGreaterThanOrEqual(4.5);
  });

  it('une seule couleur d’action : seul .btn.primary est rempli d’or', () => {
    const filled = [...css.matchAll(/([^{}]+)\{[^}]*background: linear-gradient\(135deg, var\(--gold\)/g)].map((m) => m[1].trim());
    expect(filled).toEqual(['.btn.primary']);
  });

  it('les titres et sous-titres de chaque table tiennent 4,5:1 sur le panneau', () => {
    const panel = over('panel', bg);
    for (const t of allTables()) {
      expect(contrast(hex(t.theme.primary), panel), `${t.id} : couleur principale`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(hex(t.theme.secondary), panel), `${t.id} : couleur secondaire`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('palette : daltonisme', () => {
  it('les couleurs qui portent une règle restent distinctes dans chaque simulation (ΔE ≥ 10)', () => {
    // actif / normal, fait / en cours, danger / normal, éteint / normal, danger / actif, fait / éteint
    const pairs: [string, string][] = [
      ['gold', 'ink'],
      ['accent2', 'gold'],
      ['accent2', 'ink'],
      ['danger', 'ink'],
      ['danger', 'gold'],
      ['muted', 'ink'],
      ['muted', 'gold'],
      ['accent2', 'muted'],
    ];
    for (const d of DEFICIENCIES) {
      for (const [a, b] of pairs) expect(deltaE(simulate(token(a), d), simulate(token(b), d)), `${a} / ${b} en ${d}`).toBeGreaterThanOrEqual(10);
    }
  });

  it('les deux couleurs de chaque table restent distinctes dans chaque simulation', () => {
    for (const t of allTables()) {
      for (const d of DEFICIENCIES) {
        expect(deltaE(simulate(hex(t.theme.primary), d), simulate(hex(t.theme.secondary), d)), `${t.id} en ${d}`).toBeGreaterThanOrEqual(10);
      }
    }
  });
});

describe('jamais la couleur seule', () => {
  const src = (p: string): string => readFileSync(new URL(`../src/ui/${p}`, import.meta.url), 'utf8');

  it('missions : « fait » porte une coche, « en cours » une flèche et du gras', () => {
    expect(css).toMatch(/\.mission-list li\.done::after \{\s*content: ' ✓';/);
    expect(css).toMatch(/\.mission-list li\.active::after \{\s*content: ' ◂ en cours';/);
  });

  it('onglet actif : gras, trait épais et état annoncé', () => {
    expect(css).toMatch(/\.tab\.active \{[^}]*font-weight: 800;[^}]*box-shadow: inset 0 -4px 0 var\(--gold\);/);
    expect(src('screens/menus.ts')).toContain("b.setAttribute('aria-pressed', String(id === current))");
  });

  it('succès : étoile pleine ou vide, cadre plein ou pointillé, sans texte estompé', () => {
    expect(src('screens/menus.ts')).toContain("got.has(a.id) ? '★' : '☆'");
    expect(css).toMatch(/\.ach \{[^}]*border-style: dashed;/);
    expect(css).not.toMatch(/\.ach \{[^}]*opacity/);
  });

  it('table verrouillée : cadenas et mot, record du joueur : étoile, record inscrit : coche', () => {
    expect(src('screens/menus.ts')).toContain("'🔒 Verrouillée'");
    expect(src('screens/menus.ts')).toContain('`★ ${new Date(r.date)');
    expect(src('screens/verdict.ts')).toContain('`✓ Record enregistré');
  });

  it('fin de partie : victoire et échec se lisent dans le titre, la prochaine récompense porte une flèche', () => {
    expect(src('screens/verdict.ts')).toContain("h('span', { class: 'next-ico', 'aria-hidden': 'true' }, '➜')");
  });
});
