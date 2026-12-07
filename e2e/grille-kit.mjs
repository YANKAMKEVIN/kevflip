/**
 * Mesures de la « grille » (qualité mobile) faites dans la page : taille des cibles tactiles et
 * contraste réel des textes. Le contraste est mesuré sur les pixels : le texte est rendu
 * transparent, la page est capturée, puis la couleur du texte (alpha et opacité composés) est
 * comparée au fond réellement peint derrière lui (voiles, dégradés, illustrations compris).
 */
import sharp from 'sharp';

export const MIN_TARGET = 48;
export const MIN_CONTRAST = 4.5;

const lin = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
export const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Cibles tactiles visibles plus petites que 48 × 48 px. Une case ou un curseur placé dans une
 * étiquette compte pour la ligne entière (c'est elle que le doigt touche).
 */
export function smallTargets(page, min = MIN_TARGET) {
  return page.evaluate((min) => {
    const out = [];
    for (const el of document.querySelectorAll('button, a[href], select, input, [role=button], [tabindex="0"]')) {
      const box = (el.matches('input, select') && el.closest('label')) || el;
      const r = box.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || st.visibility === 'hidden' || st.pointerEvents === 'none') continue;
      // Cible recouverte par une fenêtre (pause, fin de partie) : le doigt ne peut pas l'atteindre.
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (hit && hit !== box && !box.contains(hit) && !hit.contains(box)) continue;
      if (r.width < min - 0.5 || r.height < min - 0.5) out.push(`${el.dataset.testid ?? el.className ?? el.tagName} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return out;
  }, min);
}

/**
 * Contraste de chaque texte visible. Renvoie, par texte, le contraste « presque pire »
 * (5e centile des pixels de fond) : un texte passe si ≥ 4,5:1.
 * Les textes peints en dégradé (logo, grand score) sont listés à part dans `skipped`.
 */
export async function textContrasts(page) {
  const items = await page.evaluate(() => {
    const out = [];
    const walker = document.createTreeWalker(document.body, 4 /* nœuds de texte */);
    const range = document.createRange();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent.trim();
      const el = n.parentElement;
      if (!text || !el || el.closest('option, script, style, [aria-hidden=true]')) continue;
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden') continue;
      let opacity = 1;
      for (let e = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
      if (opacity < 0.05) continue;
      // Texte recouvert par une fenêtre posée par-dessus : il n'est pas lu, on ne le mesure pas.
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (st.pointerEvents !== 'none' && hit && hit !== el && !el.contains(hit) && !hit.contains(el)) continue;
      const m = st.color.match(/[\d.]+/g).map(Number);
      const clip = (st.webkitBackgroundClip || st.backgroundClip || '').includes('text');
      out.push({ text: text.slice(0, 40), where: el.dataset.testid || el.className || el.tagName.toLowerCase(), x: r.left, y: r.top, w: r.width, h: r.height, rgb: m.slice(0, 3), alpha: (m[3] ?? 1) * opacity, clip, size: parseFloat(st.fontSize) });
    }
    return out;
  });
  const hide = await page.addStyleTag({ content: '*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;transition:none!important;animation-play-state:paused!important}' });
  const png = await page.screenshot({ scale: 'css' });
  await hide.evaluate((e) => e.remove());
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const results = [];
  const skipped = [];
  for (const it of items) {
    if (it.clip) {
      skipped.push(it);
      continue;
    }
    const x0 = Math.max(0, Math.floor(it.x));
    const y0 = Math.max(0, Math.floor(it.y));
    const x1 = Math.min(info.width, Math.ceil(it.x + it.w));
    const y1 = Math.min(info.height, Math.ceil(it.y + it.h));
    const ratios = [];
    const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 600)));
    for (let y = y0; y < y1; y += step) {
      for (let x = x0; x < x1; x += step) {
        const i = (y * info.width + x) * 3;
        const bg = [data[i], data[i + 1], data[i + 2]];
        const fg = it.rgb.map((c, k) => c * it.alpha + bg[k] * (1 - it.alpha));
        ratios.push(contrast(fg, bg));
      }
    }
    if (!ratios.length) continue;
    ratios.sort((a, b) => a - b);
    results.push({ ...it, ratio: ratios[Math.floor(ratios.length * 0.05)], median: ratios[ratios.length >> 1] });
  }
  return { results, skipped };
}

/** Les textes sous la barre de 4,5:1, du pire au moins mauvais. */
export const lowContrast = (results, min = MIN_CONTRAST) => results.filter((r) => r.ratio < min).sort((a, b) => a.ratio - b.ratio);

/** Géométrie d'un élément : taille et position du centre en fraction de la hauteur d'écran. */
export function geometry(page, sel) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { w: r.width, h: r.height, cx: (r.left + r.width / 2) / innerWidth, cy: (r.top + r.height / 2) / innerHeight };
  }, sel);
}

/**
 * L'afficheur à rouleaux : le score qu'il porte, et celui qu'on lit vraiment sur les tambours
 * (le chiffre de chaque bande qui se trouve dans la fenêtre, d'après sa `transform` ; en partie,
 * le texte des tambours arrêtés).
 */
export function reelReading(page, sel = '.fronton [data-testid=rouleaux]') {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    // En partie, des tambours arrêtés : on lit le chiffre écrit sur chacun ; le compteur est une
    // image pour les lecteurs d'écran (role=img, nom = le score), ses tambours ne sont pas lus un à un.
    if (el.classList.contains('tambours')) {
      const digits = [...el.querySelectorAll('.tambour')].map((t) => t.textContent);
      return { score: Number(el.dataset.score), read: Number(digits.join('')), reels: digits.length, hidden: el.getAttribute('role') === 'img' && el.getAttribute('aria-label') === `${el.dataset.score} point${Number(el.dataset.score) > 1 ? 's' : ''}` };
    }
    const digits = [...el.querySelectorAll('.rouleau')].map((r) => {
      const band = r.querySelector('.rouleau-bande');
      // La transform est écrite en em, un pas de bande par chiffre : le rapport donne le chiffre visible.
      const em = parseFloat(getComputedStyle(band).fontSize);
      const step = band.firstElementChild.getBoundingClientRect().height / em;
      const off = /translateY\((-?[\d.]+)em\)/.exec(band.style.transform);
      return off ? Math.round(-parseFloat(off[1]) / step) : 0;
    });
    return { score: Number(el.dataset.score), read: Number(digits.join('')), reels: digits.length, hidden: el.querySelector('.rouleaux-bandes').getAttribute('aria-hidden') === 'true' };
  }, sel);
}
