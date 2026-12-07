/**
 * Parcours complet de l'appli Android de KEVFLIP sur un vrai Android (émulateur de la CI ou
 * téléphone branché en USB) : installation, démarrage, visuels et polices embarqués, pont natif,
 * table choisie au doigt, lanceur et batteurs au toucher, bouton retour, arrière-plan, paysage,
 * cadence d'images, retour aux menus puis sortie de l'appli.
 *
 * Lancer : npm run mobile:test -- [chemin/vers/app.apk]
 * (APK de debug par défaut : il autorise l'inspection de la WebView par adb)
 */
import { back, check, diag, finish, front, homeAndBack, inForeground, launch, measureFps, MIN_FPS, repos, rotate, sh, shot, sleep, tapOn, until, VERSION } from './android-kit.mjs';

const APK = process.argv[2] || 'android/app/build/outputs/apk/debug/app-debug.apk';
const state = (page) => page.evaluate(() => window.__kevflip.state());
/** Appli au premier plan et partie en cours : sur l'émulateur, quand l'écran d'accueil d'Android
 * repasse devant, l'appli se met en pause comme sur un vrai téléphone ; on reprend alors la partie
 * au doigt, comme un joueur, avant de toucher la table. */
async function enJeu(page) {
  await front();
  if (!(await state(page)).paused) return;
  await tapOn(page, '[data-testid=resume-play]');
  await page.waitForFunction(() => !window.__kevflip.state().paused, null, { timeout: 5000 }).catch(() => {});
}
const screen = (page) => page.evaluate(() => document.body.dataset.screen);

/**
 * Ouvre une table d'un toucher au centre de sa carte (sur l'illustration). Un toucher arrivé dans
 * la page doit ouvrir la table : s'il n'ouvre rien, c'est un échec, sans nouvel essai. Seul un
 * toucher que l'émulateur n'a jamais remis à la page (aucun « click » reçu) est rejoué, 3 fois au
 * plus, comme les appuis sur le lanceur et les batteurs.
 */
