import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/app.css';
import './styles/soft.css';
import './styles/layout.css';
import './styles/motion.css';
import './styles/windows.css';
import './styles/onboarding.css';
import './styles/words.css';
import { App } from './App';
import { startContextMenus } from './lib/contextMenu';
import { trackKeyboardNav } from './lib/keyboardNav';
import { limitLookUp } from './lib/lookUp';
import { isMac, isWindows } from './platform';

if (isWindows || isMac) document.documentElement.dataset.titlebar = isWindows ? 'windows' : 'mac';
trackKeyboardNav();
limitLookUp();
startContextMenus();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
