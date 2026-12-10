import './index.css';
import './styles/commercial-theme.css';
import { setupDevTools } from './utils/devTools';
import { initWindHubHostBridge } from './host/bridge';
import initWindHubWasm, { mount_windhub_leptos_app } from './wasm-pkg/windhub_web.js';

setupDevTools();
initWindHubHostBridge();

if ('serviceWorker' in navigator) {
  const registerSw = () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch(() => {});
  };
  if (document.readyState === 'complete') {
    registerSw();
  } else {
    window.addEventListener('load', registerSw, { once: true });
  }
}

async function bootstrapWindHub() {
  try {
    await initWindHubWasm();
    mount_windhub_leptos_app('root');
  } catch (wasmErr) {
    console.error('[WindHub] WASM bootstrap failed, activating compatibility fallback:', wasmErr);
    const [{ StrictMode, createElement }, { createRoot }, { BrowserRouter }, AppMod] =
      await Promise.all([
        import('react'),
        import('react-dom/client'),
        import('react-router-dom'),
        import('./App.jsx'),
      ]);
    createRoot(document.getElementById('root')).render(
      createElement(StrictMode, null, createElement(BrowserRouter, null, createElement(AppMod.default))),
    );
  }
}

void bootstrapWindHub();
