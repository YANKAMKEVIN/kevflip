import type { ScreenName } from '../app/app';

export type BackAction = 'pause' | 'resume' | 'title' | 'exit' | 'none';

const MENUS: ScreenName[] = ['tables', 'records', 'achievements', 'settings', 'howto'];

/** Que fait le bouton retour du téléphone sur cet écran ? En partie : pause, puis reprise ;
 * fin de partie et menus : retour au titre ; titre : sortie de l'appli. */
export function backAction(screen: string | undefined, paused: boolean, finished: boolean): BackAction {
  if (screen === 'game') return finished ? 'title' : paused ? 'resume' : 'pause';
  if (screen === 'title') return 'exit';
  return (MENUS as string[]).includes(screen ?? '') ? 'title' : 'none';
}
