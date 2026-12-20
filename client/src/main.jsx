import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { initPrefs } from './lib/prefs.js';
import { initTheme } from './lib/theme.js';
import ThemeSync from './components/ThemeSync.jsx';
import PwaManager from './components/PwaManager.jsx';
import ThemedToaster from './components/ThemedToaster.jsx';
import './index.css';

initPrefs();
initTheme();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ThemeSync />
        <PwaManager />
        <App />
        <ThemedToaster />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
