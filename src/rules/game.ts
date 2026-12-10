import { classeFrappe, effetFrappe } from '../render/batteurs';
import type { Rng } from '../core/rng';
import type { PhysEvent } from '../physics/types';
import type { World } from '../physics/world';
import type { TableDef } from '../tables/types';
import { bonusFor, matchesAny, POINTS, shotOf } from './shots';
import type { ActiveMission, DmdMessage, GameFx, GamePhase, GameSnapshot, GameSummary, SfxName } from './types';

export const BALL_SAVE_LAUNCH = 10;
export const BALL_SAVE_MULTIBALL = 12;
export const BONUS_PHASE = 2.6;
export const MAX_MULT = 6;
export const COMBO_WINDOW = 3.5;

/**
 * Règles d'une partie : score, billes, missions, multibille, jackpots, tilt.
 * Ne dessine rien : consomme les événements physiques et pilote le monde.
 */
export class Game {
  readonly def: TableDef;
  readonly world: World;
  private rng: Rng;
  phase: GamePhase = 'plunge';
  ballsTotal: number;
  ball = 1;
  score = 0;
  extraBalls = 0;
  bonusBase = 0;
  bonusMult = 1;
  ballSaveT = 0;
  private ballSaveArmed = true;
  /** Passages allumés (id de capteur). */
  readonly lit = new Set<string>();
  skillLane = -1;
  private skillT = 0;
  /** Verrous et multibille. */
  lockLit = false;
  locked = 0;
  multiball = false;
  jackpot: number = POINTS.jackpotStart;
  jackpotsThisMb = 0;
  superLit = false;
  /** Missions : index de la prochaine, mission active, cycle (récompenses +50 % par cycle). */
  missionsDone = 0;
  cycle = 0;
  mission: ActiveMission | null = null;
  wizardT = 0;
  wizardReady = false;
  /** Tilt. */
  tiltMeter = 0;
  warnings = 0;
  tilted = false;
  bonusT = 0;
  lastBonus = 0;
  private comboT = 0;
  combo = 0;
  private plungerWait = 0;
  /** Bille resservie par la sauvegarde : lancée automatiquement. */
  private autoServe = false;
  private bankResets: { bank: string; t: number }[] = [];
  private hitTargets = new Set<string>();
  private time = 0;
  readonly fx: GameFx[] = [];
  readonly messages: DmdMessage[] = [];
  readonly summary: GameSummary;

  constructor(def: TableDef, world: World, rng: Rng, ballsTotal = 3, snap?: GameSnapshot) {
    this.def = def;
    this.world = world;
    this.rng = rng;
    this.ballsTotal = ballsTotal;
    this.summary = {
      tableId: def.id,
      score: 0,
      missions: 0,
      wizards: 0,
      jackpots: 0,
      superJackpots: 0,
      multiballs: 0,
      ramps: 0,
      skillShots: 0,
      maxCombo: 0,
      extraBalls: 0,
      tilts: 0,
      bumpers: 0,
      duration: 0,
    };
    if (snap && snap.tableId === def.id) {
      this.ballsTotal = snap.ballsTotal;
      this.ball = snap.ball;
      this.score = snap.score;
      this.extraBalls = snap.extraBalls;
      this.bonusMult = snap.bonusMult;
      this.missionsDone = snap.missionsDone;
      this.cycle = snap.cycle;
      this.locked = snap.locked;
      this.wizardReady = this.missionsDone >= def.missions.length;
      Object.assign(this.summary, snap.summary);
    }
    this.startBall(true);
  }

  // ————— Cycle de vie des billes —————

  private startBall(first = false): void {
    this.phase = 'plunge';
    this.world.flippersEnabled = true;
    this.tilted = false;
    this.warnings = 0;
    this.tiltMeter = 0;
    this.bonusBase = 0;
    this.ballSaveArmed = true;
    this.ballSaveT = 0;
    this.combo = 0;
    this.lit.clear();
    this.skillLane = this.rng.int(0, Math.max(0, this.topLaneIds().length - 1));
    this.skillT = 0;
    this.world.spawnInPlunger();
    if (first) this.msg({ big: this.def.name.toUpperCase(), small: 'TIRE LE LANCEUR', dur: 2.6, style: 'plain' });
    else this.msg({ big: `BILLE ${this.ball}`, small: 'TIRE LE LANCEUR', dur: 2, style: 'plain' });
  }

