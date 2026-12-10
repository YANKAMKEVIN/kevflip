import type { App } from '../../app/app';
import { Session } from '../../app/session';
import { Autopilot } from '../../bot/autopilot';
import { fmtScore } from '../../core/format';
import { Input } from '../../input/input';
import { guideLearned, guideStep, guideView } from '../../meta/guide';
import { records } from '../../meta/progression';
import { DmdDirector, DmdView } from '../../render/dmd';
import { borneX, mouvementReduit, ralenti, stylePopup } from '../../render/juice';
import { Renderer } from '../../render/renderer';
import { DUREE as DUREE_ALLUMAGE, departsSalves, relais } from '../../render/allumage';
import { getTable } from '../../tables/index';
import type { TableDef } from '../../tables/types';
import { artUrl, loadArt } from '../art';
import { button, h, setScreen } from '../dom';
import { GuideLayer } from '../guideLayer';
import { Fronton } from '../widgets/fronton';
import { renderSettings } from './menus';
import { renderVerdict } from './verdict';

/** Écran de jeu : table, afficheur à points, état de mission, pause et fin de partie. */
export class PlayScreen {
  readonly def: TableDef;
  session: Session;
  private renderer: Renderer;
  private dmd = new DmdDirector();
  private dmdView: DmdView;
  private input: Input;
  private raf = 0;
  private last = 0;
  private ralentiT = 0;
  private ralentiF = 1;
  private overlay: HTMLElement;
  private statusEl: HTMLElement;
  private timerBar: HTMLElement;
  private tableWrap: HTMLElement;
  private hud!: HTMLElement;
  private canvas: HTMLCanvasElement;
  private fpsEl: HTMLElement;
  private missionList: HTMLElement;
  private savedKey = '';
  private overT = 0;
  private finished = false;
  private frameTimes: number[] = [];
  private ro: ResizeObserver | null = null;
  private disposed = false;
  private guide = new GuideLayer();
  private fronton: Fronton;
  /** Place de la table dans la zone de jeu (pixels CSS) : échelle et coin haut gauche. */
  private place = { scale: 1, ox: 0, oy: 0 };
  private readonly touch = typeof matchMedia === 'function' && matchMedia('(hover: none), (pointer: coarse)').matches;

