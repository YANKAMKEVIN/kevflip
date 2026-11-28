/** Illustrations peintes (WebP générés hors ligne). Absentes : dégradés de repli. */
const files = import.meta.glob('../assets/art/*.{webp,jpg,png}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const byId: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const id = path.split('/').pop()!.replace(/\.(webp|jpg|png)$/, '');
  byId[id] = url;
}

export const ART_IDS = Object.keys(byId);

export function artUrl(id: string): string | null {
  return byId[id] ?? null;
}

const cache = new Map<string, Promise<HTMLImageElement | null>>();

/** Charge une illustration une seule fois ; résout à null si absente ou en erreur. */
export function loadArt(id: string): Promise<HTMLImageElement | null> {
  const url = artUrl(id);
  if (!url) return Promise.resolve(null);
  let p = cache.get(id);
  if (!p) {
    p = new Promise((res) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = url;
    });
    cache.set(id, p);
  }
  return p;
}

/** Fond CSS d'une illustration avec voile pour la lisibilité. */
export function artBg(id: string, veil = 0.5): string {
  const url = artUrl(id);
  const v = `linear-gradient(180deg, rgba(6,4,14,${veil * 0.5}) 0%, rgba(6,4,14,${veil}) 60%, rgba(6,4,14,${Math.min(1, veil + 0.35)}) 100%)`;
  return url ? `background-image:${v},url('${url}')` : `background-image:${v},radial-gradient(circle at 60% 30%, #3a2a6a, #07050e 70%)`;
}