  private topLaneIds(): string[] {
    return this.def.rollovers.filter((r) => r.group === this.def.rules.topLanes).map((r) => r.id);
  }

  /** Instantané pour reprendre la partie au début de la bille courante. */
  snapshot(): GameSnapshot {
    return {
      tableId: this.def.id,
      ballsTotal: this.ballsTotal,
      ball: this.ball,
      score: this.score,
      extraBalls: this.extraBalls,
      bonusMult: this.bonusMult,
      missionsDone: this.missionsDone,
      cycle: this.cycle,
      locked: this.locked,
      summary: { ...this.summary, score: this.score },
    };
  }

  // ————— Entrées —————

  /** Changement de passage allumé (boutons des batteurs), comme sur les vraies machines. */
  laneChange(dir: -1 | 1): void {
    const ids = this.topLaneIds();
    if (ids.length < 2) return;
    const states = ids.map((id) => this.lit.has(id));
    const rot = dir === 1 ? [states[states.length - 1], ...states.slice(0, -1)] : [...states.slice(1), states[0]];
    ids.forEach((id, i) => (rot[i] ? this.lit.add(id) : this.lit.delete(id)));
    if (this.phase === 'plunge' && this.skillLane >= 0) this.skillLane = (this.skillLane + dir + ids.length) % ids.length;
  }

  /** Secousse du joueur. Trop de secousses : avertissement puis TILT. */
  nudge(dir: -1 | 1): void {
    if (this.phase === 'over' || this.tilted) return;
    this.world.nudge(dir);
    this.sfx('wall', 0.6);
    this.fx.push({ type: 'shake', power: 6 });
    this.tiltMeter += 1;
    if (this.tiltMeter > 2.2) {
      this.tiltMeter = 0.8;
      this.warnings++;
      if (this.warnings >= 3) {
        this.tilted = true;
        this.world.flippersEnabled = false;
        this.summary.tilts++;
        this.msg({ big: 'TILT', small: 'BONUS PERDU', dur: 3, style: 'flash' });
        this.sfx('tilt');
        this.endMission(false, true);
      } else {
        this.msg({ big: 'ATTENTION', small: this.warnings === 1 ? 'DOUCEMENT…' : 'DERNIER AVERTISSEMENT', dur: 1.4, style: 'flash' });
        this.sfx('warning');
      }
    }
  }

  // ————— Boucle —————

  /** Applique les événements physiques d'un pas. */
  handle(events: PhysEvent[]): void {
    for (const e of events) this.onEvent(e);
  }

  /** Avance les minuteries (dt en secondes de jeu). */
  update(dt: number): void {
    if (this.phase === 'over') return;
    this.time += dt;
    this.tiltMeter = Math.max(0, this.tiltMeter - dt * 0.55);
    this.comboT = Math.max(0, this.comboT - dt);
    if (this.comboT === 0) this.combo = 0;
    if (this.phase === 'bonus') {
      this.bonusT -= dt;
      if (this.bonusT <= 0) this.afterBonus();
      return;
    }
    if (this.phase === 'play') {
      this.skillT += dt;
      if (this.ballSaveT > 0) this.ballSaveT = Math.max(0, this.ballSaveT - dt);
      const allHeld = this.world.balls.every((b) => b.layer === 'captured' || b.layer === 'plunger');
      if (this.mission && !allHeld) {
        this.mission.timeLeft -= dt;
        if (this.mission.timeLeft <= 0) this.endMission(false);
      }
      if (this.wizardT > 0 && !allHeld) {
        this.wizardT -= dt;
        if (this.wizardT <= 0) this.endWizard();
      }
    }
    for (const r of this.bankResets) r.t -= dt;
    for (const r of this.bankResets.filter((x) => x.t <= 0)) this.world.resetDropBank(r.bank);
    this.bankResets = this.bankResets.filter((x) => x.t > 0);
    // Billes supplémentaires posées sur le lanceur pendant un multibille : lancement automatique.
    const pb = this.world.plungerBall();
    const others = this.world.balls.length > 1;
    if (pb && (others || this.autoServe || this.multiball || this.wizardT > 0) && this.phase === 'play') {
      this.plungerWait += dt;
      if (this.plungerWait > 0.6) {
        this.world.launch(pb, 0.75 + this.rng.next() * 0.2);
        this.plungerWait = 0;
        this.autoServe = false;
      }
    } else this.plungerWait = 0;
  }

