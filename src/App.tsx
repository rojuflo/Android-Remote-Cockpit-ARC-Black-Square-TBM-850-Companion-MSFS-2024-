import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Maximize, Minimize, MonitorCog, Moon, Radio, RotateCw, SlidersHorizontal, Sun, ToggleRight, Wifi, X } from 'lucide-react';
import { AutopilotPanel } from './components/AutopilotPanel';
import { ConnectPCPanel } from './components/ConnectPCPanel';
import { EngineEtmPanel } from './components/EngineEtmPanel';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PrimaryFlightStrip } from './components/PrimaryFlightStrip';
import { RadioStackPanel } from './components/RadioStackPanel';
import { RadiosPanel } from './components/RadiosPanel';
import { SwitchPanel } from './components/SwitchPanel';
import { useSimConnection } from './hooks/useSimConnection';
import { useWakeLock } from './hooks/useWakeLock';
import { useLanguage } from './i18n/LanguageContext';
import { NavTab, NavTarget } from './types/sim';

export default function App() {
  const { lang, setLang, tr } = useLanguage();
  const [activeTab, setActiveTab] = useState<NavTab>('pfd');
  const [nightMode, setNightMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tbm850_night_mode') === '1';
    } catch {
      return false;
    }
  });

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPortrait, setIsPortrait] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(orientation: portrait)').matches;
  });
  const [portraitHintDismissed, setPortraitHintDismissed] = useState(false);

  const canFullscreen =
    typeof document !== 'undefined' &&
    Boolean(document.fullscreenEnabled || document.documentElement?.requestFullscreen);

  const lockLandscapeOrientation = () => {
    try {
      const orientation = window.screen?.orientation as
        | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
        | undefined;
      if (orientation && typeof orientation.lock === 'function') {
        orientation.lock('landscape').catch(() => {});
      }
    } catch {
      // Ignore browsers that block orientation lock outside fullscreen/PWA
    }
  };

  const unlockOrientation = () => {
    try {
      if (window.matchMedia?.('(display-mode: standalone)').matches) return;
      const orientation = window.screen?.orientation;
      if (orientation && typeof orientation.unlock === 'function') {
        orientation.unlock();
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem('tbm850_night_mode', nightMode ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [nightMode]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    if (window.matchMedia('(display-mode: standalone)').matches) {
      lockLandscapeOrientation();
    }
    const mq = window.matchMedia('(orientation: portrait)');
    const onOrientChange = () => setIsPortrait(mq.matches);
    onOrientChange();
    mq.addEventListener?.('change', onOrientChange);
    return () => mq.removeEventListener?.('change', onOrientChange);
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (fs) {
        lockLandscapeOrientation();
      } else {
        unlockOrientation();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      unlockOrientation();
    } else if (document.documentElement?.requestFullscreen) {
      try {
        await document.documentElement.requestFullscreen();
        lockLandscapeOrientation();
      } catch {
        // ignore fullscreen rejection
      }
    }
  };

  const {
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
    lastCommandLabel,
    connectWebSocket,
    disconnectWebSocket,
    switchToDemo,
    pingBridge,
    sendCommand,
  } = useSimConnection(lang);

  const { isActive: wakeLockActive, isSupported: wakeLockSupported } = useWakeLock(
    config.wakeLockEnabled
  );

  // Interaction-priority snapshot for the heavy PFD SVG on the PFD tab:
  // Buttons and rotary encoders on AutopilotPanel always receive instant `telemetry`,
  // while PrimaryFlightStrip temporarily defers/throttles redraws during taps/drags
  // and immediately catches up right after interaction ends (with zero extra renders when idle).
  const pfdSnapshotRef = useRef(telemetry);
  const [, setPfdFlushTick] = useState(0);
  const latestTelemetryRef = useRef(telemetry);
  latestTelemetryRef.current = telemetry;
  const pfdDeferUntilRef = useRef(0);
  const pfdRotaryHoldRef = useRef(false);
  const pfdLastCommitAtRef = useRef(0);
  const pfdCatchupTimerRef = useRef<number | null>(null);

  const flushPfdTelemetry = useCallback(() => {
    if (pfdCatchupTimerRef.current !== null) {
      window.clearTimeout(pfdCatchupTimerRef.current);
      pfdCatchupTimerRef.current = null;
    }
    pfdLastCommitAtRef.current = performance.now();
    if (pfdSnapshotRef.current !== latestTelemetryRef.current) {
      pfdSnapshotRef.current = latestTelemetryRef.current;
      setPfdFlushTick((t) => t + 1);
    }
  }, []);

  const schedulePfdCatchup = useCallback((delayMs: number) => {
    if (pfdCatchupTimerRef.current !== null) return;
    pfdCatchupTimerRef.current = window.setTimeout(() => {
      pfdCatchupTimerRef.current = null;
      const nowPerf = performance.now();
      if (!pfdRotaryHoldRef.current && nowPerf < pfdDeferUntilRef.current) {
        schedulePfdCatchup(Math.max(20, pfdDeferUntilRef.current - nowPerf + 10));
        return;
      }
      pfdLastCommitAtRef.current = nowPerf;
      if (pfdSnapshotRef.current !== latestTelemetryRef.current) {
        pfdSnapshotRef.current = latestTelemetryRef.current;
        setPfdFlushTick((t) => t + 1);
      }
    }, delayMs);
  }, []);

  const boostPfdPriority = useCallback(
    (durationMs = 280) => {
      pfdDeferUntilRef.current = Math.max(pfdDeferUntilRef.current, performance.now() + durationMs);
      schedulePfdCatchup(durationMs + 10);
    },
    [schedulePfdCatchup],
  );

  useEffect(() => {
    const onRotaryHold = (ev: Event) => {
      const detail = (ev as CustomEvent<{ active?: boolean }>).detail;
      pfdRotaryHoldRef.current = Boolean(detail?.active);
    };
    const onFlush = () => {
      pfdRotaryHoldRef.current = false;
      pfdDeferUntilRef.current = 0;
      flushPfdTelemetry();
    };
    window.addEventListener('arc:rotary-hold', onRotaryHold);
    window.addEventListener('arc:flush-coalesced', onFlush);
    return () => {
      window.removeEventListener('arc:rotary-hold', onRotaryHold);
      window.removeEventListener('arc:flush-coalesced', onFlush);
      if (pfdCatchupTimerRef.current !== null) {
        window.clearTimeout(pfdCatchupTimerRef.current);
        pfdCatchupTimerRef.current = null;
      }
    };
  }, [flushPfdTelemetry]);

  const nowPerfForPfd = typeof performance !== 'undefined' ? performance.now() : 0;
  const isPfdDeferring =
    activeTab === 'pfd' &&
    (pfdRotaryHoldRef.current
      ? nowPerfForPfd - pfdLastCommitAtRef.current < 240
      : nowPerfForPfd < pfdDeferUntilRef.current);

  if (activeTab === 'pfd' && !isPfdDeferring && pfdSnapshotRef.current !== telemetry) {
    pfdSnapshotRef.current = telemetry;
  }
  const pfdTelemetry = pfdSnapshotRef.current;

  useEffect(() => {
    if (activeTab !== 'pfd') return;
    if (pfdSnapshotRef.current === telemetry) {
      pfdLastCommitAtRef.current = performance.now();
      return;
    }
    const nowPerf = performance.now();
    if (pfdRotaryHoldRef.current) {
      const remaining = Math.max(20, 240 - (nowPerf - pfdLastCommitAtRef.current));
      schedulePfdCatchup(remaining);
    } else if (nowPerf < pfdDeferUntilRef.current) {
      schedulePfdCatchup(Math.max(20, pfdDeferUntilRef.current - nowPerf + 10));
    } else {
      flushPfdTelemetry();
    }
  }, [activeTab, flushPfdTelemetry, schedulePfdCatchup, telemetry]);

  const connectionLabel =
    mode === 'websocket'
      ? status === 'connected'
        ? `${tr('PC Connecté', 'PC Connected')}${latencyMs !== null ? ` · ${latencyMs}ms` : ''}`
        : status === 'connecting'
          ? tr('Connexion...', 'Connecting...')
          : tr('PC Déconnecté', 'PC Disconnected')
      : tr('Démo TBM 850', 'TBM 850 Demo');

  const connectionDotColor =
    mode === 'websocket'
      ? status === 'connected'
        ? 'bg-emerald-400'
        : status === 'connecting'
          ? 'bg-amber-400'
          : 'bg-red-400'
      : 'bg-sky-400';

  const cockpitNavItems: { id: NavTab; label: string; shortLabel?: string; icon: typeof Compass }[] = [
    { id: 'pfd', label: 'PFD / AP', shortLabel: 'PFD', icon: Compass },
    { id: 'monitoring', label: 'Monitoring', shortLabel: 'Monitor', icon: MonitorCog },
    { id: 'comnav', label: 'Radio', icon: Radio },
    { id: 'systems', label: tr('Pressu', 'Press'), icon: SlidersHorizontal },
    { id: 'switch', label: 'Switch', icon: ToggleRight },
  ];

  const installNavItem: { id: NavTab; label: string; shortLabel?: string; icon: typeof Compass } = {
    id: 'connect',
    label: 'Install',
    icon: Wifi,
  };

  const mobileNavItems = [...cockpitNavItems, installNavItem];

  const handleNavigateTarget = (target: NavTarget) => {
    setActiveTab(target.tab);
  };

  const showAlertBanner =
    (telemetry.warnings.masterWarning || telemetry.warnings.masterCaution) &&
    activeTab !== 'pfd' && activeTab !== 'monitoring';

  const isFullHeightTab =
    activeTab === 'pfd' || activeTab === 'monitoring' || activeTab === 'comnav';
  return (
    <div
      className={`${
        isFullHeightTab ? 'min-h-screen md:min-h-0 md:h-dvh md:overflow-hidden' : 'min-h-screen'
      } bg-transparent text-slate-100 flex flex-col`}
    >
      {/* Compact Mobile Top Bar (44px) & Clean 3-Zone Desktop Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0C0F14]/90 backdrop-blur-md pt-safe">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-11 lg:h-12 flex items-center justify-between gap-2 sm:gap-3 lg:gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('pfd')}
            aria-label="Android Remote Cockpit — BLKSQ TBM 850"
            className="flex flex-col sm:flex-row sm:items-baseline whitespace-nowrap shrink-0 text-left leading-none cursor-pointer group"
          >
            <span className="font-display inline-flex items-baseline leading-none">
              <span className="text-[20px] sm:text-[22px] lg:text-[24px] font-bold tracking-tight text-amber-400">
                A
              </span>
              <span className="text-[8px] sm:text-[8.5px] font-medium lowercase tracking-[0.02em] text-slate-400 mr-1 sm:mr-1.5">
                ndroid
              </span>
              <span className="text-[20px] sm:text-[22px] lg:text-[24px] font-bold tracking-tight text-amber-400">
                R
              </span>
              <span className="text-[8px] sm:text-[8.5px] font-medium lowercase tracking-[0.02em] text-slate-400 mr-1 sm:mr-1.5">
                emote
              </span>
              <span className="text-[20px] sm:text-[22px] lg:text-[24px] font-bold tracking-tight text-amber-400">
                C
              </span>
              <span className="text-[8px] sm:text-[8.5px] font-medium lowercase tracking-[0.02em] text-slate-400">
                ockpit
              </span>
            </span>
            <span className="font-mono-avionics italic text-[8px] sm:text-[9px] lg:text-[10px] font-semibold tracking-wider text-slate-300/90 sm:ml-2 mt-0.5 sm:mt-0 leading-none">
              BLKSQ TBM 850
            </span>
          </button>

          <nav
            aria-label={tr('Navigation cockpit', 'Cockpit navigation')}
            className="hidden md:flex items-center gap-3 lg:gap-4 text-xs lg:text-[13px] font-medium"
          >
            {cockpitNavItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeTab === item.id
                    ? 'border-amber-400 text-slate-100'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
            <span className="h-4 w-px bg-slate-700/80 shrink-0" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setActiveTab(installNavItem.id)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                activeTab === installNavItem.id
                  ? 'border-amber-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              {installNavItem.label}
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              role="group"
              aria-label={tr('Langue de l’interface', 'Interface language')}
              className="inline-flex items-center rounded-lg border border-slate-800 bg-[#151A22] p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setLang('fr')}
                aria-pressed={lang === 'fr'}
                title="Français"
                className={`min-h-[30px] px-1.5 sm:px-2 rounded-md font-mono-avionics text-[10px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  lang === 'fr'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                title="English"
                className={`min-h-[30px] px-1.5 sm:px-2 rounded-md font-mono-avionics text-[10px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  lang === 'en'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                EN
              </button>
            </div>
            {canFullscreen && (
              <button
                type="button"
                aria-pressed={isFullscreen}
                onClick={toggleFullscreen}
                aria-label={
                  isFullscreen
                    ? tr('Quitter le plein écran', 'Exit fullscreen')
                    : tr('Passer en plein écran', 'Enter fullscreen')
                }
                title={
                  isFullscreen
                    ? tr('Quitter le plein écran', 'Exit fullscreen')
                    : tr('Mode Plein Écran tablette', 'Tablet Fullscreen Mode')
                }
                className={`cockpit-key inline-flex items-center justify-center w-9 h-9 rounded-lg border shrink-0 transition-colors cursor-pointer ${
                  isFullscreen
                    ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                    : 'border-slate-800 bg-[#151A22] text-slate-300 hover:border-slate-700'
                }`}
              >
                {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              aria-pressed={nightMode}
              onClick={() => setNightMode((v) => !v)}
              aria-label={
                nightMode
                  ? tr('Désactiver le mode Nuit', 'Disable Night Mode')
                  : tr('Activer le mode Nuit', 'Enable Night Mode')
              }
              title={
                nightMode
                  ? tr('Mode Nuit actif (écran assombri)', 'Night Mode active (dimmed screen)')
                  : tr('Activer le mode Nuit cockpit', 'Enable Cockpit Night Mode')
              }
              className={`cockpit-key inline-flex items-center justify-center w-9 h-9 rounded-lg border shrink-0 transition-colors cursor-pointer ${
                nightMode
                  ? 'border-red-500/70 bg-red-950/60 text-red-300'
                  : 'border-slate-800 bg-[#151A22] text-slate-300 hover:border-slate-700'
              }`}
            >
              {nightMode ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
            </button>
            <div className="hidden lg:block">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab('connect');
              }}
              className="inline-flex items-center gap-2 min-h-[36px] lg:min-h-[40px] px-2.5 sm:px-3 rounded-lg border border-slate-800 bg-[#151A22] text-xs font-mono-avionics text-slate-200 hover:border-slate-700 whitespace-nowrap shrink-0"
            >
              <span className={`w-2 h-2 rounded-full ${connectionDotColor}`} aria-hidden="true" />
              <span>{connectionLabel}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Persistent Master Warning / Caution Alert Banner */}
      {showAlertBanner && (
        <div
          role="alert"
          className={`sticky top-11 lg:top-12 z-20 border-b px-3 py-1 backdrop-blur-md ${
            telemetry.warnings.masterWarning
              ? 'border-red-400/70 bg-red-950/95'
              : 'border-amber-400/70 bg-amber-950/95'
          }`}
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono-avionics text-xs font-bold">
              {telemetry.warnings.masterWarning && (
                <button
                  type="button"
                  onClick={() =>
                    sendCommand({
                      action: 'MASTER_WARNING_RESET',
                      rpn: '0 (>L:var_masterWarningLatching)',
                      label: 'Master Warning Reset',
                    })
                  }
                  className="cockpit-key min-h-[36px] px-3 rounded border border-red-300 bg-red-600 text-white animate-pulse"
                >
                  {tr('MASTER WARN · ACQUITTER', 'MASTER WARN · ACK')}
                </button>
              )}
              {telemetry.warnings.masterCaution && (
                <button
                  type="button"
                  onClick={() =>
                    sendCommand({
                      action: 'MASTER_CAUTION_RESET',
                      rpn: '0 (>L:var_masterCautionLatching)',
                      label: 'Master Caution Reset',
                    })
                  }
                  className="cockpit-key min-h-[36px] px-3 rounded border border-amber-300 bg-amber-500 text-slate-950 animate-pulse"
                >
                  {tr('MASTER CAUT · ACQUITTER', 'MASTER CAUT · ACK')}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => handleNavigateTarget({ tab: 'monitoring', subTab: 'alerts' })}
              className="cockpit-key min-h-[36px] px-3 rounded border border-white/20 bg-black/30 font-mono-avionics text-[10px] font-bold text-slate-100"
            >
              {tr('Voir Monitor', 'Open Monitor')}
            </button>
          </div>
        </div>
      )}

      {/* Compact Portrait Hint Banner on Cockpit Tabs */}
      {isPortrait && !portraitHintDismissed && activeTab !== 'connect' && (
        <div className="border-b border-amber-500/35 bg-amber-500/10 px-3 py-1.5">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 text-[11px] text-amber-100">
            <div className="flex items-center gap-2 min-w-0">
              <RotateCw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="truncate">
                {tr(
                  'Cockpit conçu pour le mode paysage (tournez la tablette ou passez en plein écran).',
                  'Cockpit designed for landscape mode (rotate your tablet or switch to fullscreen).',
                )}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {canFullscreen && !isFullscreen && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="cockpit-key min-h-[28px] px-2 rounded border border-amber-400/60 bg-amber-500/20 font-mono-avionics text-[10px] font-bold text-amber-200 whitespace-nowrap"
                >
                  {tr('Plein écran', 'Fullscreen')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setPortraitHintDismissed(true)}
                aria-label={tr('Masquer ce rappel', 'Dismiss hint')}
                className="inline-flex items-center justify-center w-7 h-7 rounded text-amber-200/80 hover:text-amber-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Responsive Content */}
      <main
        className={`flex-1 max-w-[1440px] w-full mx-auto px-1.5 sm:px-2 pt-2 pb-18 ${
          isFullHeightTab
            ? 'md:py-1.5 md:min-h-0 md:flex md:flex-col md:overflow-hidden'
            : 'md:py-2'
        }`}
      >
        <div
          className={
            isFullHeightTab
              ? 'flex flex-col gap-1.5 md:flex-1 md:min-h-0 max-w-[1440px] w-full mx-auto'
              : 'space-y-2 max-w-[1440px] mx-auto'
          }
        >
          {activeTab === 'pfd' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_136px] lg:grid-cols-[minmax(0,1fr)_144px] gap-1 items-stretch md:flex-1 md:min-h-0">
                <div className="flex flex-col min-w-0 md:min-h-0 md:h-full">
                  <PrimaryFlightStrip
                    telemetry={pfdTelemetry}
                    sendCommand={sendCommand}
                    section="displays"
                    isLiveMode={mode === 'websocket' && status === 'connected'}
                    telemetryPackets={telemetryPackets}
                  />
                </div>
                <div
                  className="flex flex-col min-w-0 md:min-h-0 md:h-full"
                  onPointerDownCapture={() => boostPfdPriority(280)}
                  onClickCapture={() => boostPfdPriority(240)}
                >
                  <AutopilotPanel
                    telemetry={telemetry}
                    sendCommand={sendCommand}
                    section="encoders"
                  />
                </div>
              </div>
              <div
                className="shrink-0"
                onPointerDownCapture={() => boostPfdPriority(280)}
                onClickCapture={() => boostPfdPriority(240)}
              >
                <AutopilotPanel
                  telemetry={telemetry}
                  sendCommand={sendCommand}
                  section="apModule"
                />
              </div>
            </>
          )}
          {activeTab === 'monitoring' && (
            <div className="flex flex-col gap-2 md:flex-1 md:min-h-0">
              <div className="flex flex-col md:flex-[0.95] md:min-h-0">
                <PrimaryFlightStrip
                  telemetry={telemetry}
                  sendCommand={sendCommand}
                  section="alerts"
                  isLiveMode={mode === 'websocket' && status === 'connected'}
                />
              </div>
              <div className="flex flex-col md:flex-[1.2] md:min-h-0">
                <EngineEtmPanel
                  telemetry={telemetry}
                  sendCommand={sendCommand}
                />
              </div>
            </div>
          )}
          {activeTab === 'comnav' && (
            <RadioStackPanel
              telemetry={telemetry}
              sendCommand={sendCommand}
            />
          )}
          {activeTab === 'systems' && (
            <RadiosPanel
              telemetry={telemetry}
              sendCommand={sendCommand}
              initialSubTab="ecs"
              hideSubTabs
            />
          )}
          {activeTab === 'switch' && (
            <SwitchPanel
              telemetry={telemetry}
              sendCommand={sendCommand}
            />
          )}
          {activeTab === 'connect' && (
            <ConnectPCPanel
              config={config}
              updateConfig={updateConfig}
              mode={mode}
              status={status}
              errorMessage={errorMessage}
              latencyMs={latencyMs}
              wasmReady={wasmReady}
              lvarsActive={lvarsActive}
              lvarsCount={lvarsCount}
              telemetryPackets={telemetryPackets}
              telemetry={telemetry}
              wakeLockActive={wakeLockActive}
              wakeLockSupported={wakeLockSupported}
              connectWebSocket={connectWebSocket}
              disconnectWebSocket={disconnectWebSocket}
              switchToDemo={switchToDemo}
              pingBridge={pingBridge}
              sendCommand={sendCommand}
            />
          )}
        </div>
      </main>

      {lastCommandLabel && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 right-4 lg:bottom-6 lg:right-6 z-40 rounded-xl border border-amber-500/40 bg-[#151A22]/95 backdrop-blur-md px-3.5 py-2 text-xs font-mono-avionics text-amber-200 shadow-lg pointer-events-none"
        >
          {lastCommandLabel}
        </div>
      )}

      <OfflineIndicator />

      {/* Mobile Fixed Bottom Thumb-Zone Tab Bar (56px) */}
      <nav
        aria-label={tr('Navigation mobile', 'Mobile navigation')}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-800/90 bg-[#0C0F14]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-6 h-14 items-center">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isInstall = item.id === 'connect';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`cockpit-key min-h-[48px] flex flex-col items-center justify-center gap-0.5 ${
                  isInstall ? 'border-l border-slate-800/80' : ''
                } ${
                  isActive ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={isActive ? 2.2 : 1.8} />
                <span className="text-[8.5px] font-medium tracking-tight whitespace-nowrap">
                  {item.shortLabel ?? item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Local Tablet Night-Vision Dimmer Overlay (non-interactive, no MSFS dimmers) */}
      {nightMode && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[100] pointer-events-none bg-[#220400]/40 mix-blend-multiply backdrop-brightness-75"
        />
      )}
    </div>
  );
}
