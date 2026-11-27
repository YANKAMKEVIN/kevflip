import type { Vec } from '../core/vec';

/** Définition déclarative d'une table : géométrie physique + habillage + règles propres. */

export type WallKind = 'rail' | 'rubber' | 'guide' | 'metal';

export interface WallDef {
  points: Vec[];
  kind?: WallKind;
  /** Coefficient de restitution (rebond). */
  e?: number;
  closed?: boolean;
  /** Masqué au rendu (mur invisible de sécurité). */
  hidden?: boolean;
}

export interface SegmentDef {
  id: string;
  a: Vec;
  b: Vec;
}

export interface OneWayDef extends SegmentDef {
  /** Le passage est libre quand la bille va dans le sens de la normale gauche de a→b. */
  hidden?: boolean;
}

export interface PostDef {
  c: Vec;
  r: number;
}

export interface BumperDef {
  id: string;
  c: Vec;
  r: number;
  kick?: number;
}

export interface SlingDef extends SegmentDef {
  kick?: number;
  /** Triangle décoratif complet (pour le rendu). */
  body: Vec[];
}

export interface DropDef extends SegmentDef {
  bank: string;
  label?: string;
}

export interface TargetDef extends SegmentDef {
  group: string;
  label?: string;
}

export interface RolloverDef {
  id: string;
  c: Vec;
  r: number;
  group: string;
  label?: string;
}

export interface GateDef extends SegmentDef {
  /** Nom de tir : « orbit-left »… utilisé par les règles. */
  shot: string;
  /** Sens de franchissement compté : +1 = sens de la normale gauche de a→b, -1 l'inverse, 0 les deux. */
  dir: -1 | 0 | 1;
}

export interface SpinnerDef extends SegmentDef {
  shot?: string;
}

export interface RampDef {
  id: string;
  /** Embouchure : ligne à franchir dans le sens de la normale gauche de a→b. */
  entry: SegmentDef;
  /** Trajet surélevé (la bille quitte le plateau puis retombe à la fin). */
  path: Vec[];
  minSpeed: number;
  exitSpeed: number;
  shot: string;
  /** Largeur visuelle du rail. */
  width?: number;
}

export interface SaucerDef {
  id: string;
  c: Vec;
  r: number;
  /** Vitesse d'éjection. */
  eject: Vec;
  shot: string;
}

export interface FlipperDef {
  id: string;
  side: 'left' | 'right';
  pivot: Vec;
  length: number;
  r0: number;
  r1: number;
  /** Angle au repos et levé (radians, repère écran). */
  rest: number;
  up: number;
}

export interface PlungerDef {
  rest: Vec;
  minPower: number;
  maxPower: number;
  /** Bas et haut du couloir (rendu). */
  laneTop: number;
  laneX0: number;
  laneX1: number;
}

export type InsertShape = 'arrow' | 'round' | 'star' | 'tri' | 'rect';

/** Lampe du plateau : son état est donné par les règles via `key`. */
export interface InsertDef {
  key: string;
  c: Vec;
  shape: InsertShape;
  /** Orientation (radians) pour les flèches. */
  angle?: number;
  size?: number;
  color: string;
  label?: string;
}

export interface Theme {
  /** Couleurs principales. */
  primary: string;
  secondary: string;
  accent: string;
  rail: string;
  railGlow: string;
  rubber: string;
  playfieldTint: string;
  /** Teinte de l'afficheur à points. */
  dmd: string;
  flipper: string;
  flipperRubber: string;
  bumperCap: string;
  bumperRing: string;
}

export type ShotPattern = string; // ex. « ramp:* », « bumper », « drop », « orbit-left »

export interface MissionDef {
  id: string;
  name: string;
  /** Texte court affiché sur l'afficheur (majuscules, ≤ 20 car.). */
  dmd: string;
  desc: string;
  /** Événements comptés. */
  shots: ShotPattern[];
  count: number;
  time: number;
  reward: number;
}

export interface WizardDef {
  name: string;
  dmd: string;
  desc: string;
  time: number;
  balls: number;
}

export interface TableRules {
  /** Groupe de passages du haut (skill shot + multiplicateur). */
  topLanes: string;
  /** Banque de cibles qui allume le verrou du multibille. */
  lockBank: string;
  /** Trou qui verrouille / démarre les missions. */
  missionSaucer: string;
  /** Tirs qui donnent le jackpot en multibille. */
  jackpotShots: ShotPattern[];
  /** Groupe de passages bas (inlanes/outlanes). */
  lowerLanes: string;
}

export interface TableDef {
  id: string;
  name: string;
  subtitle: string;
  guardian: string;
  guardianLine: string;
  art: string;
  portrait: string;
  theme: Theme;
  width: number;
  height: number;
  walls: WallDef[];
  oneWays: OneWayDef[];
  posts: PostDef[];
  bumpers: BumperDef[];
  slings: SlingDef[];
  drops: DropDef[];
  targets: TargetDef[];
  rollovers: RolloverDef[];
  gates: GateDef[];
  spinners: SpinnerDef[];
  ramps: RampDef[];
  saucers: SaucerDef[];
  flippers: FlipperDef[];
  plunger: PlungerDef;
  inserts: InsertDef[];
  missions: MissionDef[];
  wizard: WizardDef;
  rules: TableRules;
  /** Conditions de déblocage (score sur la table précédente). */
  unlock: { table: string; score: number } | null;
}