  private onEvent(e: PhysEvent): void {
    if (this.phase === 'over') return;
    switch (e.type) {
      case 'launch':
        this.sfx('launch', 0.8);
        if (this.phase === 'plunge') {
          this.phase = 'play';
          if (this.ballSaveArmed) {
            this.ballSaveT = BALL_SAVE_LAUNCH;
            this.ballSaveArmed = false;
          }
        }
        return;
      case 'drain':
        this.onDrain();
        return;
      case 'wall':
        if (e.speed > 300) this.sfx('wall', Math.min(1, e.speed / 1600));
        return;
      case 'post':
        this.sfx('wall', Math.min(1, e.speed / 1400));
        return;
      case 'flipper': {
        // Frappe du batteur : claquement à la force du coup, vibration sur un tir canon.
        const c = classeFrappe(e.speed, e.n ?? 0);
        if (!c) return;
        const ef = effetFrappe(c);
        this.sfx('frappe', ef.volume, c === 'canon' ? 1.25 : 1);
        if (ef.vibration) this.fx.push({ type: 'vibrate', ms: ef.vibration });
        return;
      }
      case 'rampEnter':
        this.sfx('ramp');
        return;
      case 'rampFail':
        this.sfx('rampFail');
        return;
      case 'saucerEject':
        this.sfx('eject');
        return;
      default:
        break;
    }
    if (this.tilted) return;
    const shot = shotOf(e);
    if (!shot) return;
    this.bonusBase += bonusFor(shot) * (e.n ?? 1);
    this.scoreShot(e);
    this.progressMission(shot, e);
    this.jackpotCheck(shot, e);
  }

  private scoreShot(e: PhysEvent): void {
    const t = this.def.theme;
    switch (e.type) {
      case 'bumper':
        this.add(POINTS.bumper, e);
        this.summary.bumpers++;
        this.sfx('bumper', 1, 0.9 + this.rng.next() * 0.2);
        this.fx.push(
          { type: 'burst', x: e.at.x, y: e.at.y, color: t.bumperRing, n: 8 },
          { type: 'ring', x: e.at.x, y: e.at.y, r: this.def.bumpers.find((b) => b.id === e.id)?.r ?? 24, color: t.bumperRing },
          { type: 'vibrate', ms: 8 },
        );
        return;
      case 'sling':
        this.add(POINTS.sling, e);
        this.sfx('sling');
        this.fx.push({ type: 'ring', x: e.at.x, y: e.at.y, r: 14, color: t.primary });
        return;
      case 'drop':
        this.onDrop(e);
        return;
      case 'target':
        this.onTarget(e);
        return;
      case 'rollover':
        this.onRollover(e);
        return;
      case 'spinner':
        this.add(POINTS.spinnerSpin * (e.n ?? 1), e, false);
        this.sfx('spinner', 0.8);
        return;
      case 'gate':
        this.add(POINTS.orbit, e);
        this.majorShot(e, 'ORBITE');
        return;
      case 'ramp':
        this.summary.ramps++;
        this.add(POINTS.ramp, e);
        this.majorShot(e, 'RAMPE');
        this.fx.push({ type: 'burst', x: e.at.x, y: e.at.y, color: t.primary, n: 14 });
        return;
      case 'saucer':
        this.onSaucer(e);
        return;
      default:
    }
  }

  /** Rampes et orbites : enchaînement rapide = combo. */
  private majorShot(e: PhysEvent, label: string): void {
    if (this.comboT > 0) {
      this.combo++;
      const bonus = POINTS.ramp * this.combo;
      this.add(bonus, e);
      this.summary.maxCombo = Math.max(this.summary.maxCombo, this.combo + 1);
      this.msg({ big: `COMBO x${this.combo + 1}`, small: `+${bonus.toLocaleString('fr-FR')}`, dur: 1.2, style: 'flash' });
      this.sfx('combo', 1, 1 + this.combo * 0.12);
    } else {
      this.sfx(label === 'RAMPE' ? 'ramp' : 'lane', 0.7);
    }
    this.comboT = COMBO_WINDOW;
  }

