/**
 * Parcours complet dans un vrai navigateur : menus, réglages persistants, partie au clavier,
 * pause, reprise de partie, partie complète jouée par le pilote automatique jusqu'aux initiales,
 * déblocage des tables, les quatre tables à l'écran, puis tactile sur téléphone et mesure des images/s.
 * Usage : npm run build && npm run e2e   (BASE_URL pour viser un autre serveur)
 */
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';

const OUT = 'e2e/out';
mkdirSync(OUT, { recursive: true });
// E2E_PORT : autre port quand celui par défaut est pris (machine partagée avec d'autres jeux).
const PORT = Number(process.env.E2E_PORT) || 4181;
const BASE = process.env.BASE_URL ?? `http://localhost:${PORT}/`;
let server = null;
const log = (...a) => console.log('[e2e]', ...a);
const fail = (msg) => {
  throw new Error(msg);
};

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
      if (!html.includes('<title>KEVFLIP</title>')) fail(`le port ${PORT} sert un autre jeu : relancer avec E2E_PORT=<port libre>`);
      return;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  fail('serveur de prévisualisation injoignable');
}

const errors = [];
function watch(page) {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
}
const waitScreen = (page, name, timeout = 30000) => page.waitForFunction((n) => document.body.dataset.screen === n, name, { timeout });
const click = (page, id) => page.locator(`[data-testid="${id}"]`).first().click();
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const state = (page) => page.evaluate(() => window.__kevflip.state());
/**
 * Au-dessus de la table, l'habillage reste un décor fixe : aucune animation sans fin (hors main du
 * premier geste guidé) et aucun calque forcé par `will-change`. L'émulateur Android de la CI, sans
 * carte graphique, ne tient pas une pile de calques animés au-dessus du canvas de jeu.
 */
async function decorsFixes(page, quand) {
  const r = await page.evaluate(() => {
    const ecran = document.querySelector('.game-screen');
    const sansFin = document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().iterations === Infinity && a.playState === 'running')
      .map((a) => a.effect.target)
      .filter((t) => t && ecran.contains(t) && !t.closest('.guide'))
      .map((t) => t.className || t.tagName);
    const forces = [...ecran.querySelectorAll('*')].filter((e) => getComputedStyle(e).willChange !== 'auto').map((e) => e.className || e.tagName);
    return { sansFin, forces };
  });
  if (r.sansFin.length || r.forces.length) fail(`${quand} : décors animés au-dessus de la table (sans fin : ${r.sansFin.join(', ') || 'aucun'} ; will-change : ${r.forces.join(', ') || 'aucun'})`);
}

/**
 * Titre et menus : aucune animation sans fin. Le chenillard fait quelques tours au titre puis
 * s'arrête ; dans les menus, une animation sans fin ferait passer toute la liste défilante dans
 * un calque géant, recomposé sans cesse (l'émulateur Android de la CI n'y survit pas).
 */
async function menusFixes(page, quand) {
  const sansFin = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().iterations === Infinity && a.playState === 'running')
      .map((a) => a.effect.target?.className || a.effect.target?.tagName || '?'),
  );
  if (sansFin.length) fail(`${quand} : animation sans fin (${sansFin.join(', ')})`);
}

/** Le canvas de la table est-il vraiment dessiné (assez de couleurs différentes) ? */
async function canvasAlive(page) {
  return page.evaluate(() => {
    const c = document.querySelector('[data-testid=table-canvas]');
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 4 * 97) seen.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
    return seen.size;
  });
}

async function unlockAll(page) {
  await page.evaluate(() => {
    const app = window.__kevflipApp;
    for (const [t, s] of [['lagon', 450000], ['forge', 650000], ['jardin', 850000]]) {
      app.profile.records[t] = [{ initials: 'E2E', score: s, date: Date.now() }];
    }
    app.save();
  });
}

