import type { GamePhase } from '../rules/types';
import type { TableDef } from '../tables/types';

/**
 * Premier geste guidé : la toute première bille sert de leçon. Une main désigne le lanceur
 * (poser, maintenir, relâcher), puis les batteurs ; une seule consigne à la fois. Le guidage
 * s'arrête au premier coup de batteur et ne revient plus (drapeau `guide` de la sauvegarde).
 * Module pur : il dit quoi désigner selon l'état, l'affichage est dans `ui/guideLayer`.
 */
export type GuideStep = 'lancer' | 'relacher' | 'battre';

export interface GuideState {
  /** Le joueur a déjà fait son premier geste (sauvegarde). */
  done: boolean;
  phase: GamePhase;
  /** Une bille attend sur le lanceur. */
  plungerReady: boolean;
  /** Le lanceur est tenu (doigt posé ou touche enfoncée). */
  holding: boolean;
  /** Le pilote automatique joue : personne à guider. */
  auto: boolean;
  paused: boolean;
}

export function guideStep(s: GuideState): GuideStep | null {
  if (s.done || s.auto || s.paused) return null;
  if (s.phase === 'plunge') return s.plungerReady ? (s.holding ? 'relacher' : 'lancer') : null;
  return s.phase === 'play' ? 'battre' : null;
}

/** Le guidage est acquis dès qu'un batteur est actionné, bille en jeu. */
export function guideLearned(step: GuideStep | null, controls: { left: boolean; right: boolean }): boolean {
  return step === 'battre' && (controls.left || controls.right);
}

export interface GuideSpot {
  x: number;
  y: number;
  r: number;
}

export interface GuideView {
  step: GuideStep;
  /** Zones éclairées, en coordonnées de la table. */
  spots: GuideSpot[];
  /** Bout de l'index de la main fantôme, en coordonnées de la table. */
  hand: { x: number; y: number };
  /** Le reste de la table s'assombrit (seulement tant que la bille est à l'arrêt). */
  veil: boolean;
  text: string;
  /** Où poser la consigne : au-dessus de la cible, ou tout en haut de la table quand la bille roule
   * (le bas du plateau, où elle revient vers les batteurs, doit rester dégagé). */
  textAt: 'cible' | 'haut';
}

const TEXTS: Record<GuideStep, { touch: string; keys: string }> = {
  lancer: { touch: 'Pose le doigt ici et maintiens', keys: 'Maintiens Espace pour tendre le lanceur' },
  relacher: { touch: 'Relâche : la bille part !', keys: 'Relâche : la bille part !' },
  battre: { touch: 'Touche à gauche ou à droite pour frapper la bille', keys: 'Maj gauche et Maj droite : frappe la bille' },
};

/** Ce qu'il faut montrer pour une étape : cibles, main et consigne (tactile ou clavier). */
export function guideView(step: GuideStep, def: Pick<TableDef, 'plunger' | 'flippers'>, touch: boolean): GuideView {
  const text = TEXTS[step][touch ? 'touch' : 'keys'];
  if (step === 'battre') {
    const spots = def.flippers
      .filter((f) => f.pivot.y > def.plunger.rest.y - 200)
      .map((f) => ({ x: f.pivot.x + (f.side === 'left' ? 1 : -1) * f.length * 0.45, y: f.pivot.y + 14, r: f.length * 0.8 }));
    const left = spots.reduce((a, b) => (b.x < a.x ? b : a), spots[0]);
    return { step, spots, hand: { x: left.x, y: left.y + 8 }, veil: false, text, textAt: 'haut' };
  }
  const p = def.plunger;
  const x = (p.laneX0 + p.laneX1) / 2;
  // La zone éclairée couvre la bille et le bas du couloir ; la main reste entière au-dessus du bord de la table.
  const spot = { x, y: p.rest.y - 105, r: 112 };
  return { step, spots: [spot], hand: { x: x - 30, y: p.rest.y - 135 }, veil: true, text, textAt: 'cible' };
}

/** Main fantôme (index pointé vers le haut), dessinée dans une boîte de 64 × 64 ; bout de l'index en (29, 7). */
export const HAND_PATH =
  'M24 30V12a5 5 0 0110 0v14l12.6 3.2A6 6 0 0151 35.6L49 50a8 8 0 01-8 7H30.5a8 8 0 01-6.4-3.2L13.6 39.7a4.4 4.4 0 016.8-5.5L24 38z';
export const HAND_TIP = { x: 29, y: 7 } as const;
