import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useWakeLock';
import { useLanguage } from '../i18n/LanguageContext';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { tr } = useLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'cockpit-key inline-flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 min-h-[44px] text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0'
            : 'cockpit-key w-full flex items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-4 min-h-[48px] text-sm font-semibold text-slate-950 hover:bg-amber-400'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{tr('Installer sur Android', 'Install on Android')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'cockpit-key inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#1E2530] px-3.5 min-h-[44px] text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0'
              : 'cockpit-key w-full flex items-center justify-center gap-2.5 rounded-xl border border-slate-700 bg-[#1E2530] px-4 min-h-[48px] text-sm font-medium text-slate-200 hover:bg-slate-800'
          }
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>{tr('Installer l’app', 'Install app')}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#151A22] p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-100">
                  {tr('Installer sur iPhone / iPad', 'Install on iPhone / iPad')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={tr('Fermer', 'Close')}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-slate-300">
                <li>{tr('1. Appuyez sur le bouton Partager dans Safari.', '1. Tap the Share button in Safari.')}</li>
                <li>{tr('2. Faites défiler et choisissez « Sur l’écran d’accueil ».', '2. Scroll down and select "Add to Home Screen".')}</li>
                <li>{tr('3. Confirmez pour lancer Android Remote Cockpit en plein écran.', '3. Confirm to launch Android Remote Cockpit in fullscreen.')}</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="cockpit-key mt-5 w-full min-h-[44px] rounded-xl bg-amber-500 text-sm font-semibold text-slate-950"
              >
                {tr('Compris', 'Got it')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  // Helpful fallback for desktop or Android browsers where beforeinstallprompt has not fired yet
  if (!compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowAndroidGuide(true)}
          className="cockpit-key w-full flex items-center justify-center gap-2.5 rounded-xl border border-slate-700 bg-[#1E2530] px-4 min-h-[48px] text-sm font-medium text-slate-200 hover:bg-slate-800"
        >
          <Smartphone className="w-4 h-4 shrink-0 text-amber-400" />
          <span>{tr('Ajouter à l’écran d’accueil Android', 'Add to Android Home Screen')}</span>
        </button>

        {showAndroidGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#151A22] p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-100">
                  {tr('Installation Android Chrome', 'Android Chrome Install')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAndroidGuide(false)}
                  aria-label={tr('Fermer', 'Close')}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-slate-300">
                <li>{tr('1. Ouvrez le menu Chrome (⋮ en haut à droite).', '1. Open the Chrome menu (⋮ top right).')}</li>
                <li>{tr('2. Appuyez sur « Installer l’application » ou « Ajouter à l’écran d’accueil ».', '2. Tap "Install app" or "Add to Home screen".')}</li>
                <li>{tr('3. L’interface s’ouvrira en plein écran sans barre d’adresse.', '3. The cockpit will open fullscreen without an address bar.')}</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowAndroidGuide(false)}
                className="cockpit-key mt-5 w-full min-h-[44px] rounded-xl bg-amber-500 text-sm font-semibold text-slate-950"
              >
                {tr('Fermer', 'Close')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const { tr } = useLanguage();
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-18 left-4 right-4 z-50 flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-[#1A150E] px-4 py-2.5 text-xs font-medium text-amber-200 shadow-lg md:left-auto md:right-6 md:bottom-6 md:w-auto">
      <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
      <span>{tr('Mode hors-ligne · Interface en cache prête pour le réseau local', 'Offline mode · Cached UI ready for local network')}</span>
    </div>
  );
};
