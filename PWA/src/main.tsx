import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './app/App';
import { registerServiceWorker } from './core/pwa/registerSw';
import './styles/tokens.css';
import './styles/global.css';

void registerServiceWorker();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Apex root mount element (#root) was not found.');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
