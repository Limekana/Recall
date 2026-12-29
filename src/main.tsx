import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/newsreader';
import '@fontsource-variable/sora';
import './styles.css';
import './study.css';
import App from './App';
import { useAppUpdate } from './store/useAppUpdate';

// Without onNeedReload the plugin reloads at once, which would throw away a test or game in progress.
registerSW({ immediate: true, onNeedReload: () => useAppUpdate.setState({ ready: true }) });

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>
);
