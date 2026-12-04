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
