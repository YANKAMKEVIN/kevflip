import type { Vec } from '../core/vec';

export type BallLayer = 'field' | 'ramp' | 'captured' | 'plunger';

export interface Ball {
  id: number;
  p: Vec;
  v: Vec;
  r: number;
  layer: BallLayer;
  /** Progression sur une rampe (abscisse curviligne). */
  rampId: string | null;
  rampS: number;
  rampSpeed: number;
  /** Capture dans un trou : identifiant et temps restant. */
  saucerId: string | null;
  holdT: number;
  /** Capteurs ronds dans lesquels la bille se trouve (pour ne déclencher qu'à l'entrée). */
  inside: Set<string>;
  /** Traînée pour le rendu. */
  trail: Vec[];
  /** Temps passé depuis le lancement (skill shot). */
  age: number;
  /** Temps passé quasi immobile sur le plateau (recherche de bille). */
  still: number;
}

export type PhysEventType =
  | 'wall'
  | 'post'
  | 'bumper'
  | 'sling'
  | 'drop'
  | 'target'
  | 'rollover'
  | 'gate'
  | 'spinner'
  | 'rampEnter'
  | 'ramp'
  | 'rampFail'
  | 'saucer'
  | 'saucerEject'
  | 'flipper'
  | 'launch'
  | 'drain';

export interface PhysEvent {
  type: PhysEventType;
  id: string;
  ballId: number;
  /** Vitesse d'impact (pour le son et l'intensité des effets). */
  speed: number;
  at: Vec;
  /** Information complémentaire : banque, groupe, tir, nombre de tours de spinner. */
  extra?: string;
  n?: number;
}

export interface Seg {
  a: Vec;
  b: Vec;
  e: number;
  kind: string;
}

export interface FlipperState {
  id: string;
  side: 'left' | 'right';
  pivot: Vec;
  length: number;
  r0: number;
  r1: number;
  rest: number;
  up: number;
  angle: number;
  omega: number;
  pressed: boolean;
}

export interface PhysInput {
  left: boolean;
  right: boolean;
  /** Charge du lanceur 0..1 tant qu'il est tiré. */
  plungerPull: number;
  /** Relâché pendant ce pas : la bille du couloir part avec la charge précédente. */
  plungerRelease: boolean;
}
