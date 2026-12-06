import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installAudioUnlock } from './lib/audio';
import { loadAll } from './state/stores';
import './styles.css';

async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persisted && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    /* unsupported */
  }
}

async function boot() {
  installAudioUnlock();
  requestPersistentStorage();
  const root = createRoot(document.getElementById('root')!);
  try {
    const t0 = performance.now();
    await loadAll();
    if (import.meta.env.DEV) console.info(`[boot] data loaded in ${Math.round(performance.now() - t0)}ms`);
  } catch (e) {
    console.error(e);
    root.render(
      <div className="boot-error">
        <h1>Couldn’t open the database</h1>
        <p>{(e as Error).message}</p>
        <p>If you’re in Private Browsing, switch to a normal window.</p>
      </div>,
    );
    return;
  }
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

boot();