async function desktop(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(BASE);
  await waitScreen(page, 'title');
  await page.waitForSelector('[data-testid=logo]');
  await shot(page, '01_titre');
  log('titre OK');

  for (const [btn, name] of [['howto', 'howto'], ['records', 'records'], ['achievements', 'achievements']]) {
    await click(page, btn);
    await waitScreen(page, name);
    await shot(page, `02_${name}`);
    await click(page, 'back');
    await waitScreen(page, 'title');
  }
  // Réglages persistants après rechargement.
  await click(page, 'settings');
  await waitScreen(page, 'settings');
  await page.locator('[data-testid=vol-music]').fill('20');
  await page.selectOption('[data-testid=balls]', '3');
  await page.reload();
  await waitScreen(page, 'title');
  const music = await page.evaluate(() => window.__kevflipApp.settings.music);
  if (Math.abs(music - 0.2) > 0.01) fail(`réglage musique non conservé (${music})`);
  log('menus et réglages OK');

  // Choix de table : seule la première est ouverte.
  await menusFixes(page, 'écran titre');
  await click(page, 'tables');
  await waitScreen(page, 'tables');
  await menusFixes(page, 'choix des tables');
  if (!(await page.locator('[data-testid=table-forge]').evaluate((e) => e.classList.contains('locked')))) fail('la Forge devrait être verrouillée');
  if ((await page.locator('[data-testid=table-forge] [data-testid=unlock-progress]').count()) !== 1) fail('jauge d’ouverture absente sur la Forge');
  if ((await page.locator('[data-testid=table-lagon] [data-testid=unlock-progress]').count()) !== 0) fail('jauge d’ouverture sur une table déjà ouverte');
  await shot(page, '03_tables');
  await click(page, 'table-lagon');
  await waitScreen(page, 'game');
  await page.waitForTimeout(500);
  if ((await canvasAlive(page)) < 20) fail('table non dessinée');

  // Lancer au clavier.
  await page.keyboard.down('Space');
  await page.waitForTimeout(700);
  const charging = await state(page);
  if (charging.pull <= 0.3) fail(`le lanceur ne se charge pas (${charging.pull})`);
  await page.keyboard.up('Space');
  await page.waitForFunction(() => window.__kevflip.state().phase === 'play', null, { timeout: 5000 });
  await page.keyboard.down('ShiftLeft');
  await page.waitForTimeout(120);
  const fl = await state(page);
  if (fl.flippers[0] > 0) fail('le batteur gauche ne monte pas');
  await page.keyboard.up('ShiftLeft');
  await page.waitForTimeout(800);
  await shot(page, '04_partie_lagon');
  await decorsFixes(page, 'en partie');
  log('lanceur et batteurs OK');

  // Pause, reprise, quitter puis reprendre la partie.
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-testid=resume-play]');
  if (!(await state(page)).paused) fail('pause inactive');
  await shot(page, '05_pause');
  await decorsFixes(page, 'en pause');
  await click(page, 'resume-play');
  if ((await state(page)).paused) fail('reprise inactive');
  await page.keyboard.press('Escape');
  await click(page, 'quit');
  await waitScreen(page, 'title');
  await page.waitForSelector('[data-testid=resume]');
  await click(page, 'resume');
  await waitScreen(page, 'game');
  log('pause et reprise de partie OK');

  // Partie complète au pilote automatique.
  await page.evaluate(() => window.__kevflip.setAuto(true, 10));
  await page.waitForTimeout(2500);
  await shot(page, '06_partie_auto');
  await waitScreen(page, 'gameover', 240000);
  const final = await page.locator('[data-testid=final-score]').textContent();
  log('fin de partie, score', final);
  await shot(page, '07_fin');
  if (await page.locator('[data-testid=initials]').count()) {
    await page.locator('.ini-btn').first().click();
    await click(page, 'ini-ok');
    await page.waitForSelector('[data-testid=record-saved]');
    log('record enregistré');
  }
  await click(page, 'to-title');
  await waitScreen(page, 'title');
  await page.reload();
  const games = await page.evaluate(() => window.__kevflipApp.profile.stats.games);
  if (games !== 1) fail(`statistiques non sauvegardées (${games})`);
  const resume = await page.evaluate(() => window.__kevflipApp.profile.resume);
  if (resume) fail('la reprise aurait dû être effacée en fin de partie');

  // Toutes les tables, dessinées et jouables.
  await unlockAll(page);
  await page.reload();
  await click(page, 'tables');
  await waitScreen(page, 'tables');
  await shot(page, '08_tables_ouvertes');
  for (const id of ['lagon', 'forge', 'jardin', 'neon']) {
    await click(page, `table-${id}`);
    await waitScreen(page, 'game');
    await page.evaluate(() => window.__kevflip.setAuto(true, 1));
    await page.waitForTimeout(4500);
    const st = await state(page);
    if (st.table !== id) fail(`mauvaise table ${st.table}`);
    if ((await canvasAlive(page)) < 30) fail(`${id} : table non dessinée`);
    await shot(page, `10_table_${id}`);
    await page.keyboard.press('Escape');
    await click(page, 'quit');
    await waitScreen(page, 'title');
    await click(page, 'tables');
    await waitScreen(page, 'tables');
    log(`table ${id} OK`);
  }
  await ctx.close();
}