  private onDrop(e: PhysEvent): void {
    const bank = e.extra ?? '';
    this.add(POINTS.drop, e);
    this.sfx('drop');
    if (!this.world.dropBankDown(bank)) return;
    this.add(POINTS.dropBank, e);
    this.bankResets.push({ bank, t: 1.2 });
    if (bank === this.def.rules.lockBank && !this.multiball && this.wizardT <= 0) {
      if (!this.lockLit) {
        this.lockLit = true;
        this.msg({ big: 'VERROU ALLUME', small: 'VISE LE TROU', dur: 1.8, style: 'flash' });
        this.sfx('lock');
      }
    } else {
      this.bumpMult(e);
    }
  }

  private onTarget(e: PhysEvent): void {
    this.add(POINTS.target, e);
    this.sfx('target');
    this.hitTargets.add(e.id);
    const group = this.def.targets.filter((t) => t.group === e.extra);
    if (group.length > 1 && group.every((t) => this.hitTargets.has(t.id))) {
      for (const t of group) this.hitTargets.delete(t.id);
      if (this.mission) {
        this.mission.timeLeft += 10;
        this.msg({ big: '+10 SECONDES', small: 'GROUPE COMPLET', dur: 1.5, style: 'flash' });
      } else {
        this.add(POINTS.targetGroup, e);
        this.msg({ big: 'GROUPE COMPLET', small: `+${POINTS.targetGroup.toLocaleString('fr-FR')}`, dur: 1.4, style: 'flash' });
      }
    }
  }

  private onRollover(e: PhysEvent): void {
    const r = this.def.rules;
    if (e.extra === r.topLanes) {
      const ids = this.topLaneIds();
      if (this.skillLane >= 0 && this.skillT < 5) {
        if (ids[this.skillLane] === e.id) {
          this.add(POINTS.skillShot, e);
          this.summary.skillShots++;
          this.msg({ big: 'SKILL SHOT', small: `+${POINTS.skillShot.toLocaleString('fr-FR')}`, dur: 1.8, style: 'jackpot' });
          this.sfx('skill');
          this.fx.push({ type: 'flash', color: this.def.theme.secondary, power: 0.5 });
        }
        this.skillLane = -1;
      }
      this.add(this.lit.has(e.id) ? POINTS.laneLit : POINTS.laneUnlit, e, false);
      this.lit.add(e.id);
      this.sfx('lane', 0.6);
      if (ids.every((id) => this.lit.has(id))) {
        for (const id of ids) this.lit.delete(id);
        this.add(POINTS.topComplete, e);
        this.bumpMult(e);
      }
      return;
    }
    // Couloirs bas.
    const out = e.id.startsWith('out');
    this.add(out ? POINTS.outlane : POINTS.inlane, e, false);
    this.lit.add(e.id);
    this.sfx('lane', 0.5);
    const lows = this.def.rollovers.filter((x) => x.group === r.lowerLanes).map((x) => x.id);
    if (lows.every((id) => this.lit.has(id))) {
      for (const id of lows) this.lit.delete(id);
      this.add(POINTS.lowerComplete, e);
      this.msg({ big: 'COULOIRS COMPLETS', small: `+${POINTS.lowerComplete.toLocaleString('fr-FR')}`, dur: 1.5, style: 'flash' });
    }
  }

  private bumpMult(e: PhysEvent): void {
    if (this.bonusMult >= MAX_MULT) {
      this.add(25_000, e);
      return;
    }
    this.bonusMult++;
    this.msg({ big: `BONUS x${this.bonusMult}`, dur: 1.3, style: 'flash' });
    this.sfx('lock', 0.7);
  }

