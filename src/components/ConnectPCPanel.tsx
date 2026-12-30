import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Monitor,
  ShieldCheck,
  Smartphone,
  Sun,
  Vibrate,
  Wifi,
} from 'lucide-react';
import { SendTbmOptions } from '../hooks/useSimConnection';
import { ConnectionConfig, ConnectionMode, ConnectionStatus, SimTelemetry } from '../types/sim';
import { MSFS_BRIDGE_BAT, MSFS_BRIDGE_PYTHON } from '../utils/pcBridgeScript';
import { AndroidInstallGuide } from './AndroidInstallGuide';
import { PWAInstallButton } from './PWAInstallButton';
import { SetupTutorial } from './SetupTutorial';
import { TbmSubTabs } from './TbmHardware';
import { useLanguage } from '../i18n/LanguageContext';

interface ConnectPCPanelProps {
  config: ConnectionConfig;
  updateConfig: (patch: Partial<ConnectionConfig>) => void;
  mode: ConnectionMode;
  status: ConnectionStatus;
  errorMessage: string | null;
  latencyMs: number | null;
  wasmReady: boolean | null;
  lvarsActive: boolean | null;
  lvarsCount: number | null;
  telemetryPackets: number;
  telemetry: SimTelemetry;
  wakeLockActive: boolean;
  wakeLockSupported: boolean;
  connectWebSocket: () => void;
  disconnectWebSocket: () => void;
  switchToDemo: () => void;
  pingBridge: () => void;
  sendCommand: (opts: SendTbmOptions) => void;
}

