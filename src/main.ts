import '@fontsource/bungee/400.css';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/600.css';
import '@fontsource/outfit/800.css';
import './ui/styles.css';
import { App } from './app/app';
import { browserStorage, SaveStore } from './save/save';

const root = document.getElementById('app')!;
const app = new App(root, new SaveStore(browserStorage()));
app.go('title');
(window as unknown as { __kevflipApp: App }).__kevflipApp = app;
