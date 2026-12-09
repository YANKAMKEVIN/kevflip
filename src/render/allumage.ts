/**
 * Mise sous tension de la table au début d'une partie, comme une vraie machine qu'on allume :
 * la table est éteinte, une vague de lumière la remonte du bas vers le haut en allumant chaque
 * section au passage (relais qui claquent), puis toutes les lampes clignotent deux fois ensemble.
 * Fonctions pures, testées ; renderer.ts dessine, play.ts joue les sons.
 * La partie n'est jamais bloquée : on peut tirer le lanceur pendant l'allumage.
 */

/** Durée de la montée de la vague (s). */
export const MONTEE = 1.25;
/** Fenêtres où toutes les lampes clignotent ensemble (s). */
export const SALVES: readonly [number, number][] = [
  [1.4, 1.62],
  [1.8, 2.02],
];
/** Durée totale de l'allumage (s). */
export const DUREE = 2.1;
/** Opacité du voile sur une table éteinte. */
export const NOIR = 0.8;
/** Nombre de sections allumées une à une (un claquement de relais chacune). */
export const SECTIONS = 5;

/** Ordonnée du front de la vague à l'instant t (hauteur de la table en bas, 0 en haut). */
export function front(t: number, hauteur: number): number {
  if (t <= 0) return hauteur;
  if (t >= MONTEE) return 0;
  const k = t / MONTEE;
  // Démarrage franc, arrivée douce en haut.
  const e = 1 - (1 - k) ** 2;
  return hauteur * (1 - e);
}

/** Opacité du voile noir à l'ordonnée y : la partie au-dessus du front reste éteinte. */
export function voile(t: number, y: number, hauteur: number): number {
  if (t >= MONTEE) return 0;
  return y < front(t, hauteur) ? NOIR : 0;
}

/** Vrai pendant une salve où toutes les lampes clignotent ensemble. */
export function salve(t: number): boolean {
  return SALVES.some(([a, b]) => t >= a && t < b);
}

/**
 * Lampe forcée allumée à l'ordonnée y : elle s'allume au passage du front et brille 0,3 s
 * (le chenillard qui suit la vague), puis pendant les salves.
 */
export function lampe(t: number, y: number, hauteur: number): boolean {
  if (t >= DUREE || t < 0) return false;
  if (salve(t)) return true;
  if (t >= MONTEE + 0.3) return false;
  const passage = instantPassage(y, hauteur);
  return t >= passage && t < passage + 0.3;
}

/** Instant où le front atteint l'ordonnée y (inverse de `front`). */
export function instantPassage(y: number, hauteur: number): number {
  const v = Math.max(0, Math.min(1, 1 - y / hauteur));
  // front = h(1-e) ; e = 1-(1-k)² → k = 1 - sqrt(1-e), avec e = v.
  return MONTEE * (1 - Math.sqrt(1 - v));
}

/** Sections dont le relais claque entre t0 (exclu) et t1 (inclus) : 0 en bas, SECTIONS-1 en haut. */
export function relais(t0: number, t1: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < SECTIONS; i++) {
    // Chaque section claque quand le front atteint son milieu.
    const at = instantPassage(1 - (i + 0.5) / SECTIONS, 1);
    if (at > t0 && at <= t1) out.push(i);
  }
  return out;
}

/** Salves qui commencent entre t0 (exclu) et t1 (inclus). */
export function departsSalves(t0: number, t1: number): number[] {
  return SALVES.map(([a], i) => (a > t0 && a <= t1 ? i : -1)).filter((i) => i >= 0);
}