async function mobile(browser) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(BASE);
  await waitScreen(page, 'title');
  await shot(page, '20_mobile_titre');
  // « Lancer » mène droit à la table (un seul toucher avant la première bille).
  await click(page, 'play');
  await waitScreen(page, 'game');
  await page.waitForTimeout(400);
  const box = await page.locator('[data-testid=touch-zone]').boundingBox();
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  // Doigt à droite : charge le lanceur, relâcher lance la bille.
  const right = { x: box.x + box.width * 0.8, y: box.y + box.height * 0.7, id: 1 };
  await touch('touchStart', [right]);
  await page.waitForTimeout(600);
  const st = await state(page);
  if (!st.controls.plunger) fail('le tactile droit ne tient pas le lanceur');
  await touch('touchEnd', []);
  await page.waitForFunction(() => window.__kevflip.state().phase === 'play', null, { timeout: 5000 });
  // Deux doigts : les deux batteurs en même temps.
  const left = { x: box.x + box.width * 0.2, y: box.y + box.height * 0.7, id: 2 };
  await touch('touchStart', [left, { ...right, id: 3 }]);
  await page.waitForTimeout(100);
  const both = await state(page);
  if (!both.controls.left || !both.controls.right) fail('multi-touch des batteurs inactif');
  await shot(page, '21_mobile_batteurs');
  await touch('touchEnd', []);
  log('tactile OK');
  // Images/s sur 3 secondes avec le pilote automatique.
  await page.evaluate(() => window.__kevflip.setAuto(true, 1));
  const fps = await page.evaluate(
    () =>
      new Promise((res) => {
        let n = 0;
        const t0 = performance.now();
        const f = () => {
          n++;
          if (performance.now() - t0 < 3000) requestAnimationFrame(f);
          else res(n / 3);
        };
        requestAnimationFrame(f);
      }),
  );
  log(`mobile : ${Math.round(fps)} images/s, qualité ${(await state(page)).quality}`);
  // Les batteurs qui claquent : en jeu réel, les frappes font un éclat et le balayage un éventail.
  await page.waitForFunction(() => window.__kevflip.state().batteurs.frappes > 0, null, { timeout: 20000 }).catch(() => null);
  const bat = (await state(page)).batteurs;
  if (!(bat.frappes > 0)) fail('aucune frappe de batteur vue en jeu');
  if (!(bat.balayages > 0)) fail('aucun éventail de balayage dessiné');
  log(`batteurs : ${bat.frappes} frappes (${bat.canons} tirs canon), ${bat.balayages} images d'éventail`);
  await shot(page, '22_mobile_partie');
  // Paysage.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(500);
  await shot(page, '23_mobile_paysage');
  // À l'horizontale, l'afficheur passe sur le côté : la table doit occuper presque toute la hauteur.
  const land = await page.evaluate(() => {
    const c = document.querySelector('[data-testid=table-canvas]').getBoundingClientRect();
    const d = document.querySelector('.dmd-wrap').getBoundingClientRect();
    return { h: c.height, left: c.left, dmdRight: d.right, vh: window.innerHeight };
  });
  if (land.h < land.vh * 0.9) fail(`table trop petite à l'horizontale (${Math.round(land.h)} px sur ${land.vh})`);
  if (land.left < land.dmdRight) fail('la table chevauche l’afficheur à l’horizontale');
  // Les côtés servent : missions à gauche sous l'afficheur, records à droite, sans liste de touches au doigt.
  const sides = await page.evaluate(() => {
    const r = (sel) => document.querySelector(sel).getBoundingClientRect();
    const c = r('[data-testid=table-canvas]'), m = r('.mission-list'), rec = r('.mini-rec'), keys = r('.keys');
    return { missions: m.height > 40 && m.right <= c.left, records: rec.height > 20 && rec.left >= c.right, keys: keys.height };
  });
  if (!sides.missions) fail('missions absentes à gauche de la table à l’horizontale');
  if (!sides.records) fail('records absents à droite de la table à l’horizontale');
  if (sides.keys > 0) fail('liste des touches du clavier affichée sur écran tactile');
  // Grand téléphone à l'horizontale (932×430) : pas de colonnes latérales qui écrasent la table.
  await page.setViewportSize({ width: 932, height: 430 });
  await page.waitForTimeout(400);
  const big = await page.evaluate(() => document.querySelector('[data-testid=table-canvas]').getBoundingClientRect().height);
  if (big < 430 * 0.9) fail(`table trop petite en 932×430 (${Math.round(big)} px)`);
  log('mobile paysage OK');
  await ctx.close();
}