function downloadFile(filename: string, content: string) {
  const normalized = filename.endsWith('.bat')
    ? content.replace(/\r?\n/g, '\r\n')
    : content;
  const blob = new Blob([normalized], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ConnectPCPanel: React.FC<ConnectPCPanelProps> = ({
  config,
  updateConfig,
  mode,
  status,
  errorMessage,
  latencyMs,
  wasmReady,
  lvarsActive,
  lvarsCount,
  telemetryPackets,
  telemetry,
  wakeLockActive,
  wakeLockSupported,
  connectWebSocket,
  disconnectWebSocket,
  switchToDemo,
  pingBridge,
  sendCommand,
}) => {
  const { tr } = useLanguage();
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [subTab, setSubTab] = useState<'connect' | 'tutorial' | 'android'>('connect');
  const ipInputRef = useRef<HTMLInputElement>(null);
  const isLocalBridge =
    typeof window !== 'undefined' &&
    (window.location.port === '8765' || window.location.port === '8766');
  const isLocalHttps =
    isLocalBridge && typeof window !== 'undefined' && window.location.protocol === 'https:';

  const handleFocusIp = () => {
    setSubTab('connect');
    window.setTimeout(() => {
      ipInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      ipInputRef.current?.focus();
    }, 100);
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(
        'python -m pip install SimConnect websockets cryptography; python tbm850_bridge.py'
      );
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-3">
      <TbmSubTabs
        ariaLabel={tr('Sections Install', 'Setup sections')}
        active={subTab}
        onChange={setSubTab}
        items={[
          { id: 'connect', label: tr('Connexion & App', 'Connection & App') },
          { id: 'tutorial', label: tr('Tutoriel débutant', 'Beginner Tutorial') },
          { id: 'android', label: tr('Android & MAJ', 'Android & Updates') },
        ]}
      />

      {subTab === 'connect' && (
        <div className="space-y-3.5">
      {/* 3-step quick overview distinguishing PC vs Tablet */}
      <section className="rounded-2xl border border-amber-500/30 bg-[#151A22] p-3.5 space-y-2.5">
        <div className="text-xs font-semibold text-amber-300 uppercase tracking-wider font-mono-avionics">
          {isLocalBridge
            ? tr('Mode autonome local actif (servi par votre PC)', 'Standalone local mode active (served by your PC)')
            : tr('Méthode complète en 3 étapes (qui fait quoi ?)', 'Complete 3-step workflow (who does what?)')}
        </div>
        {isLocalBridge ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs leading-snug">
            <div className="rounded-xl border border-sky-500/30 bg-[#0C0F14] p-2.5 space-y-1">
              <div className="inline-block rounded px-1.5 py-0.5 text-[10px] font-mono-avionics font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                {tr('1 · SERVEUR LOCAL PC', '1 · LOCAL PC SERVER')}
              </div>
              <p className="text-slate-300">
                <span className="font-mono-avionics text-amber-300">Lancer_Bridge_TBM850.bat</span>{' '}
                {tr(
                  'diffuse déjà cette interface depuis le dossier web/ et relie MSFS 2024 en Wi-Fi local.',
                  'already serves this interface from the web/ folder and bridges MSFS 2024 over local Wi-Fi.',
                )}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-[#0C0F14] p-2.5 space-y-1">
              <div className="inline-block rounded px-1.5 py-0.5 text-[10px] font-mono-avionics font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {tr('2 · CONNEXION AUTOMATIQUE', '2 · AUTO CONNECTION')}
              </div>
              <p className="text-slate-300">
                {tr(
                  'L’adresse IP et le port de votre PC sont préremplis ci-dessous. L’application se connecte automatiquement dès que le pont est actif.',
                  'Your PC IP and port are pre-filled below. The app connects automatically while the bridge is running.',
                )}
              </p>
            </div>
            <div className="rounded-xl border border-amber-500/30 bg-[#0C0F14] p-2.5 space-y-1">
              <div className="inline-block rounded px-1.5 py-0.5 text-[10px] font-mono-avionics font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                {tr('3 · ICÔNE ANDROID (OPTIONNEL)', '3 · ANDROID ICON (OPTIONAL)')}
              </div>
              <p className="text-slate-300">
                {isLocalHttps
                  ? tr(
                      'Dans Chrome, ouvrez le menu (⋮) puis « Ajouter à l’écran d’accueil » pour lancer ARC en plein écran.',
                      'In Chrome, open the menu (⋮) and tap "Add to Home screen" to launch ARC fullscreen.',
                    )
                  : tr(
                      'Pour installer l’icône plein écran, ouvrez https://' + config.host + ':8765, validez le certificat local une fois, puis menu Chrome → Ajouter à l’écran d’accueil.',
                      'To install the fullscreen icon, open https://' + config.host + ':8765, accept the local certificate once, then Chrome menu → Add to Home screen.',
                    )}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs leading-snug">
            <div className="rounded-xl border border-sky-500/30 bg-[#0C0F14] p-2.5 space-y-1">
              <div className="inline-block rounded px-1.5 py-0.5 text-[10px] font-mono-avionics font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                {tr('1 · SUR LE PC WINDOWS', '1 · ON WINDOWS PC')}
              </div>
              <p className="text-slate-300">
                {tr('Téléchargez les 2 fichiers ', 'Download both ')}
                <span className="text-slate-100 font-semibold">v3.13</span>
                {tr(' ci-dessous dans un même dossier sur le PC et lancez ', ' files below into the same PC folder and run ')}
                <span className="font-mono-avionics text-amber-300">Lancer_Bridge_TBM850.bat</span>.
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-[#0C0F14] p-2.5 space-y-1">
              <div className="inline-block rounded px-1.5 py-0.5 text-[10px] font-mono-avionics font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {tr('2 · SUR LA TABLETTE (1re fois)', '2 · ON TABLET (first time)')}
              </div>
              <p className="text-slate-300">
                {tr('Tapez l’IP affichée dans la fenêtre noire du PC, touchez ', 'Enter the IP shown in the PC console window, tap ')}
                <span className="text-emerald-200 font-semibold">{tr('Autoriser certificat', 'Allow certificate')}</span>{' '}
                (<em>{tr('Avancé → Continuer', 'Advanced → Proceed')}</em>), {tr('puis revenez ici.', 'then return here.')}
              </p>
            </div>
            <div className="rounded-xl border border-amber-500/30 bg-[#0C0F14] p-2.5 space-y-1">
              <div className="inline-block rounded px-1.5 py-0.5 text-[10px] font-mono-avionics font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                {tr('3 · SUR LA TABLETTE (Connexion)', '3 · ON TABLET (Connect)')}
              </div>
              <p className="text-slate-300">
                {tr('Appuyez sur ', 'Tap ')}
                <span className="text-amber-300 font-semibold">{tr('Connecter au TBM 850', 'Connect to TBM 850')}</span>.{' '}
                {tr('Si Chrome bloque encore ', 'If Chrome still blocks ')}
                <span className="font-mono-avionics">wss://</span>, {tr('utilisez ', 'use ')}{' '}
                <span className="font-mono-avionics text-amber-200">{tr('ws:// (port 8766)', 'ws:// (port 8766)')}</span>.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Tablet -> PC WebSocket Connection */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#151A22] p-3.5 sm:p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-mono-avionics font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              <Smartphone className="w-3 h-3" />
              {tr('MANIP SUR LA TABLETTE ANDROID', 'STEP ON ANDROID TABLET')}
            </span>
            <h2 className="font-display text-lg font-semibold tracking-wide text-slate-100 flex items-center gap-2">
              <Wifi className="w-4 h-4 text-amber-400" />
              {tr('Connexion vers le PC Windows (MSFS 2024)', 'Connection to Windows PC (MSFS 2024)')}
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono-avionics">
            {mode === 'websocket' && status === 'connected' ? (
              <span className="text-emerald-400">
                {tr('CONNECTÉ', 'CONNECTED')} {latencyMs !== null ? `· ${latencyMs} ms` : ''}
              </span>
            ) : mode === 'demo' ? (
              <span className="text-sky-400">{tr('MODE DÉMO TBM 850', 'TBM 850 DEMO MODE')}</span>
            ) : (
              <span className="text-slate-400">{tr('HORS LIGNE PC', 'PC OFFLINE')}</span>
            )}
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0C0F14] border border-slate-800">
          <button
            type="button"
            onClick={switchToDemo}
            className={`cockpit-key min-h-[44px] rounded-lg text-xs font-semibold transition-colors ${
              mode === 'demo'
                ? 'bg-[#1E2530] text-sky-300 border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tr('Simulateur Démo', 'Demo Simulator')}
          </button>
          <button
            type="button"
            onClick={connectWebSocket}
            className={`cockpit-key min-h-[44px] rounded-lg text-xs font-semibold transition-colors ${
              mode === 'websocket'
                ? 'bg-[#1E2530] text-emerald-300 border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tr('PC Réel (WebSocket)', 'Live PC (WebSocket)')}
          </button>
        </div>

        {/* IP & Port Form */}
        <div className="grid grid-cols-12 gap-2.5">
          <div className="col-span-8">
            <label htmlFor="pc-ip" className="block text-xs font-medium text-slate-400 mb-1">
              {tr('Adresse IP du PC (lue dans la fenêtre noire sur le PC)', 'PC IP Address (shown in the PC console window)')}
            </label>
            <input
              ref={ipInputRef}
              id="pc-ip"
              type="text"
              inputMode="decimal"
              value={config.host}
              onChange={(e) => updateConfig({ host: e.target.value })}
              placeholder="192.168.0.100"
              className="w-full min-h-[46px] rounded-xl border border-slate-700 bg-[#0C0F14] px-3 font-mono-avionics text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <div className="col-span-4">
            <label htmlFor="pc-port" className="block text-xs font-medium text-slate-400 mb-1">
              Port ({config.useSecureWs ? 'WSS' : 'WS'})
            </label>
            <input
              id="pc-port"
              type="number"
              inputMode="numeric"
              value={config.port}
              onChange={(e) => updateConfig({ port: Number(e.target.value) || (config.useSecureWs ? 8765 : 8766) })}
              className="w-full min-h-[46px] rounded-xl border border-slate-700 bg-[#0C0F14] px-3 font-mono-avionics text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Protocol WS / WSS Selector */}
        <div className="rounded-xl border border-slate-800 bg-[#0C0F14] p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-medium text-slate-300">
              {tr('Protocole de connexion (tablette → PC)', 'Connection protocol (tablet → PC)')}
            </div>
            <div className="inline-flex rounded-lg border border-slate-700 bg-[#151A22] p-0.5">
              <button
                type="button"
                aria-pressed={!config.useSecureWs}
                onClick={() =>
                  updateConfig({
                    useSecureWs: false,
                    port: config.port === 8765 ? 8766 : config.port,
                  })
                }
                className={`cockpit-key min-h-[34px] px-3 rounded-md font-mono-avionics text-[11px] font-bold ${
                  !config.useSecureWs
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-400/60'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tr('ws:// (Secours 8766)', 'ws:// (Fallback 8766)')}
              </button>
              <button
                type="button"
                aria-pressed={config.useSecureWs}
                onClick={() =>
                  updateConfig({
                    useSecureWs: true,
                    port: config.port === 8766 ? 8765 : config.port,
                  })
                }
                className={`cockpit-key min-h-[34px] px-3 rounded-md font-mono-avionics text-[11px] font-bold ${
                  config.useSecureWs
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/60'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tr('wss:// (Recommandé 8765)', 'wss:// (Recommended 8765)')}
              </button>
            </div>
          </div>

          {config.useSecureWs ? (() => {
            const host = config.host.trim() || '192.168.0.100';
            const inIframe = typeof window !== 'undefined' && window.self !== window.top;
            const isStandalone =
              typeof window !== 'undefined' &&
              window.matchMedia?.('(display-mode: standalone)').matches;
            const canDirectReturn =
              typeof window !== 'undefined' &&
              !inIframe &&
              !isStandalone &&
              !window.location.hostname.includes('usercontent');
            const currentOrigin = canDirectReturn
              ? `${window.location.origin}${window.location.pathname}`
              : '';
            const certHref = currentOrigin
              ? `https://${host}:${config.port}/?return=${encodeURIComponent(currentOrigin)}`
              : `https://${host}:${config.port}/`;
            return isLocalHttps ? (
              <div className="text-[11px] text-emerald-300 leading-snug pt-1 border-t border-slate-800/80">
                {tr(
                  'Certificat local déjà accepté sur cette page HTTPS : la connexion sécurisée wss:// est active.',
                  'Local certificate already accepted on this HTTPS page: secure wss:// connection is ready.',
                )}
              </div>
            ) : (
              <div className="text-[11px] text-slate-300 leading-snug flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                <span>
                  <strong className="text-emerald-300">{tr('Sur la tablette (1re fois) :', 'On tablet (first time):')}</strong>{' '}
                  {tr('ouvrez ', 'open ')}{' '}
                  <span className="font-mono-avionics text-amber-300">
                    https://{host}:{config.port}
                  </span>{' '}
                  → <em>{tr('Avancé → Continuer', 'Advanced → Proceed')}</em>, {tr('puis revenez sur cet onglet ARC.', 'then return to this ARC tab.')}
                </span>
                <a
                  href={certHref}
                  target={canDirectReturn ? undefined : '_blank'}
                  rel={canDirectReturn ? undefined : 'noreferrer'}
                  onClick={() => {
                    try {
                      sessionStorage.setItem('arc_pending_cert_connect', '1');
                    } catch {
                      // ignore storage errors
                    }
                  }}
                  className="cockpit-key min-h-[34px] px-3 rounded-lg border border-emerald-500/50 bg-emerald-500/15 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 inline-flex items-center justify-center shrink-0 whitespace-nowrap"
                >
                  {tr('Autoriser certificat', 'Allow certificate')}
                </a>
              </div>
            );
          })() : (
            <div className="text-[11px] text-amber-200 leading-snug pt-1 border-t border-slate-800/80 space-y-1">
              <div>
                <strong>{tr(`Mode secours sans certificat (port ${config.port}) :`, `Fallback mode without certificate (port ${config.port}):`)}</strong>{' '}
                {tr('le bridge v3.13 écoute aussi en ', 'the v3.13 bridge also listens on ')}{' '}
                <span className="font-mono-avionics">ws://</span> {tr('sur le port ', 'on port ')}{' '}
                <span className="font-mono-avionics">8766</span>.
              </div>
              {typeof window !== 'undefined' && window.location.protocol === 'https:' && (
                <div className="text-slate-300">
                  {tr('Sur Chrome tablette : touchez l’icône à gauche de l’adresse web → ', 'In tablet Chrome: tap the icon left of the URL → ')}
                  <strong>{tr('Paramètres du site', 'Site settings')}</strong> → <strong>{tr('Contenu non sécurisé', 'Insecure content')}</strong> →{' '}
                  <strong>{tr('Autoriser', 'Allow')}</strong>, {tr('puis rechargez la page.', 'then reload the page.')}
                </div>
              )}
            </div>
          )}
        </div>

        {errorMessage && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200 leading-relaxed">
            {errorMessage}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          {status === 'connected' ? (
            <button
              type="button"
              onClick={disconnectWebSocket}
              className="cockpit-key flex-1 min-h-[48px] rounded-xl border border-red-500/60 bg-red-500/15 px-4 text-sm font-semibold text-red-200 hover:bg-red-500/25"
            >
              {tr('Déconnecter du PC', 'Disconnect from PC')}
            </button>
          ) : (
            <button
              type="button"
              onClick={connectWebSocket}
              className="cockpit-key flex-1 min-h-[48px] rounded-xl bg-amber-500 px-4 text-sm font-bold text-slate-950 hover:bg-amber-400 flex items-center justify-center gap-2"
            >
              <Wifi className="w-4 h-4" />
              <span>
                {status === 'connecting'
                  ? tr('Connexion en cours...', 'Connecting...')
                  : tr('Connecter au TBM 850', 'Connect to TBM 850')}
              </span>
            </button>
          )}
        </div>
        {/* Diagnostic test (Ping & Nav Lights / MobiFlight WASM) */}
        <div className="rounded-xl border border-slate-800 bg-[#0C0F14] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-200">
              {tr('Diagnostic liaison & MobiFlight WASM', 'Link & MobiFlight WASM Diagnostics')}
            </span>
            <span
              className={`font-mono-avionics text-[11px] font-bold ${
                mode !== 'websocket' || status !== 'connected'
                  ? 'text-slate-400'
                  : wasmReady === true
                    ? 'text-emerald-400'
                    : wasmReady === false
                      ? 'text-amber-400'
                      : 'text-sky-300'
              }`}
            >
              {mode !== 'websocket' || status !== 'connected'
                ? tr('HORS LIGNE', 'OFFLINE')
                : wasmReady === true
                  ? lvarsActive
                    ? tr(`WASM PRÊT · ${lvarsCount ?? 0} LVARS · ${telemetryPackets} PAQ.`, `WASM READY · ${lvarsCount ?? 0} LVARS · ${telemetryPackets} PKT.`)
                    : tr(`WASM PRÊT · LVARS... · ${telemetryPackets} PAQ.`, `WASM READY · LVARS... · ${telemetryPackets} PKT.`)
                  : wasmReady === false
                    ? tr(`WASM ABSENT · ${telemetryPackets} PAQ.`, `WASM MISSING · ${telemetryPackets} PKT.`)
                    : tr(`EN ATTENTE · ${telemetryPackets} PAQ.`, `WAITING · ${telemetryPackets} PKT.`)}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={pingBridge}
              className="cockpit-key min-h-[42px] rounded-lg border border-slate-700 bg-[#151A22] px-3 text-xs font-semibold text-slate-100 hover:bg-slate-800"
            >
              {tr('Tester le Ping PC', 'Test PC Ping')} {latencyMs !== null ? `(${latencyMs} ms)` : ''}
            </button>
            <button
              type="button"
              onClick={() =>
                sendCommand({
                  action: 'LIGHT_TOGGLE',
                  value: 'nav',
                  rpn: '(>K:TOGGLE_NAV_LIGHTS)',
                  label: telemetry.lights.nav ? 'Test NAV OFF' : 'Test NAV ON',
                })
              }
              className={`cockpit-key min-h-[42px] rounded-lg border px-3 text-xs font-semibold ${
                telemetry.lights.nav
                  ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-700 bg-[#151A22] text-slate-100 hover:bg-slate-800'
              }`}
            >
              {tr('Tester NAV LIGHTS', 'Test NAV LIGHTS')} ({telemetry.lights.nav ? 'ON' : 'OFF'})
            </button>
          </div>
        </div>
      </section>

      {/* Downloadable PC Bridge Script & Setup */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#151A22] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-mono-avionics font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
              <Monitor className="w-3 h-3" />
              {tr('MANIP SUR LE PC WINDOWS (MSFS 2024)', 'STEP ON WINDOWS PC (MSFS 2024)')}
            </span>
            <h3 className="text-sm font-semibold text-slate-100">
              {tr('Pont Bridge v3.13 (SimConnect complet + Télémétrie PFD/Annunciator)', 'Bridge v3.13 (Full SimConnect + PFD/Annunciator Telemetry)')}
            </h3>
          </div>
          <span className="font-mono-avionics text-[11px] text-amber-300 font-bold">
            VERSION v3.13
          </span>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          {isLocalBridge ? (
            <>
              <strong className="text-slate-200">
                {tr('Déjà inclus dans votre archive locale.', 'Already included in your local archive.')}
              </strong>{' '}
              {tr(
                'Conservez tbm850_bridge.py, Lancer_Bridge_TBM850.bat et le dossier web/ ensemble dans le même dossier sur votre PC Windows.',
                'Keep tbm850_bridge.py, Lancer_Bridge_TBM850.bat, and the web/ folder together in the same folder on your Windows PC.',
              )}
            </>
          ) : (
            <>
              <strong className="text-slate-200">{tr('À télécharger uniquement sur le PC Windows', 'Download only on the Windows PC')}</strong>{' '}
              {tr('(dans un même dossier, ex. ', '(into the same folder, e.g. ')}
              <span className="font-mono-avionics text-slate-300">{tr('Bureau\\ARC TBM850', 'Desktop\\ARC TBM850')}</span>
              {tr(' — inutile sur la tablette). Le fichier ', ' — not needed on the tablet). The ')}
              <span className="font-mono-avionics text-amber-300">.bat</span>{' '}
              {tr('nettoie les blocages pare-feu sur ', 'clears firewall rules for ')}
              <span className="font-mono-avionics text-slate-300">python.exe</span>, {tr('ouvre les ports ', 'opens ports ')}{' '}
              <strong className="text-slate-200">8765 (WSS)</strong> {tr('et ', 'and ')}
              <strong className="text-slate-200">8766 (WS)</strong> {tr('et lance le pont.', 'and launches the bridge.')}
            </>
          )}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => downloadFile('tbm850_bridge.py', MSFS_BRIDGE_PYTHON)}
            className="cockpit-key min-h-[48px] rounded-xl border border-slate-700 bg-[#1B222D] px-3.5 flex items-center justify-center gap-2 text-xs font-semibold text-slate-100 hover:bg-slate-800"
          >
            <Download className="w-4 h-4 text-sky-400 shrink-0" />
            <span>tbm850_bridge.py (PC)</span>
          </button>

          <button
            type="button"
            onClick={() => downloadFile('Lancer_Bridge_TBM850.bat', MSFS_BRIDGE_BAT)}
            className="cockpit-key min-h-[48px] rounded-xl border border-slate-700 bg-[#1B222D] px-3.5 flex items-center justify-center gap-2 text-xs font-semibold text-slate-100 hover:bg-slate-800"
          >
            <Download className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Lancer_Bridge_TBM850.bat (PC)</span>
          </button>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0C0F14] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-400">
              {tr('Ou sur PC via PowerShell (dans le dossier du bridge) :', 'Or on PC via PowerShell (inside the bridge folder):')}
            </span>
            <button
              type="button"
              onClick={handleCopyCommand}
              className="cockpit-key inline-flex items-center gap-1.5 text-xs text-sky-300 hover:text-sky-200 min-h-[32px] px-2"
            >
              {copiedCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCmd ? tr('Copié', 'Copied') : tr('Copier', 'Copy')}</span>
            </button>
          </div>
          <code className="block font-mono-avionics text-[11px] text-slate-300 break-all">
            python -m pip install SimConnect websockets cryptography; python tbm850_bridge.py
          </code>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-200">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{tr('Transparence & Sécurité', 'Transparency & Security')}</span>
          </div>
          <ul className="text-[11px] text-slate-200/95 leading-relaxed space-y-1 list-disc list-inside">
            <li>
              <strong>{tr('100 % texte clair (aucun .exe) :', '100% plain-text scripts (no .exe):')}</strong>{' '}
              {tr(
                'tbm850_bridge.py et le .bat sont entièrement lisibles et vérifiables dans le Bloc-notes avant lancement.',
                'tbm850_bridge.py and the .bat file can be opened and inspected in Notepad before running.',
              )}
            </li>
            <li>
              <strong>{tr('Wi-Fi local uniquement :', 'Local Wi-Fi only:')}</strong>{' '}
              {tr(
                'aucun compte, aucune télémétrie ni lecture de fichiers personnels — rien ne quitte votre réseau local (hors installation des paquets Python officiels).',
                'no account, no telemetry, and no personal file access — traffic stays on your local network (aside from installing official Python packages).',
              )}
            </li>
            <li>
              <strong>{tr('Pare-feu & certificat local :', 'Firewall & local certificate:')}</strong>{' '}
              {tr(
                'le .bat ouvre uniquement les ports 8765 / 8766 (ou lancez python tbm850_bridge.py à la main sans droits admin). Le certificat https:// est généré sur votre propre PC pour sécuriser la tablette.',
                'the .bat only opens ports 8765 / 8766 (or run python tbm850_bridge.py manually without admin rights). The https:// certificate is generated on your own PC to secure the tablet link.',
              )}
            </li>
          </ul>
        </div>
      </section>

      {/* Android Ergonomics & PWA Install */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#151A22] p-3.5 sm:p-4 space-y-3">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-mono-avionics font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <Smartphone className="w-3 h-3" />
            {tr('MANIP SUR LA TABLETTE ANDROID', 'STEP ON ANDROID TABLET')}
          </span>
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            {tr('Ergonomie Tablette & Installation Android', 'Tablet Ergonomics & Android Install')}
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            aria-pressed={config.wakeLockEnabled}
            onClick={() => updateConfig({ wakeLockEnabled: !config.wakeLockEnabled })}
            className={`cockpit-key min-h-[52px] rounded-xl border px-3.5 flex items-center justify-between ${
              config.wakeLockEnabled
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-100'
                : 'border-slate-800 bg-[#1B222D] text-slate-300'
            }`}
          >
            <span className="flex items-center gap-2 text-xs font-semibold">
              <Sun className="w-4 h-4 text-amber-400" />
              <span>{tr('Écran toujours allumé', 'Keep screen awake')}</span>
            </span>
            <span className="text-[11px] font-mono-avionics font-bold">
              {wakeLockSupported ? (wakeLockActive ? tr('ACTIF', 'ACTIVE') : 'OFF') : tr('N/D', 'N/A')}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={config.hapticsEnabled}
            onClick={() => updateConfig({ hapticsEnabled: !config.hapticsEnabled })}
            className={`cockpit-key min-h-[52px] rounded-xl border px-3.5 flex items-center justify-between ${
              config.hapticsEnabled
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-100'
                : 'border-slate-800 bg-[#1B222D] text-slate-300'
            }`}
          >
            <span className="flex items-center gap-2 text-xs font-semibold">
              <Vibrate className="w-4 h-4 text-sky-400" />
              <span>{tr('Vibration haptique', 'Haptic feedback')}</span>
            </span>
            <span className="text-[11px] font-mono-avionics font-bold">
              {config.hapticsEnabled ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="flex-1">
            <PWAInstallButton />
          </div>
          <button
            type="button"
            onClick={() => setSubTab('android')}
            className="cockpit-key min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-[#1B222D] text-xs font-semibold text-amber-300 hover:border-amber-400/60 hover:bg-slate-800 whitespace-nowrap"
          >
            {tr('Guide Android & MAJ auto →', 'Android & Auto-update Guide →')}
          </button>
        </div>
      </section>
        </div>
      )}

      {subTab === 'tutorial' && (
        <SetupTutorial onDownload={downloadFile} onFocusIp={handleFocusIp} />
      )}

      {subTab === 'android' && <AndroidInstallGuide />}
    </div>
  );
};
