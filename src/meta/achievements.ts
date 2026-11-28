import type { GameSummary } from '../rules/types';
import type { Profile } from '../save/save';

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  test: (p: Profile, s: GameSummary) => boolean;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'premiere', name: 'Première bille', desc: 'Termine une partie.', test: (p) => p.stats.games >= 1 },
  { id: 'cent-mille', name: 'Six chiffres', desc: 'Dépasse 100 000 points.', test: (_p, s) => s.score >= 100_000 },
  { id: 'million', name: 'Millionnaire', desc: 'Dépasse 1 000 000 de points en une partie.', test: (_p, s) => s.score >= 1_000_000 },
  { id: 'cinq-millions', name: 'Légende du flipper', desc: 'Dépasse 5 000 000 de points en une partie.', test: (_p, s) => s.score >= 5_000_000 },
  { id: 'skill', name: 'Coup d’adresse', desc: 'Réussis un skill shot.', test: (_p, s) => s.skillShots >= 1 },
  { id: 'mission', name: 'Mission accomplie', desc: 'Termine une mission.', test: (_p, s) => s.missions >= 1 },
  { id: 'trois-missions', name: 'Chasseur de quêtes', desc: 'Termine 3 missions dans une partie.', test: (_p, s) => s.missions >= 3 },
  { id: 'final', name: 'Mode final', desc: 'Lance le mode final d’une table.', test: (_p, s) => s.wizards >= 1 },
  { id: 'multibille', name: 'Pluie de billes', desc: 'Lance un multibille.', test: (_p, s) => s.multiballs >= 1 },
  { id: 'jackpot', name: 'Jackpot !', desc: 'Décroche un jackpot.', test: (_p, s) => s.jackpots >= 1 },
  { id: 'super', name: 'Super jackpot', desc: 'Décroche un super jackpot.', test: (_p, s) => s.superJackpots >= 1 },
  { id: 'combo3', name: 'Enchaînement', desc: 'Réussis un combo x3.', test: (_p, s) => s.maxCombo >= 3 },
  { id: 'combo5', name: 'Virtuose', desc: 'Réussis un combo x5.', test: (_p, s) => s.maxCombo >= 5 },
  { id: 'extra', name: 'Encore une !', desc: 'Gagne une extra ball.', test: (_p, s) => s.extraBalls >= 1 },
  { id: 'rampes', name: 'Funambule', desc: '100 rampes au total.', test: (p) => p.stats.ramps >= 100 },
  { id: 'champignons', name: 'Champignonnière', desc: '1 000 champignons au total.', test: (p) => p.stats.bumpers >= 1000 },
  { id: 'tilt', name: 'Trop secoué', desc: 'Provoque un TILT.', test: (_p, s) => s.tilts >= 1 },
  { id: 'globe-trotteur', name: 'Globe-trotteur', desc: 'Joue sur les quatre tables.', test: (p) => ['lagon', 'forge', 'jardin', 'neon'].every((t) => (p.stats.perTable[t] ?? 0) > 0) },
  { id: 'assidu', name: 'Habitué de la salle', desc: 'Joue 25 parties.', test: (p) => p.stats.games >= 25 },
  { id: 'quatre-finals', name: 'Grand maître', desc: 'Lance le mode final sur 4 parties.', test: (p) => p.stats.wizards >= 4 },
];

/** Ajoute au profil les succès nouvellement obtenus et renvoie leurs identifiants. */
export function checkAchievements(p: Profile, s: GameSummary): string[] {
  const got: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (!p.achievements.includes(a.id) && a.test(p, s)) {
      p.achievements.push(a.id);
      got.push(a.id);
    }
  }
  return got;
}

export const achievementById = (id: string): Achievement | undefined => ACHIEVEMENTS.find((a) => a.id === id);
