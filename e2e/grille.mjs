/**
 * Grille de qualité mobile (tirée de l'étude des jeux les plus téléchargés), mesurée sur un
 * téléphone debout : un seul gros bouton à l'accueil, sous le pouce ; un toucher avant la première
 * bille ; premier geste guidé par une main fantôme, fait en moins de 10 s, puis jamais remontré ;
 * cibles d'au moins 48 px ; textes à 4,5:1 au moins ; fin de partie en file, relance en un toucher.
 * Usage : npm run build && node e2e/grille.mjs   (BASE_URL pour viser un autre serveur)
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { geometry, lowContrast, MIN_CONTRAST, MIN_TARGET, reelReading, smallTargets, textContrasts } from './grille-kit.mjs';

const OUT = 'e2e/out';
mkdirSync(OUT, { recursive: true });
// E2E_PORT : autre port quand celui par défaut est pris (machine partagée avec d'autres jeux).
const PORT = Number(process.env.E2E_PORT) || 4183;
const BASE = process.env.BASE_URL ?? `http://localhost:${PORT}/`;
let server = null;
const failures = [];
const errors = [];
const log = (...a) => console.log('[grille]', ...a);
function check(ok, msg) {
  console.log(`[grille] ${ok ? '✓' : '✗'} ${msg}`);
  if (!ok) failures.push(msg);
  return ok;
}

async function startServer() {
  if (process.env.BASE_URL) return;
  server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    let html = null;
    try {
      const res = await fetch(BASE);
      if (res.ok) html = await res.text();
    } catch {
      /* attente */
    }
    if (html !== null) {
      // Un autre jeu peut déjà répondre sur ce port : on ne teste que KEVFLIP.
      if (!html.includes('<title>KEVFLIP</title>')) throw new Error(`le port ${PORT} sert un autre jeu : relancer avec E2E_PORT=<port libre>`);
      return;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('serveur de prévisualisation injoignable');
}

const waitScreen = (page, name, timeout = 30000) => page.waitForFunction((n) => document.body.dataset.screen === n, name, { timeout });
const state = (page) => page.evaluate(() => window.__kevflip.state());
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
/** Attend la fin des animations d'entrée (rebond du bouton, file de la fin de partie). */
const settled = (page) => page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))));
const tap = (page, testid) => page.locator(`[data-testid="${testid}"]`).first().tap();

async function phone(browser, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return { ctx, page };
}

/** Cibles et contrastes de l'écran courant. */
async function legible(page, name) {
  await settled(page);
  const small = await smallTargets(page);
  check(small.length === 0, `${name} : toutes les cibles font au moins ${MIN_TARGET} px${small.length ? ` (trop petites : ${small.join(', ')})` : ''}`);
  const { results } = await textContrasts(page);
  const low = lowContrast(results);
  const worst = results.reduce((a, b) => (b.ratio < a.ratio ? b : a), results[0]);
  check(low.length === 0, `${name} : ${results.length} textes à ${MIN_CONTRAST}:1 au moins (le plus faible : ${worst ? `${worst.ratio.toFixed(1)}:1 « ${worst.text} »` : 'aucun texte'})${low.length ? ` ; sous la barre : ${low.map((l) => `« ${l.text} » ${l.ratio.toFixed(2)}`).join(', ')}` : ''}`);
}

