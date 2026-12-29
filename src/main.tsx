import React from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { getStoredLang, LanguageProvider, trLang } from './i18n/LanguageContext';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      const lang = getStoredLang();
      return (
        <div
          style={{
            minHeight: '100vh',
            backgroundColor: '#0C0F14',
            color: '#F1F5F9',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            fontFamily: 'system-ui, sans-serif',
            textAlign: 'center',
            gap: '12px',
          }}
        >
          <div style={{ fontSize: '18px', fontWeight: 700, color: '#FBBF24' }}>
            {trLang(lang, 'Erreur d’affichage', 'Display Error')}
          </div>
          <div
            style={{
              maxWidth: '480px',
              fontSize: '13px',
              color: '#CBD5E1',
              wordBreak: 'break-word',
            }}
          >
            {this.state.error.message ||
              trLang(lang, 'Une erreur inattendue est survenue.', 'An unexpected error occurred.')}
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              marginTop: '8px',
              padding: '10px 18px',
              borderRadius: '8px',
              border: '1px solid rgba(251,191,36,0.6)',
              backgroundColor: 'rgba(251,191,36,0.15)',
              color: '#FDE68A',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {trLang(lang, 'Recharger l’application', 'Reload application')}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </AppErrorBoundary>
);
(window as Window & { __ARC_MOUNTED__?: boolean }).__ARC_MOUNTED__ = true;

try {
  if (import.meta.env.PROD) {
    let reloadingForSw = false;

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        updateSW(true);
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        const checkUpdate = () => {
          if (document.visibilityState === 'visible') {
            registration.update().catch(() => {});
          }
        };
        document.addEventListener('visibilitychange', checkUpdate);
        window.addEventListener('focus', checkUpdate);
        window.setInterval(checkUpdate, 60 * 1000);
      },
    });

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const sw = navigator.serviceWorker;
      const hadController = Boolean(sw.controller);
      sw.addEventListener('controllerchange', () => {
        if (!hadController || reloadingForSw) return;
        reloadingForSw = true;
        window.location.reload();
      });
    }
  } else {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          regs.forEach((reg) => {
            reg.unregister().catch(() => {});
          });
        })
        .catch(() => {});
    }
    if (typeof window !== 'undefined' && 'caches' in window) {
      window.caches
        .keys()
        .then((keys) => {
          keys.forEach((k) => window.caches.delete(k).catch(() => {}));
        })
        .catch(() => {});
    }
  }
} catch {
  // Ignore SecurityError when serviceWorker/caches are blocked inside restricted iframes
}
