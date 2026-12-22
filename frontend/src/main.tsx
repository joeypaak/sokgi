import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/app.css';
import './styles/soft.css';
import './styles/layout.css';
import './styles/motion.css';
import { App } from './App';
import { trackKeyboardNav } from './lib/keyboardNav';

trackKeyboardNav();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