/** Accueil : un seul bouton d'action, assez grand, centré entre 72 et 79 % de la hauteur. */
async function home(page, label) {
  await waitScreen(page, 'title');
  await page.evaluate(() => document.fonts.ready);
  await settled(page);
  const primaries = await page.locator('.title-screen .btn.primary').count();
  check(primaries === 1, `${label} : un seul bouton d'action à l'accueil (${primaries})`);
  const g = await geometry(page, '.title-screen .btn.primary');
  check(g.w >= 240 && g.h >= 52, `${label} : bouton d'action de ${Math.round(g.w)} × ${Math.round(g.h)} px (au moins 240 × 52)`);
  check(g.cy >= 0.72 && g.cy <= 0.79 && Math.abs(g.cx - 0.5) < 0.02, `${label} : bouton d'action centré à ${(g.cy * 100).toFixed(1)} % de la hauteur (entre 72 et 79 %)`);
  // Identité « flipper électromécanique » : le verbe du jeu, le néon embarqué, le compteur à rouleaux.
  const id = await page.evaluate(() => ({
    verb: document.querySelector('.title-screen .btn.primary .cta-label').textContent,
    neon: document.fonts.check('40px Monoton') && getComputedStyle(document.querySelector('[data-testid=logo]')).fontFamily.includes('Monoton'),
    // Les trois lettrages embarqués : chargés (pas seulement déclarés), et aucun fichier venu d'ailleurs.
    fonts: ['Monoton', 'Outfit', 'Bungee'].filter((n) => !(document.fonts.check(`20px ${n}`) && [...document.fonts].some((f) => f.family.includes(n) && f.status === 'loaded'))),
    outside: performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /\.(woff2?|ttf|otf)(\?|$)/.test(u) && !u.startsWith(new URL(document.URL).origin)),
    bulbs: document.querySelectorAll('.title-screen .chenillard').length,
    poster: getComputedStyle(document.querySelector('.title-screen')).backgroundImage.includes('url('),
  }));
  check(id.verb === 'Lancer' || id.verb === 'Reprendre', `${label} : le bouton d'action dit « ${id.verb} » (le verbe du jeu, pas « Jouer »)`);
  check(id.neon, `${label} : logo en Monoton, police embarquée et chargée`);
  check(id.fonts.length === 0 && id.outside.length === 0, `${label} : Monoton, Outfit et Bungee embarquées et chargées${id.fonts.length ? ` (non chargées : ${id.fonts.join(', ')})` : ''}${id.outside.length ? ` (venues d'ailleurs : ${id.outside.join(', ')})` : ''}`);
  check(id.bulbs >= 2 && !id.poster, `${label} : enseigne à ampoules, et la peinture n'est plus une affiche plein écran`);
  const rec = await reelReading(page, '.title-screen [data-testid=rouleaux]');
  check(rec && rec.reels === 8 && rec.read === rec.score && rec.hidden, `${label} : compteur à rouleaux du record (${rec?.read})`);
  const overflow = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
  check(overflow[0] <= 1 && overflow[1] <= 1, `${label} : l'accueil tient dans l'écran, sans défilement`);
  await legible(page, `${label}, accueil`);
}

/** Une partie jouée par le pilote automatique jusqu'à l'écran de fin. */
async function playToEnd(page) {
  await page.evaluate(() => window.__kevflip.setAuto(true, 30));
  await waitScreen(page, 'gameover', 240000);
}

async function grille(browser) {
  // Petit téléphone : seulement l'accueil (le reste du parcours est le même).
  const small = await phone(browser, 360, 640);
  await small.page.goto(BASE);
  await home(small.page, '360 × 640');
  await small.ctx.close();

  const { ctx, page } = await phone(browser, 412, 915);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const t0 = Date.now();
  await page.goto(BASE);
  await home(page, '412 × 915');
  await shot(page, '30_grille_accueil');

  // Un toucher, et la première bille attend sur le lanceur.
  let taps = 0;
  await tap(page, 'play');
  taps++;
  await waitScreen(page, 'game');
  // Mise sous tension : la table s'allume du bas vers le haut, la main attend la fin (2 s).
  const allumage = await page.evaluate(() => window.__kevflip.state());
  check(allumage.allumage < 2.1 && allumage.guide === null, `la table s'allume d'abord (${allumage.allumage.toFixed(2)} s), main fantôme pas encore là`);
  await page.waitForFunction(() => window.__kevflip?.state().guide === 'lancer', null, { timeout: 5000 });
  check((await state(page)).allumage >= 2.1, 'la main fantôme arrive une fois la table allumée');
  check(taps <= 2, `${taps} toucher entre l'accueil et la table (2 au plus)`);

  // Main fantôme sur le lanceur : visible, entière à l'écran, et elle ne prend aucun toucher.
  const hand = page.locator('[data-testid=guide-hand]');
  check(await hand.isVisible(), 'main fantôme visible sur le lanceur dès la première bille');
  check((await page.locator('[data-testid=guide]').evaluate((e) => getComputedStyle(e).pointerEvents)) === 'none', 'le calque du guide ne prend aucun toucher');
  check(await page.locator('.guide-veil').isVisible(), 'le reste de la table est assombri autour du lanceur');
  const hb = await hand.boundingBox();
  check(hb.x >= 0 && hb.y >= 0 && hb.x + hb.width <= 412 && hb.y + hb.height <= 915, 'la main est entière à l’écran');
  await legible(page, 'première bille guidée');
  await shot(page, '31_grille_guide_lanceur');

  // Premier geste : le doigt se pose « à travers » la main, maintient, relâche.
  const finger = { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2, id: 1 };
  await touch('touchStart', [finger]);
  await page.waitForFunction(() => window.__kevflip.state().guide === 'relacher', null, { timeout: 3000 }).catch(() => {});
  const held = await state(page);
  const firstGesture = Date.now() - t0;
  check(held.controls.plunger && held.guide === 'relacher', 'toucher à travers la main : le lanceur se tend, la consigne passe à « relâche »');
  check(firstGesture < 10000, `premier geste ${(firstGesture / 1000).toFixed(1)} s après l'ouverture du jeu (moins de 10 s)`);
  await page.waitForTimeout(500);
  await touch('touchEnd', []);
  await page.waitForFunction(() => window.__kevflip.state().phase === 'play', null, { timeout: 5000 });

  // Deuxième et dernière consigne : les batteurs. La table n'est plus assombrie, la bille roule.
  await page.waitForFunction(() => window.__kevflip.state().guide === 'battre', null, { timeout: 3000 });
  check((await hand.isVisible()) && !(await page.locator('.guide-veil').isVisible()), 'bille lancée : la main montre les batteurs, sans voile sur la table');
  await shot(page, '32_grille_guide_batteurs');
  const zone = await page.locator('[data-testid=touch-zone]').boundingBox();
  await touch('touchStart', [{ x: zone.x + zone.width * 0.2, y: zone.y + zone.height * 0.7, id: 2 }]);
  await page.waitForFunction(() => window.__kevflip.state().guide === null, null, { timeout: 3000 }).catch(() => {});
  check((await state(page)).controls.left, 'toucher à gauche : le batteur gauche se lève');
  await touch('touchEnd', []);
  check(await hand.isHidden(), 'premier coup de batteur : la main disparaît');
  check(await page.evaluate(() => window.__kevflipApp.profile.guide === true), 'premier geste retenu dans la sauvegarde');

  // Aucun toucher sans effet : le bouton pause posé sur la table met en pause, sans actionner un batteur.
  await page.locator('[data-testid=pause]').tap();
  await page.waitForSelector('[data-testid=resume-play]');
  const paused = await state(page);
  check(paused.paused && !paused.controls.left && !paused.controls.right, 'toucher le bouton pause : pause, et aucun batteur ne part');
  await legible(page, 'pause');
  await tap(page, 'pause-settings');
  await legible(page, 'réglages');
  await tap(page, 'settings-back');
  await tap(page, 'quit');

  // Au retour : « Reprendre » est le seul bouton d'action, et la main ne revient pas.
  await home(page, 'retour à l’accueil');
  await page.reload();
  await waitScreen(page, 'title');
  await tap(page, 'resume');
  await waitScreen(page, 'game');
  await page.waitForFunction(() => window.__kevflip?.state().phase === 'plunge');
  await page.waitForTimeout(400);
  check((await state(page)).guide === null && (await hand.isHidden()), 'partie suivante : plus de main fantôme');
  await legible(page, 'table');

  // L'afficheur à rouleaux suit le score : mêmes chiffres sur les tambours que dans la partie.
  await page.evaluate(() => window.__kevflip.setAuto(true, 4));
  await page.waitForFunction(() => window.__kevflip.state().score > 5000, null, { timeout: 60000 });
  await page.evaluate(() => window.__kevflip.setAuto(false));
  await page.locator('[data-testid=pause]').tap();
  await page.waitForSelector('[data-testid=resume-play]');
  const reels = await reelReading(page);
  const scoreNow = (await state(page)).score;
  check(reels.score === scoreNow && reels.read === scoreNow, `afficheur à rouleaux : ${reels.read} sur les tambours pour ${scoreNow} points`);
  const lamps = await page.evaluate(() => [...document.querySelectorAll('[data-testid=billes] .voyant')].map((v) => v.classList.contains('allume')));
  const ballNow = (await state(page)).ball;
  check(lamps.filter(Boolean).length === 1 && lamps[ballNow - 1], `voyants de bille : le ${ballNow} est le seul allumé sur ${lamps.length}`);
  const fit = await page.evaluate(() => {
    const f = document.querySelector('.fronton').getBoundingClientRect();
    return f.left >= 0 && f.right <= innerWidth && document.querySelector('.fronton').scrollWidth <= Math.ceil(f.width);
  });
  check(fit, 'le fronton tient dans la largeur du téléphone');
  await tap(page, 'resume-play');

  // Belle partie (le score entre au tableau) : titre de victoire, performance nommée, file de 300 ms.
  await page.evaluate(() => {
    window.__kevflipApp.profile.records.lagon = [5, 4, 3, 2, 1].map((score) => ({ initials: 'E2E', score, date: 1 }));
  });
  await playToEnd(page);
  const win = await page.evaluate(() => {
    const stag = [...document.querySelectorAll('[data-testid=verdict] .stag')];
    return {
      kind: document.querySelector('[data-testid=verdict]').dataset.verdict,
      title: document.querySelector('[data-testid=verdict-title]').textContent,
      line: document.querySelector('[data-testid=verdict-line]').textContent,
      next: document.querySelector('[data-testid=verdict-next]').textContent,
      delays: stag.map((e) => parseFloat(getComputedStyle(e).animationDelay)),
      lastIsNext: stag[stag.length - 1]?.dataset.testid === 'verdict-next',
      primaries: document.querySelectorAll('[data-testid=overlay] .btn.primary').length,
    };
  });
  check(win.kind === 'victoire' && win.title.length > 3 && win.title !== 'Bille perdue', `victoire : titre « ${win.title} »`);
  check(/\d|mode final|jackpot|mission|combo|rampe|multibille|skill|extra/i.test(win.line), `victoire : la phrase nomme la performance (« ${win.line} »)`);
  check(win.delays.length >= 4 && win.delays.every((d, i) => Math.abs(d - i * 0.3) < 0.001), `les éléments arrivent en file, un toutes les 300 ms (${win.delays.map((d) => `${d} s`).join(', ')})`);
  check(win.lastIsNext && win.next.length > 10, `la prochaine récompense arrive en dernier (« ${win.next.trim()} »)`);
  check(win.primaries === 1, 'fin de partie : un seul bouton d’action');
  await legible(page, 'fin de partie (victoire)');
  await shot(page, '33_grille_victoire');
  await tap(page, 'ini-ok');
  await page.waitForSelector('[data-testid=record-saved]');
  await legible(page, 'fin de partie (record inscrit)');

  // Partie sans record, en mouvement réduit : échec court, qui dit pourquoi, sans délai, relance en un toucher.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await tap(page, 'replay');
  await waitScreen(page, 'game');
  await page.evaluate(() => {
    window.__kevflipApp.profile.records.lagon = [5, 4, 3, 2, 1].map((k) => ({ initials: 'E2E', score: k * 1e9, date: 1 }));
  });
  await playToEnd(page);
  const lose = await page.evaluate(() => ({
    kind: document.querySelector('[data-testid=verdict]').dataset.verdict,
    title: document.querySelector('[data-testid=verdict-title]').textContent,
    line: document.querySelector('[data-testid=verdict-line]').textContent,
    next: document.querySelector('[data-testid=verdict-next]').textContent,
    words: document.querySelector('[data-testid=verdict]').textContent.split(/\s+/).length,
    still: [...document.querySelectorAll('[data-testid=verdict] .stag')].every((e) => getComputedStyle(e).animationName === 'none'),
  }));
  check(lose.kind === 'defaite' && lose.title === 'Bille perdue', `échec : titre « ${lose.title} »`);
  check(lose.line.length > 15 && /entrer au tableau/.test(lose.next), `échec : il dit pourquoi (« ${lose.line} ») et ce qui manque (« ${lose.next.trim()} »)`);
  check(lose.words <= 45, `échec court : ${lose.words} mots à l'écran (45 au plus)`);
  check(lose.still, 'mouvement réduit : la file arrive d’un coup, sans délai');
  await legible(page, 'fin de partie (échec)');
  await shot(page, '34_grille_echec');
  await tap(page, 'replay');
  await waitScreen(page, 'game');
  check((await state(page)).phase === 'plunge', 'échec : une nouvelle bille en un toucher');
  await ctx.close();
}

let ok = false;
try {
  await startServer();
  const exe = existsSync('/opt/pw-browsers/chromium') && !process.env.CI ? '/opt/pw-browsers/chromium' : undefined;
  const browser = await chromium.launch(exe ? { executablePath: exe } : {});
  await grille(browser);
  await browser.close();
  const real = errors.filter((e) => !/favicon|AudioContext/i.test(e));
  check(real.length === 0, `aucune erreur dans la page${real.length ? ` (${real.join(' | ')})` : ''}`);
  ok = failures.length === 0;
  if (ok) log('GRILLE OK');
  else console.error(`[grille] ÉCHEC : ${failures.length} point(s) sous la barre\n - ${failures.join('\n - ')}`);
} catch (e) {
  console.error('[grille] ÉCHEC :', e.message);
} finally {
  server?.kill();
  process.exit(ok ? 0 : 1);
}
