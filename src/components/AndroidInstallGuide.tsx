import React, { useState } from 'react';
import {
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { TbmPanelFrame } from './TbmHardware';
import { useLanguage } from '../i18n/LanguageContext';

export const AndroidInstallGuide: React.FC = () => {
  const { tr } = useLanguage();
  const [checkState, setCheckState] = useState<'idle' | 'checking' | 'done' | 'unavailable'>('idle');
  const [checkMessageKey, setCheckMessageKey] = useState<
    | ''
    | 'sw_unavailable'
    | 'no_cache'
    | 'new_version'
    | 'latest'
    | 'check_error'
    | 'clearing'
  >('');

  const handleCheckUpdate = async () => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      setCheckState('unavailable');
      setCheckMessageKey('sw_unavailable');
      return;
    }

    setCheckState('checking');
    setCheckMessageKey('');
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        setCheckState('unavailable');
        setCheckMessageKey('no_cache');
        return;
      }
      await reg.update();
      if (reg.waiting || reg.installing) {
        setCheckState('done');
        setCheckMessageKey('new_version');
      } else {
        setCheckState('done');
        setCheckMessageKey('latest');
      }
    } catch {
      setCheckState('unavailable');
      setCheckMessageKey('check_error');
    }
  };

  const handleForceReload = async () => {
    setCheckState('checking');
    setCheckMessageKey('clearing');
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // proceed to reload anyway
    }
    const url = new URL(window.location.href);
    url.searchParams.set('v', String(Date.now()));
    window.location.replace(url.toString());
  };

  const checkMessageText = (() => {
    switch (checkMessageKey) {
      case 'sw_unavailable':
        return tr(
          'Vérification automatique non disponible dans ce navigateur.',
          'Automatic update check is unavailable in this browser.',
        );
      case 'no_cache':
        return tr(
          'Aucune version enregistrée hors-ligne (ouvrez https://<IP_PC>:8765 dans Chrome sur votre Wi-Fi local).',
          'No offline version saved yet (open https://<PC_IP>:8765 in Chrome over your local Wi-Fi).',
        );
      case 'new_version':
        return tr(
          'Nouvelle version prête — fermez puis rouvrez l’application pour l’utiliser.',
          'New version ready — close and reopen the app to apply it.',
        );
      case 'latest':
        return tr(
          'Vous utilisez déjà la dernière version disponible.',
          'You are already using the latest available version.',
        );
      case 'check_error':
        return tr(
          'Impossible de vérifier maintenant (vérifiez que le script PC est actif sur le Wi-Fi local).',
          'Unable to check right now (verify the PC script is running on your local Wi-Fi).',
        );
      case 'clearing':
        return tr('Actualisation de l’application en cours...', 'Refreshing application...');
      default:
        return tr(
          'Vérifie si une mise à jour récente est disponible.',
          'Checks whether a recent update is available.',
        );
    }
  })();

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch">
        {/* Colonne gauche : Installation sur l'écran d'accueil Android */}
        <div className="lg:col-span-6 flex flex-col gap-2.5">
          <TbmPanelFrame
            title={tr('1 · Installer sur Android (Recommandé)', '1 · Install on Android (Recommended)')}
            subtitle={tr('ÉCRAN D’ACCUEIL · PLEIN ÉCRAN PAYSAGE', 'HOME SCREEN · LANDSCAPE FULLSCREEN')}
            className="flex-1 justify-between"
          >
            <div className="space-y-2.5">
              <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-2.5 text-xs text-emerald-100 leading-snug">
                <Smartphone className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <span>
                  {tr('L’icône ', 'The ')}
                  <strong className="text-white">ARC</strong>
                  {tr(
                    ' fonctionne comme une véritable application Android : plein écran sans barre d’adresse, verrouillage automatique en mode paysage et mises à jour automatiques.',
                    ' icon works like a native Android app: fullscreen without an address bar, automatic landscape lock, and automatic updates.',
                  )}
                </span>
              </div>

              <ol className="space-y-1.5 text-xs text-slate-200 leading-snug">
                <li className="flex gap-2 rounded-lg border border-slate-800/90 bg-[#14181F] px-2.5 py-2">
                  <span className="font-mono-avionics text-[11px] font-bold text-amber-400 shrink-0">01</span>
                  <span>
                    {tr('Ouvrez cette page dans ', 'Open this page in ')}
                    <strong className="text-white">Google Chrome</strong>
                    {tr(' sur votre tablette ou téléphone Android.', ' on your Android tablet or phone.')}
                  </span>
                </li>
                <li className="flex gap-2 rounded-lg border border-slate-800/90 bg-[#14181F] px-2.5 py-2">
                  <span className="font-mono-avionics text-[11px] font-bold text-amber-400 shrink-0">02</span>
                  <span>
                    {tr('Appuyez sur le bouton ', 'Tap the ')}
                    <strong className="text-emerald-300">{tr('Installer sur Android', 'Install on Android')}</strong>
                    {tr(' ci-dessous, ou ouvrez le menu ', ' button below, or open the ')}
                    <span className="font-mono-avionics text-white">⋮</span>
                    {tr(' (en haut à droite de Chrome).', ' menu (top right in Chrome).')}
                  </span>
                </li>
                <li className="flex gap-2 rounded-lg border border-slate-800/90 bg-[#14181F] px-2.5 py-2">
                  <span className="font-mono-avionics text-[11px] font-bold text-amber-400 shrink-0">03</span>
                  <span>
                    {tr('Choisissez ', 'Choose ')}
                    <strong className="text-white">{tr('Installer l’application', 'Install app')}</strong>{' '}
                    {tr('ou ', 'or ')}
                    <strong className="text-white">{tr('Ajouter à l’écran d’accueil', 'Add to Home screen')}</strong> →{' '}
                    <strong className="text-white">{tr('Installer', 'Install')}</strong>.
                  </span>
                </li>
                <li className="flex gap-2 rounded-lg border border-slate-800/90 bg-[#14181F] px-2.5 py-2">
                  <span className="font-mono-avionics text-[11px] font-bold text-amber-400 shrink-0">04</span>
                  <span>
                    {tr('Lancez ensuite le cockpit depuis l’icône ', 'Then launch the cockpit from the ')}
                    <strong className="text-white">ARC</strong>
                    {tr(
                      ' sur votre écran d’accueil (format paysage plein écran idéal sur tablette).',
                      ' icon on your home screen (landscape fullscreen mode, ideal for tablets).',
                    )}
                  </span>
                </li>
              </ol>

              <div className="pt-0.5">
                <PWAInstallButton />
              </div>
            </div>
          </TbmPanelFrame>
        </div>

        {/* Colonne droite : Mises à jour & confort en vol */}
        <div className="lg:col-span-6 flex flex-col gap-2.5">
          <TbmPanelFrame
            title={tr('2 · Mises à jour & Réglages Android', '2 · Updates & Android Settings')}
            subtitle={tr('MISES À JOUR AUTO', 'AUTO UPDATES')}
            className="flex-1 justify-between"
          >
            <div className="space-y-2.5">
              <div className="rounded-lg border border-sky-500/35 bg-sky-500/10 p-2.5 flex items-start gap-2.5 text-xs text-sky-100 leading-snug">
                <Sparkles className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                <div>
                  {tr(
                    'Les mises à jour sont automatiques : dès qu’une nouvelle version est disponible, votre tablette la télécharge en arrière-plan à la prochaine ouverture avec Internet.',
                    'Updates are automatic: whenever a new version is released, your tablet downloads it in the background the next time you open the app online.',
                  )}
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-slate-200">
                <div className="rounded-lg border border-slate-800/90 bg-[#14181F] px-2.5 py-2 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">{tr('Appliquer une mise à jour :', 'Apply an update:')}</strong>{' '}
                    {tr('fermez ', 'swipe away ')}
                    <strong className="text-white">ARC</strong>
                    {tr(
                      ' depuis les applications récentes d’Android puis rouvrez-la.',
                      ' from Android recent apps and reopen it.',
                    )}
                  </span>
                </div>
                <div className="rounded-lg border border-slate-800/90 bg-[#14181F] px-2.5 py-2 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">{tr('Garder Google Chrome à jour :', 'Keep Google Chrome updated:')}</strong>{' '}
                    {tr(
                      'l’application s’appuie sur Chrome sous Android. Laissez ses mises à jour automatiques activées dans le Play Store.',
                      'the app relies on Chrome on Android. Keep Chrome auto-updates enabled in the Play Store.',
                    )}
                  </span>
                </div>
                <div className="rounded-lg border border-slate-800/90 bg-[#14181F] px-2.5 py-2 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">{tr('Batterie « Non restreinte » :', 'Battery "Unrestricted":')}</strong>{' '}
                    {tr('Réglages Android → Applications → ', 'Android Settings → Apps → ')}
                    <strong className="text-white">ARC</strong> → {tr('Batterie → ', 'Battery → ')}
                    <strong className="text-white">{tr('Non restreint', 'Unrestricted')}</strong>{' '}
                    {tr('(évite les coupures Wi-Fi en vol).', '(prevents Wi-Fi drops during flight).')}
                  </span>
                </div>
                <div className="rounded-lg border border-slate-800/90 bg-[#14181F] px-2.5 py-2 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">{tr('Si un ancien affichage reste bloqué :', 'If an older screen stays stuck:')}</strong>{' '}
                    {tr('appui long sur l’icône ', 'long-press the ')}
                    <strong className="text-white">ARC</strong> {tr('→ ', 'icon → ')}
                    <em>{tr('Infos appli', 'App info')}</em> → <em>{tr('Stockage', 'Storage')}</em> →{' '}
                    <strong>{tr('Vider le cache', 'Clear cache')}</strong>{' '}
                    {tr('(n’effacez pas les données pour conserver l’IP de votre PC).', '(do not clear storage/data so your PC IP stays saved).')}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0C0F14] p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100">
                    {tr('Vérifier les mises à jour', 'Check for updates')}
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug">
                    {checkMessageText}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCheckUpdate}
                    disabled={checkState === 'checking'}
                    className="cockpit-key min-h-[42px] px-3 rounded-lg border border-amber-400/60 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-mono-avionics font-bold text-amber-200 inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkState === 'checking' ? 'animate-spin' : ''}`} />
                    <span>
                      {checkState === 'checking'
                        ? tr('Vérification...', 'Checking...')
                        : tr('Vérifier MAJ', 'Check Update')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleForceReload}
                    disabled={checkState === 'checking'}
                    className="cockpit-key min-h-[42px] px-3 rounded-lg border border-sky-400/60 bg-sky-500/15 hover:bg-sky-500/25 text-xs font-mono-avionics font-bold text-sky-200 inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
                  >
                    <span>{tr('Forcer la mise à jour', 'Force update')}</span>
                  </button>
                </div>
              </div>
            </div>
          </TbmPanelFrame>
        </div>
      </div>
    </div>
  );
};