  private onSaucer(e: PhysEvent): void {
    this.add(POINTS.saucer, e);
    this.sfx('saucer');
    if (e.id !== this.def.rules.missionSaucer) return;
    if (this.multiball || this.wizardT > 0) {
      if (this.superLit) {
        const v = this.jackpot * 2;
        this.add(v, e);
        this.superLit = false;
        this.summary.superJackpots++;
        this.msg({ big: 'SUPER JACKPOT', small: `+${v.toLocaleString('fr-FR')}`, dur: 2.4, style: 'jackpot' });
        this.sfx('jackpot', 1, 0.8);
        this.fx.push({ type: 'flash', color: '#ffffff', power: 0.8 }, { type: 'shake', power: 10 }, { type: 'vibrate', ms: 120 }, { type: 'slowmo', moment: 'superJackpot' });
        this.world.holdIn(e.ballId, 1.4);
      }
      return;
    }
    if (this.lockLit) {
      this.lockLit = false;
      this.locked++;
      this.add(POINTS.lock, e);
      this.world.holdIn(e.ballId, 1.6);
      if (this.locked >= 3) {
        this.locked = 0;
        this.startMultiball();
      } else {
        this.msg({ big: `BILLE ${this.locked} VERROUILLEE`, small: `ENCORE ${3 - this.locked} POUR LE MULTIBILLE`, dur: 2, style: 'flash' });
        this.sfx('lock');
      }
      return;
    }
    if (this.wizardReady && !this.mission) {
      this.startWizard(e);
      return;
    }
    if (!this.mission && this.missionsDone < this.def.missions.length) {
      this.startMission();
      this.world.holdIn(e.ballId, 2.2);
    }
  }

  // ————— Missions —————

  private startMission(): void {
    const idx = this.missionsDone;
    const m = this.def.missions[idx];
    this.mission = { index: idx, progress: 0, count: m.count, timeLeft: m.time };
    this.msg({ big: m.dmd, small: m.desc.toUpperCase(), dur: 2.6, style: 'mission' });
    this.sfx('missionStart');
  }

  private progressMission(shot: string, e: PhysEvent): void {
    if (!this.mission) return;
    const m = this.def.missions[this.mission.index];
    if (!matchesAny(shot, m.shots)) return;
    this.mission.progress++;
    if (this.mission.progress >= this.mission.count) {
      this.endMission(true, false, e);
    } else {
      this.msg({ big: m.dmd, small: `${this.mission.progress} / ${this.mission.count}`, dur: 0.9, style: 'plain' });
    }
  }

  private endMission(success: boolean, silent = false, e?: PhysEvent): void {
    if (!this.mission) return;
    const m = this.def.missions[this.mission.index];
    this.mission = null;
    if (!success) {
      if (!silent) {
        this.msg({ big: 'MISSION RATEE', small: m.dmd, dur: 1.8, style: 'plain' });
        this.sfx('fail');
      }
      return;
    }
    const reward = Math.round(m.reward * (1 + this.cycle * 0.5));
    this.addRaw(reward);
    this.missionsDone++;
    this.summary.missions++;
    this.msg({ big: 'MISSION REUSSIE', small: `${m.dmd}  +${reward.toLocaleString('fr-FR')}`, dur: 2.6, style: 'mission' });
    this.sfx('mission');
    this.fx.push({ type: 'flash', color: this.def.theme.primary, power: 0.6 }, { type: 'shake', power: 6 });
    if (e) this.fx.push({ type: 'burst', x: e.at.x, y: e.at.y, color: this.def.theme.secondary, n: 30 });
    if (this.missionsDone === 3) this.awardExtraBall();
    if (this.missionsDone >= this.def.missions.length) {
      this.wizardReady = true;
      this.msg({ big: 'MODE FINAL PRET', small: this.def.wizard.dmd, dur: 2.4, style: 'jackpot' });
    }
  }

  private awardExtraBall(): void {
    this.extraBalls++;
    this.summary.extraBalls++;
    this.msg({ big: 'EXTRA BALL', small: 'UNE BILLE EN PLUS', dur: 2.2, style: 'jackpot' });
    this.sfx('extraBall');
  }

  private startWizard(e: PhysEvent): void {
    const w = this.def.wizard;
    this.wizardReady = false;
    this.wizardT = w.time;
    this.summary.wizards++;
    this.world.holdIn(e.ballId, 2.5);
    this.msg({ big: w.dmd, small: 'TOUT COMPTE DOUBLE', dur: 3, style: 'jackpot' });
    this.sfx('multiball');
    this.fx.push({ type: 'flash', color: this.def.theme.secondary, power: 1 }, { type: 'shake', power: 14 }, { type: 'vibrate', ms: 300 });
    this.addBalls(w.balls);
    this.ballSaveT = BALL_SAVE_MULTIBALL + 4;
  }

