import type { GameSnapshot } from '../rules/types';

/**
 * Sauvegarde versionnée du profil : enveloppe { v, sum, data } avec somme de contrôle,
 * copie de secours restaurée automatiquement si l'enveloppe principale est corrompue,
 * migrations successives entre versions.
 */
export const SAVE_VERSION = 3;
const KEY = 'kevflip.profile';
const BAK = 'kevflip.profile.bak';
const SETTINGS_KEY = 'kevflip.settings';

export interface RecordEntry {
  initials: string;
  score: number;
  date: number;
}

export interface Stats {
  games: number;
  totalScore: number;
  ramps: number;
  jackpots: number;
  superJackpots: number;
  multiballs: number;
  missions: number;
  wizards: number;
  skillShots: number;
  extraBalls: number;
  tilts: number;
  bumpers: number;
  bestCombo: number;
  perTable: Record<string, number>;
}

export interface Profile {
  version: number;
  createdAt: number;
  updatedAt: number;
  /** Temps de jeu cumulé (secondes). */
  playTime: number;
  records: Record<string, RecordEntry[]>;
  stats: Stats;
  achievements: string[];
  /** Partie en cours, reprise au début de la bille courante. */
  resume: GameSnapshot | null;
  lastTable: string;
  lastInitials: string;
  /** Premier geste appris (lanceur puis batteurs) : la main fantôme ne revient plus. */
  guide: boolean;
}

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  balls: 3 | 5;
  vibration: boolean;
  quality: 'auto' | 'basse' | 'haute';
  showFps: boolean;
}

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export function memoryStorage(): KV {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

export function browserStorage(): KV {
  try {
    const ls = globalThis.localStorage;
    ls.setItem('__kevflip_probe__', '1');
    ls.removeItem('__kevflip_probe__');
    return ls;
  } catch {
    return memoryStorage();
  }
}

export function defaultSettings(): Settings {
  return { master: 0.8, music: 0.45, sfx: 0.85, balls: 3, vibration: true, quality: 'auto', showFps: false };
}

export function emptyStats(): Stats {
  return { games: 0, totalScore: 0, ramps: 0, jackpots: 0, superJackpots: 0, multiballs: 0, missions: 0, wizards: 0, skillShots: 0, extraBalls: 0, tilts: 0, bumpers: 0, bestCombo: 0, perTable: {} };
}

export function newProfile(now = Date.now()): Profile {
  return { version: SAVE_VERSION, createdAt: now, updatedAt: now, playTime: 0, records: {}, stats: emptyStats(), achievements: [], resume: null, lastTable: 'lagon', lastInitials: 'KEV', guide: false };
}

/** Somme de contrôle FNV-1a. */
export function checksum(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

type Migration = (d: Record<string, unknown>) => Record<string, unknown>;

export const MIGRATIONS: Record<number, Migration> = {
  // v1 → v2 : ajout de la reprise de partie, des initiales mémorisées et des super jackpots.
  1: (d) => {
    const stats = (d.stats ?? {}) as Record<string, unknown>;
    return { ...d, version: 2, resume: null, lastInitials: 'KEV', stats: { ...emptyStats(), ...stats, superJackpots: 0 } };
  },
  // v2 → v3 : premier geste guidé. Qui a déjà terminé une partie sait jouer : pas de main fantôme.
  2: (d) => {
    const games = (d.stats as { games?: unknown } | undefined)?.games;
    return { ...d, version: 3, guide: typeof games === 'number' && games > 0 };
  },
};

export function migrate(raw: Record<string, unknown>): Profile {
  let d = raw;
  let ver = typeof d.version === 'number' ? d.version : 1;
  if (ver > SAVE_VERSION) throw new Error(`Sauvegarde d'une version plus récente (${ver})`);
  while (ver < SAVE_VERSION) {
    const m = MIGRATIONS[ver];
    if (!m) throw new Error(`Migration manquante depuis la version ${ver}`);
    d = m(d);
    ver = d.version as number;
  }
  validate(d);
  return d as unknown as Profile;
}

export function validate(d: Record<string, unknown>): void {
  if (typeof d.records !== 'object' || d.records === null) throw new Error('Records absents');
  if (typeof d.stats !== 'object' || d.stats === null) throw new Error('Statistiques absentes');
  if (!Array.isArray(d.achievements)) throw new Error('Succès corrompus');
  if (typeof d.guide !== 'boolean') throw new Error('Guide du premier geste absent');
  for (const list of Object.values(d.records as Record<string, unknown>)) {
    if (!Array.isArray(list)) throw new Error('Table de records corrompue');
    for (const r of list as RecordEntry[]) if (typeof r.score !== 'number' || !Number.isFinite(r.score)) throw new Error('Score invalide');
  }
}

export function encode(p: Profile): string {
  const json = JSON.stringify(p);
  return JSON.stringify({ v: p.version, sum: checksum(json), data: json });
}

export function decode(text: string): Profile {
  const env = JSON.parse(text) as { v: number; sum: string; data: string };
  if (typeof env.data !== 'string' || checksum(env.data) !== env.sum) throw new Error('Somme de contrôle invalide');
  return migrate(JSON.parse(env.data) as Record<string, unknown>);
}

export class SaveStore {
  constructor(private kv: KV) {}

  write(p: Profile): boolean {
    p.updatedAt = Date.now();
    try {
      const prev = this.kv.getItem(KEY);
      if (prev) this.kv.setItem(BAK, prev);
      this.kv.setItem(KEY, encode(p));
      return true;
    } catch {
      return false;
    }
  }

  /** Lit le profil ; bascule sur la copie de secours si besoin ; profil neuf sinon. */
  read(): { profile: Profile; restored: boolean; error?: string } {
    const main = this.kv.getItem(KEY);
    if (!main) return { profile: newProfile(), restored: false };
    try {
      return { profile: decode(main), restored: false };
    } catch (e) {
      const bak = this.kv.getItem(BAK);
      if (bak) {
        try {
          const profile = decode(bak);
          this.kv.setItem(KEY, bak);
          return { profile, restored: true };
        } catch {
          /* copie de secours illisible aussi */
        }
      }
      return { profile: newProfile(), restored: false, error: (e as Error).message };
    }
  }

  reset(): void {
    this.kv.removeItem(KEY);
    this.kv.removeItem(BAK);
  }

  loadSettings(): Settings {
    try {
      const raw = this.kv.getItem(SETTINGS_KEY);
      return raw ? { ...defaultSettings(), ...(JSON.parse(raw) as Partial<Settings>) } : defaultSettings();
    } catch {
      return defaultSettings();
    }
  }

  saveSettings(s: Settings): void {
    try {
      this.kv.setItem(SETTINGS_KEY, JSON.stringify(s));
    } catch {
      /* stockage plein : réglages gardés en mémoire */
    }
  }
}
