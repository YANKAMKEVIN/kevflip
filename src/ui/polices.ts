/** Ce dont `prechargerPolices` a besoin du document (un faux suffit dans les tests). */
export interface DocPolices {
  readonly readyState: DocumentReadyState;
  readonly fonts?: { load(font: string, text?: string): Promise<unknown> };
  addEventListener(type: 'readystatechange', fn: () => void): void;
  removeEventListener(type: 'readystatechange', fn: () => void): void;
}

/** Polices que la page ne demande jamais d'elle-même mais dont le jeu a besoin sans délai. */
export const POLICES_CANVAS = ['400 20px Bungee'] as const;
/** Charge le sous-ensemble réellement utilisé par les compteurs, plutôt que l'espace par défaut. */
export const GLYPHES_CANVAS = '0123456789';

/**
 * Bungee ne sert qu'aux chiffres dessinés sur la table (canvas) : aucun texte de la page ne le
 * demande, donc le navigateur ne le chargerait qu'au premier chiffre, dessiné alors dans une autre
 * police. On le charge dès l'ouverture, depuis les fichiers embarqués.
 *
 * Le module du jeu peut s'exécuter avant que la feuille de style (et ses `@font-face`) soit lue :
 * `document.fonts.load()` ne trouverait alors aucune police de ce nom et ne chargerait rien. On
 * attend donc que le document ait fini de charger ses feuilles (`readyState` « complete »).
 */
export function prechargerPolices(doc: DocPolices): void {
  const charger = (): void => {
    for (const f of POLICES_CANVAS) void doc.fonts?.load(f, GLYPHES_CANVAS).catch(() => {});
  };
  if (doc.readyState === 'complete') return charger();
  const suivre = (): void => {
    if (doc.readyState !== 'complete') return;
    doc.removeEventListener('readystatechange', suivre);
    charger();
  };
  doc.addEventListener('readystatechange', suivre);
}
