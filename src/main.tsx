import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/m-plus-rounded-1c/latin-400.css';
import '@fontsource/m-plus-rounded-1c/latin-700.css';
import '@fontsource/m-plus-rounded-1c/latin-800.css';
import '@fontsource/m-plus-rounded-1c/japanese-400.css';
import '@fontsource/m-plus-rounded-1c/japanese-700.css';
import '@fontsource/m-plus-rounded-1c/japanese-800.css';
import { audio } from './game/audio.ts';
import { preloadTileImages } from './game/icons.tsx';
import { getLang, setLang } from './i18n.ts';
import { App } from './App.tsx';
import './styles.css';

preloadTileImages();
audio.installGlobalUnlock();
setLang(getLang());

const root = document.getElementById('root');
if (!root) throw new Error('root missing');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
