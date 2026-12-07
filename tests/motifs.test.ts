// Motifs de l'habillage : rien que l'émulateur Android de la CI (rendu entièrement logiciel) ne
// sache peindre à bon compte. Bords nets et motifs répétés en petites images SVG fixes
// (skin/motifs.css), ombres nettes décalées plutôt que floues.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SKIN = new URL('../src/ui/skin/', import.meta.url);
const feuilles = readdirSync(SKIN).filter((f) => f.endsWith('.css'));
const css = feuilles.map((f) => readFileSync(new URL(f, SKIN), 'utf8')).join('\n');
const motifs = readFileSync(new URL('motifs.css', SKIN), 'utf8');

/** Arguments de premier niveau d'une fonction CSS (les virgules dans calc() ou rgba() ne coupent pas). */
const arguments_ = (corps: string): string[] => {
  const out: string[] = [];
  let prof = 0;
  let cur = '';
  for (const ch of corps) {
    if (ch === '(') prof++;
    if (ch === ')') prof--;
    if (ch === ',' && prof === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
};

/** Tous les dégradés des feuilles, avec leurs arguments. */
const degrades = (): { genre: string; args: string[] }[] => {
  const trouves: { genre: string; args: string[] }[] = [];
  const re = /((?:repeating-)?(?:linear|radial|conic)-gradient)\(/g;
  for (let m = re.exec(css); m; m = re.exec(css)) {
    let prof = 1;
    let i = re.lastIndex;
    for (; i < css.length && prof > 0; i++) prof += css[i] === '(' ? 1 : css[i] === ')' ? -1 : 0;
    trouves.push({ genre: m[1], args: arguments_(css.slice(re.lastIndex, i - 1)) });
  }
  return trouves;
};

/** Positions d'un arrêt : ce qui suit la couleur (« 0 6px », « 47% »…). */
const positions = (arret: string): string[] => {
  const s = arret.replace(/^(?:rgba?|hsla?|var|color-mix)\((?:[^()]|\([^()]*\))*\)|^#[0-9a-fA-F]+|^[a-z]+/, '').trim();
  return s ? (s.match(/calc\([^)]*\)|[^\s]+/g) ?? []) : [];
};

/** Valeurs de box-shadow et text-shadow, une ombre par élément. */
const ombres = (): string[] => {
  const out: string[] = [];
  for (const m of css.matchAll(/(?:box|text)-shadow:\s*([^;]+);/g)) out.push(...arguments_(m[1].replace(/\s+/g, ' ')));
  return out.filter((o) => o !== 'none');
};

describe('motifs : rien que l’émulateur Android ne sache peindre', () => {
  it('aucun dégradé répété : brossage, rayures, jauges et rayons sont de petites images SVG fixes', () => {
    expect(degrades().filter((d) => d.genre.startsWith('repeating'))).toEqual([]);
    expect(degrades().filter((d) => d.genre.includes('conic'))).toEqual([]);
  });

  it('aucun dégradé à arrêt franc (deux couleurs à la même position) : filets, vis et ampoules sont en SVG', () => {
    const francs: string[] = [];
    for (const d of degrades()) {
      // Le premier argument peut être la direction ou la forme, pas un arrêt.
      const arrets = d.args.filter((a) => !/^(?:to |circle|ellipse|closest|farthest|at |from |-?[\d.]+deg|\d+% \d+% at)/.test(a));
      let avant: string | undefined;
      for (const arret of arrets) {
        const pos = positions(arret);
        if (pos[0] !== undefined && pos[0] === avant) francs.push(`${d.genre}(${d.args.join(', ')})`);
        avant = pos[pos.length - 1];
      }
    }
    expect(francs).toEqual([]);
  });

  it('les ombres sont nettes et décalées, jamais floues (un flou se recalcule à chaque dessin)', () => {
    const toutes = ombres();
    expect(toutes.length).toBeGreaterThan(20);
    const floues = toutes.filter((o) => {
      const longueurs = o.replace(/rgba?\([^)]*\)|var\([^)]*\)|#[0-9a-fA-F]+|inset/g, '').trim().split(' ').filter(Boolean);
      return longueurs.length >= 3 && Number.parseFloat(longueurs[2]) !== 0;
    });
    expect(floues).toEqual([]);
  });

  it('chaque motif est une image SVG autonome (aucune référence interne « url(#… ) ») et sert quelque part', () => {
    const noms = [...motifs.matchAll(/^\s+--([\w-]+): url\("data:image\/svg\+xml,/gm)].map((m) => m[1]);
    expect(noms.length).toBeGreaterThanOrEqual(10);
    expect(motifs).not.toMatch(/url\(#|url\(%23/i);
    const ailleurs = css.replace(motifs, '');
    for (const nom of noms) expect(ailleurs, nom).toContain(`var(--${nom})`);
  });

  it('les plaques gardent leur brossage, les menus et fenêtres leurs filets rouge et jaune', () => {
    expect(css).toMatch(/--tole: var\(--brossage\)/);
    expect(css).toMatch(/\.screen \{[^}]*var\(--filets\) top \/ 100% 9px no-repeat/);
    expect(css).toMatch(/\.overlay-panel \{[^}]*var\(--filets\) top \/ 100% 9px no-repeat/);
  });
});