/**
 * Choix d'une table sur téléphone (taille du Pixel 7 de la CI Android) : un vrai toucher au centre
 * de la carte, donc sur l'illustration, ouvre la table ; Entrée et Espace aussi ; une table
 * verrouillée ne s'ouvre pas.
 */
async function cartes(browser) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(BASE);
  const toTables = async () => {
    if ((await page.evaluate(() => document.body.dataset.screen)) === 'game') {
      await page.locator('[data-testid=pause]').tap();
      await page.locator('[data-testid=quit]').tap();
    }
    await waitScreen(page, 'title');
    await page.locator('[data-testid=tables]').tap();
    await waitScreen(page, 'tables');
  };
  /** Centre de la carte amenée à l'écran, et ce qui se trouve sous le doigt à cet endroit. */
  const centre = (id) =>
    page.evaluate((id) => {
      const el = document.querySelector(`[data-testid=table-${id}]`);
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const b = el.getBoundingClientRect();
      const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
      const hit = document.elementFromPoint(x, y);
      return { x, y, inside: !!hit && el.contains(hit), hit: hit ? `${hit.tagName}.${hit.className}` : 'rien' };
    }, id);
  const opened = (id) => page.waitForFunction((id) => document.body.dataset.screen === 'game' && window.__kevflip?.state().table === id, id, { timeout: 5000 }).then(() => true, () => false);

  await toTables();
  const locked = await centre('forge');
  await page.touchscreen.tap(locked.x, locked.y);
  await page.waitForTimeout(400);
  if ((await page.evaluate(() => document.body.dataset.screen)) !== 'tables') fail('une table verrouillée s’ouvre au toucher');
  const c = await centre('lagon');
  if (!c.inside || !/card-art/.test(c.hit)) fail(`le centre de la carte du Lagon n'est pas son illustration (sous le doigt : ${c.hit})`);
  await page.touchscreen.tap(c.x, c.y);
  if (!(await opened('lagon'))) fail(`toucher l'illustration de la carte (${c.hit}) n'ouvre pas la table`);
  for (const key of ['Enter', 'Space']) {
    await toTables();
    await page.locator('[data-testid=table-lagon]').focus();
    await page.keyboard.press(key);
    if (!(await opened('lagon'))) fail(`la carte de table ne s'ouvre pas au clavier (${key})`);
  }
  log('cartes de table : toucher sur l’illustration, Entrée et Espace OK');
  await ctx.close();
}

let ok = false;
try {
  await startServer();
  const exe = existsSync('/opt/pw-browsers/chromium') && !process.env.CI ? '/opt/pw-browsers/chromium' : undefined;
  const browser = await chromium.launch(exe ? { executablePath: exe } : {});
  await desktop(browser);
  await mobile(browser);
  await cartes(browser);
  await browser.close();
  const real = errors.filter((e) => !/favicon|AudioContext/i.test(e));
  if (real.length) fail(`erreurs console : ${real.join(' | ')}`);
  ok = true;
  log('PARCOURS COMPLET OK');
} catch (e) {
  console.error('[e2e] ÉCHEC :', e.message);
} finally {
  server?.kill();
  process.exit(ok ? 0 : 1);
}
