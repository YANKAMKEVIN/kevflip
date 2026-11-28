import { describe, expect, it } from 'vitest';
import { checksum, decode, defaultSettings, encode, memoryStorage, migrate, newProfile, SAVE_VERSION, SaveStore } from '../src/save/save';

describe('sauvegarde versionnée', () => {
  it('encode et relit un profil à l’identique', () => {
    const p = newProfile(1000);
    p.records.lagon = [{ initials: 'KEV', score: 123456, date: 5 }];
    p.achievements.push('premiere');
    expect(decode(encode(p))).toEqual(p);
  });
  it('rejette une enveloppe dont la somme de contrôle est fausse', () => {
    const text = encode(newProfile());
    const env = JSON.parse(text);
    env.data = env.data.replace('"playTime":0', '"playTime":99');
    expect(() => decode(JSON.stringify(env))).toThrow(/contrôle/);
  });
  it('restaure la copie de secours quand la principale est corrompue', () => {
    const kv = memoryStorage();
    const store = new SaveStore(kv);
    const p = newProfile();
    p.stats.games = 3;
    store.write(p);
    p.stats.games = 4;
    store.write(p);
    kv.setItem('kevflip.profile', '{cassé');
    const r = store.read();
    expect(r.restored).toBe(true);
    expect(r.profile.stats.games).toBe(3);
  });
  it('repart d’un profil neuf si tout est illisible', () => {
    const kv = memoryStorage();
    kv.setItem('kevflip.profile', 'n’importe quoi');
    const r = new SaveStore(kv).read();
    expect(r.error).toBeTruthy();
    expect(r.profile.stats.games).toBe(0);
  });
  it('migre une sauvegarde v1 vers la version courante', () => {
    const v1 = { version: 1, createdAt: 1, updatedAt: 1, playTime: 60, records: { lagon: [{ initials: 'AAA', score: 10, date: 1 }] }, stats: { games: 2, totalScore: 10 }, achievements: [], lastTable: 'lagon' };
    const p = migrate(v1 as unknown as Record<string, unknown>);
    expect(p.version).toBe(SAVE_VERSION);
    expect(p.resume).toBeNull();
    expect(p.lastInitials).toBe('KEV');
    expect(p.stats.games).toBe(2);
    expect(p.stats.superJackpots).toBe(0);
    const json = JSON.stringify(v1);
    const env = JSON.stringify({ v: 1, sum: checksum(json), data: json });
    expect(decode(env).version).toBe(SAVE_VERSION);
  });
  it('refuse une sauvegarde d’une version future', () => {
    expect(() => migrate({ ...newProfile(), version: 99 } as unknown as Record<string, unknown>)).toThrow(/récente/);
  });
  it('refuse un score invalide', () => {
    const p = newProfile();
    (p.records as Record<string, unknown>).lagon = [{ initials: 'X', score: 'beaucoup', date: 0 }];
    expect(() => migrate(p as unknown as Record<string, unknown>)).toThrow();
  });
  it('garde des réglages par défaut complets', () => {
    const kv = memoryStorage();
    kv.setItem('kevflip.settings', JSON.stringify({ music: 0.1 }));
    const s = new SaveStore(kv).loadSettings();
    expect(s.music).toBe(0.1);
    expect(s.balls).toBe(defaultSettings().balls);
  });
  it('survit à un stockage plein', () => {
    const store = new SaveStore({ getItem: () => null, setItem: () => { throw new Error('plein'); }, removeItem: () => undefined });
    expect(store.write(newProfile())).toBe(false);
    expect(() => store.saveSettings(defaultSettings())).not.toThrow();
  });
});