  private endWizard(): void {
    this.wizardT = 0;
    this.missionsDone = 0;
    this.cycle++;
    this.msg({ big: 'FIN DU MODE FINAL', small: `CYCLE ${this.cycle + 1} : RECOMPENSES +${this.cycle * 50}%`, dur: 2.6, style: 'mission' });
  }

  // ————— Multibille —————

  private startMultiball(): void {
    this.multiball = true;
    this.jackpotsThisMb = 0;
    this.superLit = false;
    this.summary.multiballs++;
    this.msg({ big: 'MULTIBILLE', small: 'JACKPOT SUR LES RAMPES', dur: 2.6, style: 'jackpot' });
    this.sfx('multiball');
    this.fx.push({ type: 'flash', color: this.def.theme.primary, power: 0.9 }, { type: 'shake', power: 12 }, { type: 'vibrate', ms: 250 }, { type: 'slowmo', moment: 'multibille' });
    this.addBalls(3);
    this.ballSaveT = BALL_SAVE_MULTIBALL;
  }

  /** Complète jusqu'à `total` billes en jeu par des lancements automatiques. */
  private addBalls(total: number): void {
    const missing = Math.max(0, total - this.world.balls.length);
    for (let i = 0; i < missing; i++) this.world.spawnInPlunger();
  }

  private jackpotCheck(shot: string, e: PhysEvent): void {
    const active = this.multiball || this.wizardT > 0;
    if (!active) return;
    const pats = this.wizardT > 0 ? ['ramp:*', 'orbit-*', 'spinner', 'saucer', 'drop'] : this.def.rules.jackpotShots;
    if (!matchesAny(shot, pats)) return;
    const v = this.jackpot;
    this.add(v, e);
    this.jackpot += POINTS.jackpotStep;
    this.jackpotsThisMb++;
    this.summary.jackpots++;
    this.msg({ big: 'JACKPOT', small: `+${(v * this.modeMult()).toLocaleString('fr-FR')}`, dur: 1.8, style: 'jackpot' });
    this.sfx('jackpot');
    this.fx.push({ type: 'flash', color: this.def.theme.secondary, power: 0.6 }, { type: 'shake', power: 8 }, { type: 'vibrate', ms: 80 }, { type: 'slowmo', moment: 'jackpot' });
    if (this.jackpotsThisMb % 3 === 0 && !this.superLit) {
      this.superLit = true;
      this.msg({ big: 'SUPER JACKPOT ALLUME', small: 'VISE LE TROU', dur: 1.8, style: 'flash' });
    }
  }

  // ————— Perte de bille —————

  private onDrain(): void {
    if (this.phase === 'over' || this.phase === 'bonus') return;
    if (this.ballSaveT > 0 && !this.tilted) {
      this.world.spawnInPlunger();
      this.autoServe = true;
      this.msg({ big: 'REJOUE !', small: 'BILLE SAUVEE', dur: 1.4, style: 'flash' });
      this.sfx('launch', 0.5);
      return;
    }
    const remaining = this.world.balls.length;
    if (remaining >= 1) {
      if (remaining === 1 && (this.multiball || this.wizardT > 0)) this.endMultiball();
      return;
    }
    this.sfx('drain');
    this.endMultiball();
    this.endMission(false, true);
    if (this.wizardT > 0) this.endWizard();
    this.lastBonus = this.tilted ? 0 : this.bonusBase * this.bonusMult;
    this.addRaw(this.lastBonus);
    this.phase = 'bonus';
    this.bonusT = BONUS_PHASE;
    if (!this.tilted) {
      this.msg({ big: `BONUS ${this.lastBonus.toLocaleString('fr-FR')}`, small: `${this.bonusBase.toLocaleString('fr-FR')} x ${this.bonusMult}`, dur: BONUS_PHASE, style: 'plain' });
      this.sfx('bonus');
    }
  }

  private endMultiball(): void {
    if (this.multiball) {
      this.multiball = false;
      this.superLit = false;
      this.msg({ big: 'FIN DU MULTIBILLE', small: `${this.jackpotsThisMb} JACKPOT${this.jackpotsThisMb > 1 ? 'S' : ''}`, dur: 1.8, style: 'plain' });
    }
    if (this.wizardT > 0) this.endWizard();
  }