  constructor(
    private app: App,
    tableId: string,
    resume: boolean,
  ) {
    this.def = getTable(tableId);
    const snap = resume ? (app.profile.resume ?? undefined) : undefined;
    this.session = new Session(this.def, (Date.now() & 0xffffff) + 7, app.settings.balls, snap);
    app.profile.lastTable = this.def.id;
    setScreen('game');
    this.fronton = new Fronton(this.session.game.ballsTotal);
    const t = this.def.theme;
    this.canvas = h('canvas', { class: 'table-canvas', 'data-testid': 'table-canvas' });
    const dmdCanvas = h('canvas', { class: 'dmd', 'data-testid': 'dmd' });
    this.statusEl = h('div', { class: 'status-text', 'data-testid': 'status' });
    this.timerBar = h('div', { class: 'timer-fill' });
    this.fpsEl = h('div', { class: 'fps' });
    this.overlay = h('div', { class: 'overlay hidden', 'data-testid': 'overlay' });
    this.tableWrap = h(
      'div',
      { class: 'table-wrap', 'data-testid': 'touch-zone' },
      this.canvas,
      (this.hud = h(
        'div',
        { class: 'hud-buttons' },
        h('button', { class: 'hud-btn', 'aria-label': 'Pause', 'data-testid': 'pause', onclick: () => this.pause() }, 'Ⅱ'),
        h('button', { class: 'hud-btn', 'aria-label': 'Secouer', 'data-testid': 'nudge', onclick: () => this.nudge(Math.random() < 0.5 ? -1 : 1) }, '⇆'),
      )),
      h('div', { class: 'touch-hint', 'data-testid': 'touch-hint' }, h('span', {}, 'Batteur gauche'), h('span', {}, 'Batteur droit · lanceur')),
      this.guide.el,
      this.fpsEl,
    );
    this.missionList = h('ol', { class: 'mission-list' });
    const portrait = artUrl(this.def.portrait);
    const top = records(app.profile, this.def.id).slice(0, 3);
    const screen = h(
      'section',
      { class: 'screen game-screen', style: `--accent:${t.primary};--accent2:${t.secondary};--ratio:${(this.def.width / this.def.height).toFixed(4)}` },
      h(
        'aside',
        { class: 'side side-l' },
        h('div', { class: 'guardian', style: portrait ? `background-image:url('${portrait}')` : '' }),
        h('h3', {}, this.def.name),
        h('p', { class: 'guardian-line' }, `« ${this.def.guardianLine} »`),
        h('h4', {}, 'Missions'),
        this.missionList,
      ),
      h('div', { class: 'center' }, h('div', { class: 'fronton' }, this.fronton.el, h('div', { class: 'dmd-wrap' }, dmdCanvas)), h('div', { class: 'status' }, this.statusEl, h('div', { class: 'timer' }, this.timerBar)), this.tableWrap),
      h(
        'aside',
        { class: 'side side-r' },
        h('h4', {}, 'Records'),
        h('ol', { class: 'mini-rec' }, ...top.map((r) => h('li', {}, h('span', {}, r.initials), h('span', {}, fmtScore(r.score))))),
        h('h4', { class: 'keys-title' }, 'Commandes'),
        h('ul', { class: 'keys' }, h('li', {}, 'Batteurs : Maj / ← →'), h('li', {}, 'Lanceur : Espace (maintenir)'), h('li', {}, 'Secouer : X / N'), h('li', {}, 'Pause : Échap')),
      ),
      this.overlay,
    );
    app.root.append(screen);
    this.dmdView = new DmdView(dmdCanvas);
    this.dmdView.setColor(t.dmd);
    this.renderer = new Renderer(this.canvas, this.def, null);
    this.renderer.quality = app.settings.quality === 'basse' ? 'basse' : 'haute';
    // Mouvement réduit : la table est allumée d'emblée.
    if (mouvementReduit()) this.renderer.allumage = DUREE_ALLUMAGE;
    void loadArt(this.def.art).then((img) => this.renderer.setArt(img));
    this.input = new Input(this.tableWrap, {
      controls: () => (this.session.paused || this.finished ? null : this.session.controls),
      plungerReady: () => !!this.session.world.plungerBall() && this.session.world.balls.length === 1,
      nudge: (d) => this.nudge(d),
      pause: () => (this.session.paused ? this.resumePlay() : this.pause()),
      firstGesture: () => {
        app.audio.unlock();
        app.audio.startMusic(this.def.id);
      },
    });
    this.layout();
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(this.tableWrap);
    document.addEventListener('visibilitychange', this.onVisibility);
    app.audio.unlock();
    app.audio.startMusic(this.def.id);
    this.exposeHooks();
    this.raf = requestAnimationFrame(this.frame);
  }

  private onVisibility = (): void => {
    if (document.hidden && !this.session.paused && !this.finished) this.pause();
  };

  /** Ajuste la taille du canvas au rapport largeur/hauteur de la table. */
  private layout(): void {
    const r = this.tableWrap.getBoundingClientRect();
    const ratio = this.def.width / this.def.height;
    let w = r.width;
    let hgt = w / ratio;
    if (hgt > r.height) {
      hgt = r.height;
      w = hgt * ratio;
    }
    this.canvas.style.width = `${Math.floor(w)}px`;
    this.canvas.style.height = `${Math.floor(hgt)}px`;
    // Boutons collés au bord droit de la table (ou dans la marge s'il y en a).
    const side = (r.width - w) / 2;
    this.hud.style.right = side > 56 ? `${side - 54}px` : `${side + 8}px`;
    this.place = { scale: w / this.def.width, ox: this.canvas.offsetLeft, oy: this.canvas.offsetTop };
    this.renderer.resize(Math.floor(w), Math.floor(hgt));
    this.dmdView.resize();
  }

