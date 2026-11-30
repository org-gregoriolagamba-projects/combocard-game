import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { avviaAscoltoInstallazione } from './services/installaApp';

// The browser says that the app can be installed once, early: the dialog that offers it opens much later
avviaAscoltoInstallazione();

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root container missing in index.html');
}

const root = createRoot(container);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
