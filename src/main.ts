import '@fontsource/bungee/400.css';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/600.css';
import '@fontsource/outfit/800.css';
import './ui/styles.css';
import { App } from './app/app';
import { browserStorage, SaveStore } from './save/save';
import { initNatif } from './native/natif';

// Bungee ne sert plus qu'aux chiffres dessinés sur la table (canvas) : aucun texte de la page ne le
// demande, donc le navigateur ne le chargerait qu'au premier chiffre, dessiné alors dans une autre
// police. On le charge dès l'ouverture, depuis les fichiers embarqués.
void document.fonts?.load('400 20px Bungee');

const root = document.getElementById('app')!;
const app = new App(root, new SaveStore(browserStorage()));
app.go('title');
initNatif(app);
(window as unknown as { __kevflipApp: App }).__kevflipApp = app;