  private frame = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    this.input.pollGamepad();
    // Ralenti bref sur les gros moments : le temps de jeu ralentit, l'affichage reste fluide.
    const lent = this.ralentiT > 0 ? this.ralentiF : 1;
    this.ralentiT = Math.max(0, this.ralentiT - dt);
    this.session.tick(dt * lent);
    this.consumeFx();
    const g = this.session.game;
    this.dmd.push(g.messages.splice(0));
    const st = g.status();
    this.dmd.update(dt, { score: g.score, ball: g.ball, balls: g.ballsTotal, mult: g.bonusMult, status: st, phase: g.phase }, now / 1000);
    this.dmdView.draw(this.dmd.buf);
    this.fronton.update(g.score, g.ball);
    const avant = this.renderer.allumage;
    this.renderer.draw(this.session, this.session.paused ? 0 : dt);
    this.sonsAllumage(avant, this.renderer.allumage);
    this.updateStatus();
    this.updateGuide();
    this.autosave();
    this.perf(dt);
    if (g.phase === 'over' && !this.finished) {
      this.overT += dt;
      if (this.overT > 1.6) this.gameOver();
    }
  };

  /** Relais qui claquent à chaque section allumée, puis les deux salves de toutes les lampes. */
  private sonsAllumage(t0: number, t1: number): void {
    if (t1 <= t0 || t0 >= DUREE_ALLUMAGE) return;
    const vib = this.app.settings.vibration && typeof navigator.vibrate === 'function';
    for (const i of relais(t0, t1)) {
      this.app.audio.play('relais', 0.9, 1 + i * 0.12);
      if (vib) navigator.vibrate(10);
    }
    for (const i of departsSalves(t0, t1)) {
      this.app.audio.play('salve', 0.9, 1 + i);
      // Toutes les lampes d'un coup : un éclair chaud sur toute la table.
      this.renderer.fx.doFlash('#ffe6a8', 0.5);
    }
  }

  private consumeFx(): void {
    const fx = this.session.game.fx.splice(0);
    const vib = this.app.settings.vibration && typeof navigator.vibrate === 'function';
    for (const f of fx) {
      switch (f.type) {
        case 'sfx':
          this.app.audio.play(f.name, f.vol, f.pitch);
          break;
        case 'popup':
          this.renderer.fx.popup(f.text, borneX(f.x, f.text, stylePopup(f.points ?? 5_000).taille, this.def.width), f.y, f.color ?? '#fff', f.points);
          break;
        case 'ring':
          this.renderer.fx.ring(f.x, f.y, f.r, f.color);
          break;
        case 'slowmo': {
          const r = ralenti(f.moment, mouvementReduit());
          if (r.duree > this.ralentiT) {
            this.ralentiT = r.duree;
            this.ralentiF = r.facteur;
          }
          break;
        }
        case 'burst':
          this.renderer.fx.burst(f.x, f.y, f.color, f.n);
          break;
        case 'flash':
          this.renderer.fx.doFlash(f.color, f.power);
          break;
        case 'shake':
          this.renderer.fx.doShake(f.power);
          break;
        case 'vibrate':
          if (vib) navigator.vibrate(f.ms);
          break;
      }
    }
  }

  private updateStatus(): void {
    const g = this.session.game;
    const st = g.status();
    const text = st ? `${st.title} — ${st.detail}` : g.phase === 'plunge' ? `Bille ${g.ball}/${g.ballsTotal} · tire le lanceur` : `Bille ${g.ball}/${g.ballsTotal} · bonus x${g.bonusMult}${g.extraBalls ? ' · extra ball' : ''}`;
    if (this.statusEl.textContent !== text) this.statusEl.textContent = text;
    let frac = 0;
    if (st && st.time > 0) {
      const total = g.wizardT > 0 ? this.def.wizard.time : g.mission ? this.def.missions[g.mission.index].time : 1;
      frac = Math.max(0, Math.min(1, st.time / total));
    }
    this.timerBar.style.transform = `scaleX(${frac})`;
    const items = this.def.missions.map((m, i) => {
      const done = i < g.missionsDone;
      const active = g.mission?.index === i;
      return `<li class="${done ? 'done' : ''} ${active ? 'active' : ''}">${m.name}</li>`;
    });
    items.push(`<li class="${g.wizardT > 0 ? 'active' : ''} wizard">${this.def.wizard.name}</li>`);
    const html = items.join('');
    if (this.missionList.innerHTML !== html) this.missionList.innerHTML = html;
    this.tableWrap.classList.toggle('show-hint', this.app.profile.guide && g.phase === 'plunge' && g.ball === 1 && this.session.time < 8);
  }

  /** Premier geste guidé : main fantôme sur le lanceur puis sur les batteurs, jusqu'au premier coup de batteur. */
  private updateGuide(): void {
    const s = this.session;
    const step = guideStep({ done: this.app.profile.guide, phase: s.game.phase, plungerReady: !!s.world.plungerBall(), holding: s.controls.plunger, auto: !!s.autopilot, paused: s.paused || this.finished });
    if (guideLearned(step, s.controls)) {
      this.app.profile.guide = true;
      this.app.save();
      this.guide.update(null, 1, 0, 0);
      return;
    }
    // La main fantôme attend que la table soit allumée (2 s) pour ne pas cacher la mise sous tension.
    const visible = step && !this.renderer.allumageEnCours ? step : null;
    this.guide.update(visible ? guideView(visible, this.def, this.touch) : null, this.place.scale, this.place.ox, this.place.oy);
  }

  /** Sauvegarde de reprise au début de chaque bille. */
  private autosave(): void {
    const g = this.session.game;
    if (g.phase !== 'plunge') return;
    const key = `${g.ball}:${g.extraBalls}:${g.score}`;
    if (key === this.savedKey) return;
    this.savedKey = key;
    this.app.profile.resume = g.snapshot();
    this.app.save();
  }

  private perf(dt: number): void {
    this.frameTimes.push(dt);
    if (this.frameTimes.length > 120) this.frameTimes.shift();
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    if (this.app.settings.showFps) this.fpsEl.textContent = `${Math.round(1 / avg)} i/s`;
    else if (this.fpsEl.textContent) this.fpsEl.textContent = '';
    // Qualité automatique : bascule en mode économie si l'appareil peine.
    if (this.app.settings.quality === 'auto' && this.frameTimes.length >= 120 && avg > 1 / 40 && this.renderer.quality === 'haute') {
      this.renderer.quality = 'basse';
      this.layout();
    }
  }

  /** Pause et fin de partie (bouton retour de l'appli Android). */
  status(): { paused: boolean; finished: boolean } {
    return { paused: this.session.paused, finished: this.finished };
  }

  nudge(dir: -1 | 1): void {
    if (this.session.paused || this.finished) return;
    this.session.game.nudge(dir);
  }

  pause(): void {
    if (this.finished || this.session.paused) return;
    this.session.paused = true;
    this.session.controls = { left: false, right: false, plunger: false };
    this.showOverlay(
      h(
        'div',
        { class: 'overlay-panel pause-panel' },
        h('h2', {}, 'Pause'),
        h('p', { class: 'muted' }, `${this.def.name} · bille ${this.session.game.ball}/${this.session.game.ballsTotal} · ${fmtScore(this.session.game.score)}`),
        button('Reprendre', () => this.resumePlay(), { testid: 'resume-play', cls: 'primary' }),
        button('Réglages', () => this.pauseSettings(), { testid: 'pause-settings' }),
        button('Recommencer', () => this.restart(), { testid: 'restart' }),
        button('Quitter (reprise possible)', () => this.app.go('title'), { testid: 'quit' }),
      ),
    );
  }

  private pauseSettings(): void {
    this.overlay.replaceChildren();
    renderSettings(this.app, 'pause', this.overlay, () => {
      this.renderer.quality = this.app.settings.quality === 'basse' ? 'basse' : 'haute';
      this.layout();
      this.session.paused = false;
      this.pause();
    });
  }

  resumePlay(): void {
    if (!this.session.paused) return;
    this.hideOverlay();
    this.session.paused = false;
    this.last = 0;
  }

  private restart(): void {
    this.app.profile.resume = null;
    this.app.save();
    this.app.go('game', this.def.id);
  }

  private showOverlay(content: HTMLElement): void {
    this.overlay.replaceChildren(content);
    this.overlay.classList.remove('hidden');
  }

  private hideOverlay(): void {
    this.overlay.classList.add('hidden');
    this.overlay.replaceChildren();
  }

  /** Fin de partie : le profil est mis à jour et l'écran de verdict s'ouvre par-dessus la table. */
  private gameOver(): void {
    this.finished = true;
    const g = this.session.game;
    this.guide.update(null, 1, 0, 0);
    setScreen('gameover');
    this.showOverlay(renderVerdict(this.app, this.def, { ...g.summary, score: g.score }));
  }

  /** Accès de test : état, pilote automatique, accélération. */
  private exposeHooks(): void {
    (window as unknown as { __kevflip: unknown }).__kevflip = {
      state: () => {
        const g = this.session.game;
        return { table: this.def.id, phase: g.phase, ball: g.ball, score: g.score, balls: this.session.world.balls.length, mission: g.mission?.index ?? -1, missionsDone: g.missionsDone, multiball: g.multiball, paused: this.session.paused, finished: this.finished, quality: this.renderer.quality, guide: this.guide.shown ? (this.guide.el.dataset.step ?? null) : null, allumage: this.renderer.allumage, controls: { ...this.session.controls }, pull: this.session.pull, flippers: this.session.world.flippers.map((f) => f.angle), fx: { popups: this.renderer.fx.popups.length, ondes: this.renderer.fx.ondes.length }, batteurs: { ...this.renderer.batteurs } };
      },
      setAuto: (on: boolean, speed = 1) => {
        this.session.autopilot = on ? new Autopilot(this.session.rng) : null;
        this.session.speed = speed;
      },
      summary: () => ({ ...this.session.game.summary, score: this.session.game.score }),
    };
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.input.dispose();
    this.ro?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    // Partie quittée en cours : la reprise reste disponible (instantané du début de bille).
    if (!this.finished) this.app.save();
  }
}
