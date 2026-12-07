import { Audio } from '../audio/audio';
import type { Profile, SaveStore, Settings } from '../save/save';
import { renderAchievements, renderHowto, renderRecords, renderSettings, renderTables } from '../ui/screens/menus';
import { renderTitle } from '../ui/screens/title';
import { PlayScreen } from '../ui/screens/play';

export type ScreenName = 'title' | 'tables' | 'records' | 'achievements' | 'settings' | 'howto' | 'game';

/** Contexte partagé par les écrans. */
export class App {
  profile: Profile;
  settings: Settings;
  readonly audio = new Audio();
  play: PlayScreen | null = null;
  /** Message affiché une fois (sauvegarde restaurée…). */
  notice: string | null = null;

  constructor(
    readonly root: HTMLElement,
    readonly store: SaveStore,
  ) {
    const r = store.read();
    this.profile = r.profile;
    if (r.restored) this.notice = 'Sauvegarde restaurée depuis la copie de secours.';
    else if (r.error) this.notice = 'Sauvegarde illisible : nouveau profil créé.';
    this.settings = store.loadSettings();
    this.applyAudio();
  }

  applyAudio(): void {
    this.audio.volumes = { master: this.settings.master, music: this.settings.music, sfx: this.settings.sfx };
    this.audio.applyVolumes();
  }

  save(): boolean {
    return this.store.write(this.profile);
  }

  saveSettings(): void {
    this.store.saveSettings(this.settings);
    this.applyAudio();
  }

  go(screen: ScreenName, param?: string): void {
    if (screen !== 'game' && this.play) {
      this.play.dispose();
      this.play = null;
      this.audio.stopMusic();
    }
    this.root.replaceChildren();
    switch (screen) {
      case 'title':
        renderTitle(this);
        break;
      case 'tables':
        renderTables(this);
        break;
      case 'records':
        renderRecords(this, param);
        break;
      case 'achievements':
        renderAchievements(this);
        break;
      case 'settings':
        renderSettings(this, param === 'pause' ? 'pause' : 'menu');
        break;
      case 'howto':
        renderHowto(this);
        break;
      case 'game':
        this.play = new PlayScreen(this, param ?? 'lagon', false);
        break;
    }
  }

  /** Reprend la partie sauvegardée (début de la bille en cours). */
  resume(): void {
    const snap = this.profile.resume;
    if (!snap) return;
    this.root.replaceChildren();
    this.play = new PlayScreen(this, snap.tableId, true);
  }
}
