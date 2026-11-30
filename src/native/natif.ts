/**
 * Appli Android (Capacitor) : bouton retour du téléphone et mise en arrière-plan.
 *
 * Dans le navigateur, rien ne change (la pause quand l'onglet est caché est gérée par
 * l'écran de jeu). Dans l'appli, le bouton retour suit backAction() au lieu de fermer
 * le flipper en pleine bille.
 */
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import type { App } from '../app/app';
import { backAction } from './back';
import { VERSION } from './version';

/** Vrai dans l'appli Android. */
export const isNative = (): boolean => Capacitor.isNativePlatform();

/** Branche le bouton retour et la mise en arrière-plan (sans effet dans le navigateur). */
export function initNatif(app: App): void {
  if (!isNative()) return;
  document.documentElement.classList.add('natif');
  // Retour et arrière-plan : événements « kevretour » / « kevpause » / « kevreprise » envoyés au document
  // par MainActivity. Les écouteurs du plugin App peuvent être effacés par Capacitor au démarrage de la page.
  document.addEventListener('kevretour', () => {
    const s = app.play?.status();
    const a = backAction(document.body.dataset.screen, !!s?.paused, !!s?.finished);
    console.info(`KEVFLIP retour : ${a}`);
    if (a === 'pause') app.play?.pause();
    else if (a === 'resume') app.play?.resumePlay();
    else if (a === 'title') app.go('title');
    else if (a === 'exit') void CapApp.exitApp();
  });
  // « pause » arrive dès que l'activité passe derrière (bouton accueil, appel) ; appStateChange
  // peut n'arriver qu'au retour dans l'appli.
  document.addEventListener('kevpause', () => app.play?.pause());
  void CapApp.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) app.play?.pause();
  });
  console.info(`KEVFLIP natif prêt v${VERSION}`);
}