  private afterBonus(): void {
    this.bonusMult = 1;
    this.lockLit = false;
    if (this.extraBalls > 0) {
      this.extraBalls--;
      this.msg({ big: 'REJOUE LA BILLE', small: 'EXTRA BALL', dur: 2, style: 'flash' });
      this.startBall();
      return;
    }
    if (this.ball >= this.ballsTotal) {
      this.phase = 'over';
      this.summary.score = this.score;
      this.summary.duration = Math.round(this.time);
      this.msg({ big: 'FIN DE PARTIE', small: this.score.toLocaleString('fr-FR'), dur: 4, style: 'mission' });
      this.sfx('gameOver');
      return;
    }
    this.ball++;
    this.startBall();
  }

  // ————— Utilitaires —————

  modeMult(): number {
    return this.wizardT > 0 ? 2 : 1;
  }

  private add(points: number, e: PhysEvent, popup = true): void {
    const v = points * this.modeMult();
    this.score += v;
    if (popup && v >= 1000) this.fx.push({ type: 'popup', text: `+${v.toLocaleString('fr-FR')}`, x: e.at.x, y: e.at.y - 18, color: v >= 2500 ? this.def.theme.secondary : '#ffffff', points: v });
  }

  private addRaw(points: number): void {
    this.score += points;
  }

  private msg(m: DmdMessage): void {
    this.messages.push(m);
  }

  private sfx(name: SfxName, vol = 1, pitch = 1): void {
    this.fx.push({ type: 'sfx', name, vol, pitch });
  }

  /** État des lampes : 0 éteinte, 1 allumée, 2 clignotante. */
  light(key: string): 0 | 1 | 2 {
    const [kind, rest] = [key.slice(0, key.indexOf(':') < 0 ? key.length : key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    switch (kind) {
      case 'shootAgain':
        return this.ballSaveT > 0 ? (this.ballSaveT < 2 ? 2 : 1) : 0;
      case 'mult':
        return this.bonusMult >= Number(rest) ? 1 : 0;
      case 'lock': {
        const n = Number(rest);
        if (this.locked >= n) return 1;
        return this.lockLit && n === this.locked + 1 ? 2 : 0;
      }
      case 'mission': {
        const n = Number(rest);
        if (this.missionsDone >= n) return 1;
        return this.mission && this.mission.index + 1 === n ? 2 : 0;
      }
      case 'extraBall':
        return this.extraBalls > 0 ? 1 : 0;
      case 'lane': {
        const ids = this.topLaneIds();
        if (this.phase !== 'over' && this.skillLane >= 0 && ids[this.skillLane] === rest && this.skillT < 5) return 2;
        return this.lit.has(rest) ? 1 : 0;
      }
      case 'shot':
        return this.shotLight(rest);
      default:
        return 0;
    }
  }

  private shotLight(shot: string): 0 | 1 | 2 {
    if (this.wizardT > 0) return 2;
    if (this.multiball) {
      if (matchesAny(shot, this.def.rules.jackpotShots)) return 2;
      if (shot === 'saucer' && this.superLit) return 2;
      return 0;
    }
    if (this.mission && matchesAny(shot, this.def.missions[this.mission.index].shots)) return 2;
    if (shot === 'saucer' && (this.lockLit || this.wizardReady || (!this.mission && this.missionsDone < this.def.missions.length))) return this.lockLit || this.wizardReady ? 2 : 1;
    return 0;
  }

  /** Texte d'état pour l'interface (mission, temps, mode). */
  status(): { title: string; detail: string; time: number } | null {
    if (this.wizardT > 0) return { title: this.def.wizard.name, detail: 'Tout compte double', time: this.wizardT };
    if (this.multiball) return { title: 'Multibille', detail: this.superLit ? 'Super jackpot au trou !' : `Jackpot : ${this.jackpot.toLocaleString('fr-FR')}`, time: 0 };
    if (this.mission) {
      const m = this.def.missions[this.mission.index];
      return { title: m.name, detail: `${m.desc} (${this.mission.progress}/${this.mission.count})`, time: this.mission.timeLeft };
    }
    return null;
  }
}
