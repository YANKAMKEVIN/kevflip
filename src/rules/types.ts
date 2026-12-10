/** Effets demandés par les règles au rendu et au son (vidés à chaque image). */
export type GameFx =
  | { type: 'sfx'; name: SfxName; vol?: number; pitch?: number }
  | { type: 'popup'; text: string; x: number; y: number; color?: string; points?: number }
  | { type: 'ring'; x: number; y: number; r: number; color: string }
  | { type: 'slowmo'; moment: 'jackpot' | 'multibille' | 'superJackpot' }
  | { type: 'flash'; color: string; power: number }
  | { type: 'shake'; power: number }
  | { type: 'burst'; x: number; y: number; color: string; n: number }
  | { type: 'vibrate'; ms: number };

export type SfxName =
  | 'relais'
  | 'salve'
  | 'flipper'
  | 'frappe'
  | 'bumper'
  | 'sling'
  | 'wall'
  | 'drop'
  | 'target'
  | 'lane'
  | 'spinner'
  | 'ramp'
  | 'rampFail'
  | 'saucer'
  | 'eject'
  | 'launch'
  | 'drain'
  | 'jackpot'
  | 'mission'
  | 'missionStart'
  | 'fail'
  | 'multiball'
  | 'extraBall'
  | 'skill'
  | 'tilt'
  | 'warning'
  | 'bonus'
  | 'gameOver'
  | 'lock'
  | 'combo';

export interface DmdMessage {
  big: string;
  small?: string;
  dur: number;
  /** Style d'animation : clignotant, défilement, éclair. */
  style: 'flash' | 'plain' | 'jackpot' | 'mission';
}

export type GamePhase = 'plunge' | 'play' | 'bonus' | 'over';

export interface ActiveMission {
  index: number;
  progress: number;
  count: number;
  timeLeft: number;
}

/** Résumé d'une partie (succès, statistiques, records). */
export interface GameSummary {
  tableId: string;
  score: number;
  missions: number;
  wizards: number;
  jackpots: number;
  superJackpots: number;
  multiballs: number;
  ramps: number;
  skillShots: number;
  maxCombo: number;
  extraBalls: number;
  tilts: number;
  bumpers: number;
  duration: number;
}

/** Instantané repris au début d'une bille (« reprendre la partie »). */
export interface GameSnapshot {
  tableId: string;
  ballsTotal: number;
  ball: number;
  score: number;
  extraBalls: number;
  bonusMult: number;
  missionsDone: number;
  cycle: number;
  locked: number;
  summary: GameSummary;
}