async function ouvrirTable(page, sel) {
  for (let k = 1; k <= 3; k++) {
    await page.evaluate(() => {
      window.__clic = null;
      document.addEventListener('click', (e) => (window.__clic = `${e.target.tagName}.${e.target.className}`), { capture: true, once: true });
    });
    if (!(await tapOn(page, sel))) return check(false, `la carte ${sel} est recouverte : le toucher tombe à côté`);
    const ouverte = await page.waitForFunction(() => document.body.dataset.screen === 'game' && !!window.__kevflip, null, { timeout: 20000 }).then(() => true, () => false);
    if (ouverte) return check(true, `la table s’ouvre au toucher de son illustration${k > 1 ? ` (au toucher n° ${k} : les précédents n'étaient pas arrivés dans la page)` : ''}`);
    const clic = await Promise.race([page.evaluate(() => window.__clic), sleep(10000).then(() => 'page injoignable')]).catch(() => 'page injoignable');
    if (clic) return check(false, `la table s’ouvre au toucher (toucher reçu par la page sur ${clic}, mais la table ne s'ouvre pas)`);
    console.log("      toucher non remis à la page par l'émulateur (aucun « click » reçu) : rejoué");
  }
  return check(false, 'la table s’ouvre au toucher (3 touchers envoyés, aucun n’est arrivé dans la page)');
}

let error = null;
try {
  const t0 = Date.now();
  const page = await launch(APK);
  await until(page, 'le jeu démarre', () => document.body.dataset.screen === 'title' && !!document.querySelector('[data-testid=play]'), 30000);
  check(true, `appli ouverte et écran titre affiché en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // Les trois lettrages du jeu : Monoton (néon du logo et des titres), Outfit (textes), Bungee
  // (chiffres dessinés sur la table, que l'appli précharge une fois ses feuilles de style lues).
  // Chacun doit être chargé, et tous viennent de l'appli elle-même. Le parcours ne charge rien
  // lui-même : il laisse à l'appli le temps de finir (document chargé, polices prêtes, 15 s au plus).
  await page.waitForFunction(() => document.readyState === 'complete', null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page
    .waitForFunction(() => ['Monoton', 'Outfit', 'Bungee'].every((n) => [...document.fonts].some((f) => f.family.includes(n) && f.status === 'loaded')), null, { timeout: 15000, polling: 250 })
    .catch(() => {});
  const fonts = await page.evaluate(() => {
    const faces = [...document.fonts];
    const loaded = (name) => document.fonts.check(`20px ${name}`) && faces.some((f) => f.family.includes(name) && f.status === 'loaded');
    return {
      missing: ['Monoton', 'Outfit', 'Bungee'].filter((n) => !loaded(n)),
      broken: faces.filter((f) => f.status === 'error').map((f) => f.family),
      logo: getComputedStyle(document.querySelector('[data-testid=logo]')).fontFamily,
      files: performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /\.(woff2?|ttf|otf)(\?|$)/.test(u)),
      origin: new URL(document.URL).origin,
    };
  });
  const outside = fonts.files.filter((u) => !u.startsWith(fonts.origin));
  check(
    fonts.missing.length === 0 && fonts.broken.length === 0 && fonts.logo.includes('Monoton') && outside.length === 0,
    `polices embarquées chargées (hors ligne) : Monoton, Outfit, Bungee${fonts.missing.length ? ` ; non chargées : ${fonts.missing.join(', ')}` : ''}${fonts.broken.length ? ` ; en erreur : ${fonts.broken.join(', ')}` : ''}${outside.length ? ` ; venues d'ailleurs : ${outside.join(', ')}` : ''}`,
  );
  check(await page.evaluate(() => window.Capacitor?.isNativePlatform() && document.documentElement.classList.contains('natif')), 'pont natif Capacitor actif');
  check((await sh('logcat -d -s Capacitor/Console:*')).includes(`KEVFLIP natif prêt v${VERSION}`), `plugin App branché (journal : « natif prêt v${VERSION} »)`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'portrait : aucun débordement horizontal');
  await shot('1-titre');
  await repos('écran titre');

  // Menus au doigt : Tables, puis le bouton retour revient au titre. (« Jouer » mène droit à la
  // première bille ; le choix des tables est le bouton discret du bas.)
  await tapOn(page, '[data-testid=tables]');
  await until(page, 'choix des tables au toucher de « Tables »', () => document.body.dataset.screen === 'tables');
  await back();
  if (!(await until(page, 'retour depuis les tables : écran titre', () => document.body.dataset.screen === 'title', 8000))) await diag('retour depuis les tables');
  else check(true, 'retour depuis les tables : écran titre');
  await tapOn(page, '[data-testid=tables]');
  await until(page, 'choix des tables', () => document.body.dataset.screen === 'tables');
  await shot('2-tables');
  await repos('choix des tables');

  // Table du Lagon, ouverte dès le départ
  if (!(await ouvrirTable(page, '[data-testid=table-lagon]'))) throw new Error('la partie n’a pas démarré');
  const artOk = await page
    .waitForFunction(() => performance.getEntriesByType('resource').some((e) => /table_lagon[^/]*\.webp$/.test(e.name)), null, { timeout: 30000 })
    .then(() => true, () => false);
  check(artOk, 'plateau peint embarqué et chargé');
  const colours = await page.evaluate(() => {
    const c = document.querySelector('[data-testid=table-canvas]');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 4 * 97) seen.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
    return seen.size;
  });
  check(colours > 40, `table dessinée (${colours} teintes à l'écran)`);

  // Lanceur : doigt maintenu sur la moitié droite, puis relâché. Chaque appui est rejoué (4 fois
  // au plus) si l'écran d'accueil d'Android est passé devant pendant l'appui.
  let tendu = false;
  for (let k = 0; k < 4 && (await state(page)).phase !== 'play'; k++) {
    await enJeu(page);
    await tapOn(page, '[data-testid=touch-zone]', { holdMs: 2500, background: true, fx: 0.8, fy: 0.7 });
    await sleep(1200);
    tendu ||= (await state(page)).controls.plunger;
    await page.waitForFunction(() => window.__kevflip.state().phase === 'play', null, { timeout: 8000 }).catch(() => {});
  }
  check(tendu, 'doigt à droite : le lanceur se tend');
  check((await state(page)).phase === 'play', 'doigt relâché : la bille part');
  // Batteur gauche : doigt maintenu sur la moitié gauche
  let leve = false;
  for (let k = 0; k < 4 && !leve; k++) {
    await enJeu(page);
    await tapOn(page, '[data-testid=touch-zone]', { holdMs: 2500, background: true, fx: 0.2, fy: 0.7 });
    leve = await page.waitForFunction(() => window.__kevflip.state().controls.left, null, { timeout: 2500, polling: 50 }).then(() => true, () => false);
    await sleep(1500);
  }
  check(leve, 'doigt à gauche : le batteur gauche se lève');
  await sleep(1600);
  await shot('3-partie');

  // Cadence : le pilote automatique joue pendant la mesure
  await enJeu(page);
  await page.evaluate(() => window.__kevflip.setAuto(true, 1));
  const fps = await measureFps(page);
  check(fps >= MIN_FPS, `cadence en partie : ${fps.toFixed(0)} images/s (minimum ${MIN_FPS} sur l'émulateur sans carte graphique)`);

  // Bouton retour du téléphone : pause, puis reprise
  console.log(`      état avant retour : ${JSON.stringify(await state(page))}`);
  await back();
  if (await until(page, 'retour en partie : pause', () => window.__kevflip.state().paused && !!document.querySelector('[data-testid=resume-play]'), 8000)) check(true, "retour en partie : pause (l'appli ne se ferme pas)");
  else await diag(`état après retour : ${JSON.stringify(await state(page))}`);
  await shot('4-pause');
  await back();
  if (await until(page, 'retour en pause : reprise', () => !window.__kevflip.state().paused, 8000)) check(true, 'retour en pause : la partie reprend');

  // Arrière-plan (bouton accueil) puis retour dans l'appli
  await homeAndBack();
  await page.waitForFunction(() => window.__kevflip.state().paused, null, { timeout: 10000 }).catch(() => {});
  const bg = await state(page);
  if (!check(bg.paused && (await screen(page)) === 'game', `après un passage en arrière-plan : partie conservée, en pause (${JSON.stringify({ paused: bg.paused, phase: bg.phase })})`)) await diag('après accueil');

  // Paysage (téléphone tenu à l'horizontale)
  await rotate(page, 1);
  const land = await page.evaluate(() => {
    const c = document.querySelector('[data-testid=table-canvas]').getBoundingClientRect();
    const r = document.querySelector('[data-testid=resume-play]')?.getBoundingClientRect();
    const inside = (b) => !!b && b.width > 0 && b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1;
    return { w: innerWidth, h: innerHeight, landscape: innerWidth > innerHeight, overflow: document.documentElement.scrollWidth > innerWidth + 1, table: inside(c), resume: inside(r) };
  });
  check(land.landscape && !land.overflow && land.table && land.resume, `paysage : table et bouton « Reprendre » entiers à l'écran (${JSON.stringify(land)})`);
  await shot('5-paysage');
  await rotate(page, 0);

  // Quitter la partie depuis la pause, puis sortir de l'appli par le bouton retour
  if (!(await state(page)).paused) await back();
  await until(page, 'pause avant de quitter', () => !!document.querySelector('[data-testid=quit]'), 8000);
  await tapOn(page, '[data-testid=quit]');
  await until(page, 'retour au titre depuis la partie', () => document.body.dataset.screen === 'title', 15000);
  check(await page.locator('[data-testid=resume]').isVisible().catch(() => false), 'partie quittée : « Reprendre » proposé au titre');
  await back();
  await sleep(2500);
  if (!check(!(await inForeground()), "retour depuis le titre : l'appli se ferme")) await diag('retour au titre');
} catch (e) {
  error = e;
}
await finish(error);
