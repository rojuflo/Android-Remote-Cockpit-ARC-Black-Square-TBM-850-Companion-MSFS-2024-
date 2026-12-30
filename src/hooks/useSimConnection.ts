import { useCallback, useEffect, useRef, useState } from 'react';
import { trLang, UiLang } from '../i18n/LanguageContext';
import {
  ConnectionConfig,
  ConnectionMode,
  ConnectionStatus,
  SimTelemetry,
} from '../types/sim';

const STORAGE_KEY = 'tbm850_flightdeck_config_v2';

const DEFAULT_CONFIG: ConnectionConfig = {
  host: '192.168.1.50',
  port: 8765,
  useSecureWs: typeof window !== 'undefined' && window.location.protocol === 'https:',
  hapticsEnabled: true,
  wakeLockEnabled: true,
};

function shallowMergeIfChanged<T extends object>(prev: T, incoming?: Partial<T>): T {
  if (!incoming) return prev;
  let changed = false;
  for (const key of Object.keys(incoming) as (keyof T)[]) {
    if (!Object.is(prev[key], incoming[key])) {
      changed = true;
      break;
    }
  }
  return changed ? { ...prev, ...incoming } : prev;
}

function stringArrayEqual(a?: string[], b?: string[]): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

const INITIAL_TELEMETRY: SimTelemetry = {
  aircraftName: 'TBM 850 (Black Square v1.5)',
  ias: 204,
  tas: 288,
  gs: 294,
  altitude: 24000,
  agl: 23400,
  vs: 0,
  heading: 274,
  pitch: 1.5,
  bank: 0,
  slipSkid: 0,
  vacuumInHg: 4.9,
  flapsPos: 0,
  gearDown: false,
  gearTransit: false,
  emergGearDoorOpen: false,
  emergGearBypass: false,
  parkingBrake: false,
  trimPercent: -4,
  oatCelsius: -32,
  windDirDeg: 295,
  windSpeedKts: 18,
  simPaused: false,
  warnings: {
    masterWarning: false,
    masterCaution: false,
    annunciatorDim: false,
    testActive: false,
  },
  efis: {
    efisMaster: true,
    compositeMode: false,
    dmeSource: 0,
    raltMode: 'NORM',
    decisionHeight: 200,
    ehsiArcMode: false,
    ehsiSource: 'GPS',
    cdiValid: true,
    cdiDeviation: 0.12,
    cdiToFrom: 1,
    cdiHasLocalizer: false,
    gsValid: false,
    gsDeviation: 0,
    gsIsGps: false,
    gyroSlave: true,
    gyroCompassPower: true,
    rmiPower: true,
    rnavDrivesHsi: false,
    baroHpa: 1013,
    baroStd: true,
    baroUnitInHg: false,
    altRefBug: 24000,
  },
  autopilot: {
    apTrimsSwitch: 2,
    master: true,
    fd: true,
    yawDamper: true,
    softRide: false,
    halfBank: false,
    hdgHold: false,
    navMode: true,
    aprMode: false,
    bcMode: false,
    altHold: true,
    flcMode: false,
    vsHold: false,
    altArmed: false,
    altAlert: false,
    altCapture: false,
    vsAdjustPull: false,
    targetHdg: 275,
    targetAlt: 24000,
    targetVs: 1500,
    targetIas: 160,
    obi1: 275,
    obi2: 180,
    gpsDesiredTrack: 274,
    activeObi: 1,
  },
  electrical: {
    crashBarUp: true,
    sourceSwitch: 1,
    generatorSwitch: 1,
    essentialBusTieEmer: false,
    essentialBusCoverOpen: false,
    radioMaster: true,
    busVolts: 28.0,
    batteryAmps: 12,
  },
  engine: {
    starter: false,
    ignition: 1,
    conditionLever: 2,
    mode850: true,
    reverseThrust: false,
    torqueFtLbs: 1753,
    torquePercent: 95.4,
    ittCelsius: 785,
    ngPercent: 100.8,
    propRpm: 2000,
    fuelFlowGph: 62.4,
    fuelPressurePsi: 34,
    oilPressurePsi: 108,
    oilTempCelsius: 74,
    auxBoostPump: 2,
    autoFuelSelector: true,
    fuelTank: 'LEFT',
    fuelLeftGal: 112.4,
    fuelRightGal: 110.8,
    etmMode: 0,
    etmPage: 0,
    etmClockRunning: false,
    etmClockSec: 0,
  },
  deice: {
    airframeDeice: false,
    iceLight: false,
    propDeice: false,
    windshieldL: false,
    windshieldR: false,
    pitot1: true,
    pitot2Stall: true,
    inertialSep: false,
  },
  radioStack: {
    com1: { active: '124.850', standby: '118.425' },
    com2: { active: '121.500', standby: '122.800' },
    nav1: { active: '113.200', standby: '110.300' },
    nav2: { active: '114.600', standby: '115.900' },
    adf: { active: '364.0', standby: '412.5' },
    adfAntMode: false,
    adfBfo: false,
    adfTimerMode: 'FLT',
    dmeMode: 1,
    dmeHasNav: true,
    dmeDistanceNm: 14.2,
    dmeSpeedKts: 245,
    dmeTimeMin: 4,
    xpdrCode: '4215',
    xpdrMode: 'ALT',
    xpdrIdent: false,
    kns80Mode: 'VOR',
    kns80DmeHold: false,
    kns80Display: 'FREQ',
    audio: {
      com1Rx: true,
      com2Rx: false,
      com3Rx: false,
      nav1Id: false,
      nav2Id: false,
      adfId: false,
      dmeId: false,
      rnavId: false,
      mkrMute: false,
      mkrHighSens: true,
      com1Volume: 82,
      com2Volume: 76,
      nav1Volume: 48,
      nav2Volume: 45,
      comSpacing833: true,
      gpsCdiMode: 'GPS',
    },
    radar: {
      mode: 1,
      gain: 55,
      tilt: 50,
      alertMode: false,
      verticalProfile: false,
      hold: false,
      mapMode: false,
      rangeNm: 40,
    },
  },
  cabin: {
    oxygenMaster: true,
    passengerOxygen: false,
    pilotOxygenMask: false,
    oxygenPressurePsi: 1720,
    bleedAir: 1,
    airCond: 2,
    fanFlowAuto: true,
    airFlowSelector: 25,
    cabinTempKnob: 11,
    cabinTempC: 21.0,
    cabinTempFahrenheit: false,
    pressurizationGoal: 8000,
    pressurizationRate: 500,
    pressurizationAlt: 7850,
    pressurizationDiffPsi: 5.8,
    cabinClimbRate: 0,
    dumpCoverOpen: false,
    dumpActive: false,
    altStaticPull: false,
    emergRamAirPull: false,
    maskMicCoverOpen: false,
    maskMicActive: false,
  },
  lights: {
    landingL: false,
    landingR: false,
    taxi: false,
    strobe: true,
    pulse: false,
    nav: true,
    wing: false,
    pilotReadingLight: false,
    cabinMasterLight: true,
    cabinAftLeftLight: false,
    baggageLight: false,
    accessLight: false,
  },
  utility: {
    tabletVisible: false,
    pilotYokeHidden: false,
    pilotDoorOpen: false,
    pilotDoorLocked: true,
    aftDoorOpen: false,
    aftDoorLocked: true,
    baggageDoorOpen: false,
    pitotCovers: false,
    engineCovers: false,
    pilotLadder: false,
    aftLadder: false,
    chronoMode: 'CLOCK',
    chronoRunning: false,
    chronoSec: 0,
    chronoShowDate: false,
  },
  flightControls: {
    throttlePct: 68,
    elevatorPos: 0,
    aileronPos: 0,
    rudderPos: 0,
  },
};

const LIVE_NEUTRAL_TELEMETRY: SimTelemetry = {
  ...INITIAL_TELEMETRY,
  aircraftName: 'MSFS 2024 — Black Square TBM 850',
  ias: 0,
  tas: 0,
  gs: 0,
  altitude: 0,
  agl: 0,
  vs: 0,
  heading: 0,
  pitch: 0,
  bank: 0,
  vacuumInHg: 0,
  flapsPos: 0,
  gearDown: true,
  gearTransit: false,
  parkingBrake: false,
  trimPercent: 0,
  oatCelsius: 15,
  windDirDeg: 0,
  windSpeedKts: 0,
  warnings: {
    masterWarning: false,
    masterCaution: false,
    annunciatorDim: false,
    testActive: false,
  },
  efis: {
    ...INITIAL_TELEMETRY.efis,
    efisMaster: false,
    compositeMode: false,
    ehsiArcMode: false,
    rnavDrivesHsi: false,
    baroStd: false,
  },
  autopilot: {
    ...INITIAL_TELEMETRY.autopilot,
    apTrimsSwitch: 0,
    master: false,
    fd: false,
    yawDamper: false,
    softRide: false,
    halfBank: false,
    hdgHold: false,
    navMode: false,
    aprMode: false,
    bcMode: false,
    altHold: false,
    flcMode: false,
    vsHold: false,
    altArmed: false,
    altAlert: false,
    altCapture: false,
    vsAdjustPull: false,
  },
  electrical: {
    crashBarUp: false,
    sourceSwitch: 0,
    generatorSwitch: 0,
    essentialBusTieEmer: false,
    essentialBusCoverOpen: false,
    radioMaster: false,
    busVolts: 0,
    batteryAmps: 0,
  },
  engine: {
    ...INITIAL_TELEMETRY.engine,
    starter: false,
    ignition: 0,
    conditionLever: 0,
    mode850: false,
    reverseThrust: false,
    torqueFtLbs: 0,
    torquePercent: 0,
    ittCelsius: 20,
    ngPercent: 0,
    propRpm: 0,
    fuelFlowGph: 0,
    fuelPressurePsi: 0,
    oilPressurePsi: 0,
    oilTempCelsius: 20,
    auxBoostPump: 0,
    autoFuelSelector: false,
    fuelTank: 'OFF',
    fuelLeftGal: 0,
    fuelRightGal: 0,
  },
  deice: {
    airframeDeice: false,
    iceLight: false,
    propDeice: false,
    windshieldL: false,
    windshieldR: false,
    pitot1: false,
    pitot2Stall: false,
    inertialSep: false,
  },
  radioStack: {
    ...INITIAL_TELEMETRY.radioStack,
    adfAntMode: false,
    adfBfo: false,
    dmeMode: 0,
    xpdrMode: 'OFF',
    xpdrIdent: false,
    kns80DmeHold: false,
    audio: {
      ...INITIAL_TELEMETRY.radioStack.audio,
      com1Rx: false,
      com2Rx: false,
      com3Rx: false,
      nav1Id: false,
      nav2Id: false,
      adfId: false,
      dmeId: false,
      rnavId: false,
      mkrMute: false,
      mkrHighSens: false,
    },
    radar: {
      ...INITIAL_TELEMETRY.radioStack.radar,
      mode: 0,
      alertMode: false,
      verticalProfile: false,
      hold: false,
      mapMode: false,
    },
  },
  cabin: {
    ...INITIAL_TELEMETRY.cabin,
    oxygenMaster: false,
    passengerOxygen: false,
    pilotOxygenMask: false,
    bleedAir: 0,
    airCond: 0,
    fanFlowAuto: false,
    pressurizationAlt: 0,
    pressurizationDiffPsi: 0,
    cabinClimbRate: 0,
    dumpCoverOpen: false,
    dumpActive: false,
    altStaticPull: false,
    emergRamAirPull: false,
    maskMicCoverOpen: false,
    maskMicActive: false,
  },
  lights: {
    landingL: false,
    landingR: false,
    taxi: false,
    strobe: false,
    pulse: false,
    nav: false,
    wing: false,
    pilotReadingLight: false,
    cabinMasterLight: false,
    cabinAftLeftLight: false,
    baggageLight: false,
    accessLight: false,
  },
  utility: {
    ...INITIAL_TELEMETRY.utility,
    tabletVisible: false,
    pilotYokeHidden: false,
    pilotDoorOpen: false,
    pilotDoorLocked: false,
    aftDoorOpen: false,
    aftDoorLocked: false,
    baggageDoorOpen: false,
    pitotCovers: false,
    engineCovers: false,
    pilotLadder: false,
    aftLadder: false,
    chronoRunning: false,
  },
  flightControls: {
    throttlePct: 0,
    elevatorPos: 0,
    aileronPos: 0,
    rudderPos: 0,
  },
};

export interface SendTbmOptions {
  action: string;
  rpn?: string;
  key?: string;
  value?: number | boolean | string;
  label?: string;
  skipOptimistic?: boolean;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function wrapHeading(deg: number) {
  return ((deg % 360) + 360) % 360;
}

function loadConfig(): ConnectionConfig {
  let saved: Partial<ConnectionConfig> = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) saved = JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  const merged = { ...DEFAULT_CONFIG, ...saved };
  if (typeof window !== 'undefined' && (window.location.port === '8765' || window.location.port === '8766')) {
    return {
      ...merged,
      host: window.location.hostname,
      port: Number(window.location.port),
      useSecureWs: window.location.protocol === 'https:',
    };
  }
  return merged;
}

const BARO_UNIT_STORAGE_KEY = 'tbm850_baro_unit_inhg';

function loadBaroUnitInHg(): boolean {
  try {
    return localStorage.getItem(BARO_UNIT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function useSimConnection(lang: UiLang = 'fr') {
  const langRef = useRef<UiLang>(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  const [config, setConfig] = useState<ConnectionConfig>(loadConfig);
  const [mode, setMode] = useState<ConnectionMode>('demo');
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [wasmReady, setWasmReady] = useState<boolean | null>(null);
  const [lvarsActive, setLvarsActive] = useState<boolean | null>(null);
  const [lvarsCount, setLvarsCount] = useState<number | null>(null);
  const [telemetryPackets, setTelemetryPackets] = useState<number>(0);
  const [telemetry, setTelemetry] = useState<SimTelemetry>(() => ({
    ...INITIAL_TELEMETRY,
    efis: {
      ...INITIAL_TELEMETRY.efis,
      baroUnitInHg: loadBaroUnitInHg(),
    },
  }));
  const [lastCommandLabel, setLastCommandLabel] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pingSentAtRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const gearTimerRef = useRef<number | null>(null);
  const identTimerRef = useRef<number | null>(null);
  const testTimerRef = useRef<number | null>(null);
  const baroLockUntilRef = useRef<number>(0);
  const pressGoalLockUntilRef = useRef<number>(0);
  const pressRateLockUntilRef = useRef<number>(0);
  const ehsiLockUntilRef = useRef<number>(0);
  const dmeLockUntilRef = useRef<number>(0);
  const trimLockUntilRef = useRef<number>(0);
  const hdgLockUntilRef = useRef<number>(0);
  const obi1LockUntilRef = useRef<number>(0);
  const obi2LockUntilRef = useRef<number>(0);
  const altLockUntilRef = useRef<number>(0);
  const vsLockUntilRef = useRef<number>(0);
  const iasLockUntilRef = useRef<number>(0);
  const dhLockUntilRef = useRef<number>(0);
  const altRefBugLockUntilRef = useRef<number>(0);
  const cabinTempLockUntilRef = useRef<number>(0);
  const airFlowLockUntilRef = useRef<number>(0);
  const audioVolLockUntilRef = useRef<Record<string, number>>({});
  const etmClockLockUntilRef = useRef<number>(0);
  const lastBridgeEtmClockAtRef = useRef<number>(0);
  const lastLiveTickAtRef = useRef<number>(0);
  const lc2ClockLockUntilRef = useRef<number>(0);
  const lastBridgeLc2ClockAtRef = useRef<number>(0);
  const lastLiveLc2TickAtRef = useRef<number>(0);
  const throttleLockUntilRef = useRef<number>(0);
  const yokeLockUntilRef = useRef<number>(0);
  const rudderLockUntilRef = useRef<number>(0);
  const demoFlightControlsRef = useRef<{
    throttlePct: number;
    elevatorPos: number;
    aileronPos: number;
    rudderPos: number;
  }>({
    throttlePct: 68,
    elevatorPos: 0,
    aileronPos: 0,
    rudderPos: 0,
  });
  const demoFloatRef = useRef<{
    ias: number;
    pressurizationAlt: number;
    ittCelsius: number;
    oilTempCelsius: number;
  }>({
    ias: INITIAL_TELEMETRY.ias,
    pressurizationAlt: INITIAL_TELEMETRY.cabin.pressurizationAlt,
    ittCelsius: INITIAL_TELEMETRY.engine.ittCelsius,
    oilTempCelsius: INITIAL_TELEMETRY.engine.oilTempCelsius,
  });
  const pendingCoalescedRef = useRef<
    Record<string, { rpn: string | null; timer: number | null; lastSentAt: number }>
  >({});
  const rotaryHoldActiveRef = useRef(false);
  const uiPriorityUntilRef = useRef(0);
  const pendingWsTelemetryRef = useRef<any | null>(null);
  const wsFlushTimerRef = useRef<number | null>(null);
  const lastWsApplyAtRef = useRef(0);
  const telemetryPacketsRef = useRef(0);
  const lastPacketsUiFlushAtRef = useRef(0);
  const packetsUiTimerRef = useRef<number | null>(null);
  const applyWsTelemetryRef = useRef<((d: any) => void) | null>(null);

  const scheduleWsTelemetryFlush = useCallback(() => {
    if (wsFlushTimerRef.current !== null) return;
    const nowPerf = performance.now();
    const isPriority = rotaryHoldActiveRef.current || nowPerf < uiPriorityUntilRef.current;
    const minIntervalMs = isPriority ? 280 : 50;
    const elapsed = nowPerf - lastWsApplyAtRef.current;
    const delayMs = Math.max(0, minIntervalMs - elapsed);
    if (delayMs === 0 && pendingWsTelemetryRef.current !== null) {
      const data = pendingWsTelemetryRef.current;
      pendingWsTelemetryRef.current = null;
      lastWsApplyAtRef.current = nowPerf;
      applyWsTelemetryRef.current?.(data);
      return;
    }
    wsFlushTimerRef.current = window.setTimeout(() => {
      wsFlushTimerRef.current = null;
      if (pendingWsTelemetryRef.current !== null) {
        const data = pendingWsTelemetryRef.current;
        pendingWsTelemetryRef.current = null;
        lastWsApplyAtRef.current = performance.now();
        applyWsTelemetryRef.current?.(data);
      }
    }, delayMs);
  }, []);

  const bumpCoalescedLock = useCallback((coalesceKey: string) => {
    const now = Date.now();
    if (coalesceKey === 'ALT_SET') altLockUntilRef.current = Math.max(altLockUntilRef.current, now + 2000);
    else if (coalesceKey === 'VS_SET') vsLockUntilRef.current = Math.max(vsLockUntilRef.current, now + 1500);
    else if (coalesceKey === 'HDG_SET') hdgLockUntilRef.current = Math.max(hdgLockUntilRef.current, now + 1500);
    else if (coalesceKey === 'OBI1_SET') obi1LockUntilRef.current = Math.max(obi1LockUntilRef.current, now + 1500);
    else if (coalesceKey === 'OBI2_SET') obi2LockUntilRef.current = Math.max(obi2LockUntilRef.current, now + 1500);
    else if (coalesceKey === 'BARO_SET') baroLockUntilRef.current = Math.max(baroLockUntilRef.current, now + 1500);
    else if (coalesceKey === 'ALT_REF_BUG') altRefBugLockUntilRef.current = Math.max(altRefBugLockUntilRef.current, now + 1500);
  }, []);

  const flushCoalescedKey = useCallback(
    (coalesceKey: string) => {
      const entry = pendingCoalescedRef.current[coalesceKey];
      if (!entry) return;
      if (entry.timer !== null) {
        window.clearTimeout(entry.timer);
        entry.timer = null;
      }
      if (entry.rpn) {
        const payload = entry.rpn;
        entry.rpn = null;
        entry.lastSentAt = Date.now();
        bumpCoalescedLock(coalesceKey);
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'rpn', rpn: payload }));
        }
      }
    },
    [bumpCoalescedLock],
  );

  const cancelCoalescedKey = useCallback((coalesceKey: string) => {
    const entry = pendingCoalescedRef.current[coalesceKey];
    if (!entry) return;
    if (entry.timer !== null) {
      window.clearTimeout(entry.timer);
      entry.timer = null;
    }
    entry.rpn = null;
  }, []);

  useEffect(() => {
    const onRotaryHold = (ev: Event) => {
      const detail = (ev as CustomEvent<{ active?: boolean }>).detail;
      const active = Boolean(detail?.active);
      rotaryHoldActiveRef.current = active;
      if (active) {
        uiPriorityUntilRef.current = Math.max(uiPriorityUntilRef.current, performance.now() + 450);
      }
    };
    const onFlushAll = () => {
      rotaryHoldActiveRef.current = false;
      uiPriorityUntilRef.current = 0;
      Object.keys(pendingCoalescedRef.current).forEach((k) => flushCoalescedKey(k));
      if (wsFlushTimerRef.current !== null) {
        window.clearTimeout(wsFlushTimerRef.current);
        wsFlushTimerRef.current = null;
      }
      if (pendingWsTelemetryRef.current !== null) {
        const data = pendingWsTelemetryRef.current;
        pendingWsTelemetryRef.current = null;
        lastWsApplyAtRef.current = performance.now();
        applyWsTelemetryRef.current?.(data);
      }
    };
    window.addEventListener('arc:rotary-hold', onRotaryHold);
    window.addEventListener('arc:flush-coalesced', onFlushAll);
    return () => {
      window.removeEventListener('arc:rotary-hold', onRotaryHold);
      window.removeEventListener('arc:flush-coalesced', onFlushAll);
      Object.values(pendingCoalescedRef.current).forEach((entry) => {
        if (entry.timer !== null) window.clearTimeout(entry.timer);
      });
      if (wsFlushTimerRef.current !== null) {
        window.clearTimeout(wsFlushTimerRef.current);
        wsFlushTimerRef.current = null;
      }
      if (packetsUiTimerRef.current !== null) {
        window.clearTimeout(packetsUiTimerRef.current);
        packetsUiTimerRef.current = null;
      }
    };
  }, [flushCoalescedKey]);

  const updateConfig = useCallback((patch: Partial<ConnectionConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const flashLabel = useCallback((label: string) => {
    setLastCommandLabel(label);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setLastCommandLabel(null), 1800);
  }, []);

  const triggerHaptic = useCallback(
    (durationMs = 14) => {
      if (config.hapticsEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(durationMs);
        } catch {
          // ignore vibration restrictions
        }
      }
    },
    [config.hapticsEnabled]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (gearTimerRef.current) window.clearTimeout(gearTimerRef.current);
      if (identTimerRef.current) window.clearTimeout(identTimerRef.current);
      if (testTimerRef.current) window.clearTimeout(testTimerRef.current);
    };
  }, []);

  // Realistic TBM 850 v1.5 demo physics loop (10 Hz smooth integration)
  useEffect(() => {
    if (mode !== 'demo') return;
    const interval = window.setInterval(() => {
      setTelemetry((prev) => {
        const ap = prev.autopilot;
        const fc = demoFlightControlsRef.current;
        const phys = demoFloatRef.current;

        // Resync float accumulators if external state deviated by >= 1 unit
        if (Math.abs(Math.round(phys.ias) - prev.ias) >= 1) phys.ias = prev.ias;
        if (Math.abs(Math.round(phys.pressurizationAlt) - prev.cabin.pressurizationAlt) >= 1) {
          phys.pressurizationAlt = prev.cabin.pressurizationAlt;
        }
        if (Math.abs(Math.round(phys.ittCelsius) - prev.engine.ittCelsius) >= 1) {
          phys.ittCelsius = prev.engine.ittCelsius;
        }
        if (Math.abs(Math.round(phys.oilTempCelsius) - prev.engine.oilTempCelsius) >= 1) {
          phys.oilTempCelsius = prev.engine.oilTempCelsius;
        }

        // Moving the 2D yoke beyond 15% overpowers AP servos (like manual trim)
        const manualYokeInput =
          Math.abs(fc.aileronPos) > 0.15 || Math.abs(fc.elevatorPos) > 0.15;
        const nextApMaster = manualYokeInput ? false : ap.master;
        const apEngaged = ap.apTrimsSwitch === 2 && nextApMaster;

        let nextHeading = prev.heading;
        let nextBank = prev.bank;
        let nextAlt = prev.altitude;
        let nextVs = prev.vs;
        let nextIas = phys.ias;
        let nextPitch = prev.pitch;
        let nextSlipSkid = prev.slipSkid ?? 0;

        if (apEngaged && ap.hdgHold) {
          let diff = ap.targetHdg - prev.heading;
          if (diff > 180) diff -= 360;
          if (diff < -180) diff += 360;
          const maxBank = ap.halfBank ? 12 : 25;
          nextBank = clamp(diff * 1.1, -maxBank, maxBank);
          nextHeading = wrapHeading(prev.heading + clamp(diff, -3.0, 3.0) * 0.1);
        } else if (Math.abs(fc.aileronPos) > 0.005 || Math.abs(fc.rudderPos) > 0.005) {
          nextBank = clamp(prev.bank + fc.aileronPos * 2.4, -55, 55);
          const turnRate = Math.sin((nextBank * Math.PI) / 180) * 0.72 + fc.rudderPos * 0.32;
          nextHeading = wrapHeading(prev.heading + turnRate);
          nextSlipSkid = clamp(fc.rudderPos * 0.85, -1, 1);
        } else {
          nextBank = prev.bank * 0.94;
          if (Math.abs(nextBank) > 0.3) {
            nextHeading = wrapHeading(prev.heading + Math.sin((nextBank * Math.PI) / 180) * 0.55);
          }
          nextSlipSkid = nextSlipSkid * 0.9;
        }

        const altDiff = ap.targetAlt - prev.altitude;
        let altArmed = ap.altArmed;
        let altAlert = Math.abs(altDiff) >= 200 && Math.abs(altDiff) <= 1000 && !ap.altHold;
        let altCapture = Math.abs(altDiff) < 200 && Math.abs(altDiff) > 25 && (ap.vsHold || ap.flcMode);

        if (apEngaged && ap.altHold) {
          nextVs = clamp(altDiff * 3, -600, 600);
          nextAlt = prev.altitude + nextVs / 600;
          altCapture = false;
          altAlert = false;
        } else if (apEngaged && ap.vsHold) {
          nextVs = ap.targetVs;
          nextAlt = Math.max(0, prev.altitude + nextVs / 600);
          if (Math.abs(altDiff) < 60 && altArmed) {
            nextAlt = ap.targetAlt;
            nextVs = 0;
            altArmed = false;
          }
        } else if (apEngaged && ap.flcMode) {
          nextVs = altDiff > 0 ? clamp((nextIas - ap.targetIas) * 45 + 900, 200, 2200) : -1400;
          nextAlt = Math.max(0, prev.altitude + nextVs / 600);
        } else if (Math.abs(fc.elevatorPos) > 0.005) {
          nextPitch = clamp(prev.pitch + fc.elevatorPos * 0.95, -24, 24);
          nextVs = clamp(Math.round(nextPitch * 320 + (prev.trimPercent || 0) * 12), -3500, 3500);
          nextAlt = Math.max(0, prev.altitude + nextVs / 600);
        } else {
          const trimBiasVs = (prev.trimPercent || 0) * 10;
          nextVs = prev.vs * 0.92 + trimBiasVs * 0.08;
          nextAlt = Math.max(0, prev.altitude + nextVs / 600);
        }

        const hasEnginePower =
          prev.electrical.crashBarUp &&
          prev.engine.conditionLever > 0 &&
          prev.engine.fuelTank !== 'OFF' &&
          prev.engine.fuelLeftGal + prev.engine.fuelRightGal > 0;

        const throttleFrac = clamp(fc.throttlePct / 100, 0, 1);
        const manualIasTarget =
          fc.throttlePct <= 1 ? 45 : 70 + throttleFrac * (prev.engine.mode850 ? 196 : 172);
        const targetIas = !hasEnginePower
          ? 0
          : prev.parkingBrake
            ? 0
            : prev.engine.reverseThrust
              ? 35
              : prev.flapsPos === 2
                ? Math.min(115, manualIasTarget)
                : prev.flapsPos === 1
                  ? Math.min(165, manualIasTarget)
                  : apEngaged && ap.flcMode
                    ? ap.targetIas
                    : manualIasTarget;

        nextIas = clamp(phys.ias + (targetIas - phys.ias) * 0.045, 0, 266);
        phys.ias = nextIas;
        if (apEngaged || Math.abs(fc.elevatorPos) <= 0.005) {
          nextPitch = clamp(nextVs / 400 + 1.1, -18, 20);
        }

        // PT6A-66D Engine model (scaled to 10 Hz tick)
        const idleFactor = prev.engine.conditionLever === 2 ? 1.0 : prev.engine.conditionLever === 1 ? 0.55 : 0;
        const tqTargetPct = !hasEnginePower
          ? 0
          : prev.engine.reverseThrust
            ? 28
            : (12 + throttleFrac * (prev.engine.mode850 ? 105 : 88)) * idleFactor;
        const torquePercent = clamp(prev.engine.torquePercent + (tqTargetPct - prev.engine.torquePercent) * 0.075, 0, 125);
        const torqueFtLbs = Math.round(torquePercent * 18.38);
        const ngPercent = hasEnginePower
          ? clamp(prev.engine.ngPercent + ((prev.engine.conditionLever === 2 ? 100.8 : 66.5) - prev.engine.ngPercent) * 0.06, 0, 104.5)
          : prev.engine.starter
            ? clamp(prev.engine.ngPercent + 0.9, 0, 18)
            : Math.max(0, prev.engine.ngPercent - 1.1);
        const ittTarget = !hasEnginePower
          ? 24
          : 440 + torquePercent * 3.6 + (prev.deice.inertialSep ? 22 : 0) - (prev.engine.mode850 ? 0 : 10);
        const nextIttFloat = phys.ittCelsius + (ittTarget - phys.ittCelsius) * 0.06;
        phys.ittCelsius = nextIttFloat;
        const ittCelsius = Math.round(nextIttFloat);
        const propRpm = hasEnginePower ? Math.round(prev.engine.conditionLever === 2 ? 2000 : 1150) : 0;
        const fuelFlowGph = hasEnginePower ? Number((14 + torquePercent * 0.51).toFixed(1)) : 0;
        const fuelPressurePsi = hasEnginePower || prev.engine.auxBoostPump > 0 ? 34 : 0;
        const oilPressurePsi = hasEnginePower ? Math.round(78 + (ngPercent / 100) * 32) : 0;
        const nextOilTempFloat = hasEnginePower
          ? phys.oilTempCelsius + (76 - phys.oilTempCelsius) * 0.025
          : Math.max(18, phys.oilTempCelsius - 0.05);
        phys.oilTempCelsius = nextOilTempFloat;
        const oilTempCelsius = Math.round(nextOilTempFloat);

        // Electrical model
        const hasSource = prev.electrical.crashBarUp && prev.electrical.sourceSwitch > 0;
        const genOnline = hasSource && hasEnginePower && prev.electrical.generatorSwitch > 0;
        const gpuOnline = prev.electrical.crashBarUp && prev.electrical.sourceSwitch === 2;
        const targetVolts = gpuOnline ? 28.4 : genOnline ? 28.0 : hasSource ? 24.4 : 0;
        const busVolts = Number((prev.electrical.busVolts + (targetVolts - prev.electrical.busVolts) * 0.12).toFixed(1));
        const batteryAmps = genOnline || gpuOnline ? Math.round(8 + (prev.deice.pitot1 ? 6 : 0) + (prev.deice.pitot2Stall ? 6 : 0) + (prev.deice.windshieldL ? 8 : 0)) : hasSource ? -28 : 0;

        // Cabin pressurization & temp
        const cabinTempTarget = ((60 + prev.cabin.cabinTempKnob - 32) * 5) / 9;
        const cabinTempC = Number((prev.cabin.cabinTempC + (cabinTempTarget - prev.cabin.cabinTempC) * 0.025).toFixed(1));
        const bleedActive = hasEnginePower && prev.cabin.bleedAir > 0 && !prev.cabin.dumpActive;
        const targetCabAlt = bleedActive ? prev.cabin.pressurizationGoal : nextAlt;
        const cabDiff = targetCabAlt - phys.pressurizationAlt;
        const cabRate = Math.round(clamp(cabDiff * 2.5, -prev.cabin.pressurizationRate, prev.cabin.pressurizationRate));
        const pressurizationAlt = Math.max(0, phys.pressurizationAlt + cabRate / 600);
        phys.pressurizationAlt = pressurizationAlt;
        const pressurizationDiffPsi = bleedActive
          ? Number(clamp(((nextAlt - pressurizationAlt) / 2800), 0, 6.2).toFixed(1))
          : 0.0;

        // Fuel burn (tiny in demo)
        const burnPerTick = fuelFlowGph / (3600 * 10);
        const fuelLeftGal =
          prev.engine.fuelTank === 'LEFT'
            ? Math.max(0, Number((prev.engine.fuelLeftGal - burnPerTick).toFixed(2)))
            : prev.engine.fuelLeftGal;
        const fuelRightGal =
          prev.engine.fuelTank === 'RIGHT'
            ? Math.max(0, Number((prev.engine.fuelRightGal - burnPerTick).toFixed(2)))
            : prev.engine.fuelRightGal;

        const tas = Math.round(nextIas * (1 + nextAlt / 58000));

        // Master Warning / Caution logic
        const autoWarning =
          ittCelsius > 850 ||
          torquePercent > 121.4 ||
          (prev.cabin.pressurizationDiffPsi > 6.25 && !prev.cabin.dumpActive) ||
          prev.utility.pilotDoorOpen ||
          prev.utility.aftDoorOpen ||
          (prev.parkingBrake && nextIas > 20);
        const autoCaution =
          busVolts < 23.5 ||
          prev.deice.inertialSep ||
          prev.engine.fuelLeftGal < 9.5 ||
          prev.engine.fuelRightGal < 9.5 ||
          !genOnline;

        return {
          ...prev,
          ias: Math.round(nextIas),
          tas,
          gs: Math.round(tas * 1.02),
          altitude: Number(nextAlt.toFixed(2)),
          agl: Math.max(0, Math.round(nextAlt - 600)),
          vs: Math.round(nextVs),
          heading: Number(wrapHeading(nextHeading).toFixed(2)),
          pitch: Number(nextPitch.toFixed(1)),
          bank: Number(nextBank.toFixed(1)),
          slipSkid: Number(nextSlipSkid.toFixed(2)),
          vacuumInHg: hasEnginePower ? 4.9 : 0.2,
          warnings: {
            ...prev.warnings,
            masterWarning: prev.warnings.masterWarning || autoWarning,
            masterCaution: prev.warnings.masterCaution || autoCaution,
          },
          autopilot: {
            ...ap,
            master: nextApMaster,
            altArmed,
            altAlert,
            altCapture,
          },
          electrical: {
            ...prev.electrical,
            busVolts,
            batteryAmps,
          },
          engine: {
            ...prev.engine,
            torqueFtLbs,
            torquePercent: Number(torquePercent.toFixed(1)),
            ittCelsius,
            ngPercent: Number(ngPercent.toFixed(1)),
            propRpm,
            fuelFlowGph,
            fuelPressurePsi,
            oilPressurePsi,
            oilTempCelsius,
            fuelLeftGal,
            fuelRightGal,
            etmClockSec: prev.engine.etmClockRunning
              ? Number((prev.engine.etmClockSec + 0.1).toFixed(1))
              : prev.engine.etmClockSec,
          },
          cabin: {
            ...prev.cabin,
            cabinTempC,
            pressurizationAlt: Math.round(pressurizationAlt),
            pressurizationDiffPsi,
            cabinClimbRate: cabRate,
          },
          utility: prev.utility.chronoRunning
            ? {
                ...prev.utility,
                chronoSec: Number((prev.utility.chronoSec + 0.1).toFixed(1)),
              }
            : prev.utility,
          flightControls: { ...fc },
        };
      });
    }, 100);
    return () => window.clearInterval(interval);
  }, [mode]);

  // Real-time fallback stopwatch ticker in WebSocket mode when connected to an older bridge
  // that does not broadcast engine.etmClockSec back from the simulator.
  useEffect(() => {
    if (mode !== 'websocket' || !telemetry.engine.etmClockRunning) {
      lastLiveTickAtRef.current = 0;
      return;
    }
    lastLiveTickAtRef.current = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const dtSec = Math.max(0, (now - (lastLiveTickAtRef.current || now)) / 1000);
      lastLiveTickAtRef.current = now;
      if (now - lastBridgeEtmClockAtRef.current < 1200) return;
      setTelemetry((prev) => {
        if (!prev.engine.etmClockRunning) return prev;
        return {
          ...prev,
          engine: {
            ...prev.engine,
            etmClockSec: Number((prev.engine.etmClockSec + dtSec).toFixed(1)),
          },
        };
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [mode, telemetry.engine.etmClockRunning]);

  // Real-time fallback LC-2 chronometer ticker in WebSocket mode when connected to an older bridge
  // that does not broadcast utility.chronoSec back from the PC bridge.
  useEffect(() => {
    if (mode !== 'websocket' || !telemetry.utility.chronoRunning) {
      lastLiveLc2TickAtRef.current = 0;
      return;
    }
    lastLiveLc2TickAtRef.current = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const dtSec = Math.max(0, (now - (lastLiveLc2TickAtRef.current || now)) / 1000);
      lastLiveLc2TickAtRef.current = now;
      if (now - lastBridgeLc2ClockAtRef.current < 1200) return;
      setTelemetry((prev) => {
        if (!prev.utility.chronoRunning) return prev;
        return {
          ...prev,
          utility: {
            ...prev.utility,
            chronoSec: Number((prev.utility.chronoSec + dtSec).toFixed(1)),
          },
        };
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [mode, telemetry.utility.chronoRunning]);

  const disconnectWebSocket = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (wsFlushTimerRef.current !== null) {
      window.clearTimeout(wsFlushTimerRef.current);
      wsFlushTimerRef.current = null;
    }
    pendingWsTelemetryRef.current = null;
    if (packetsUiTimerRef.current !== null) {
      window.clearTimeout(packetsUiTimerRef.current);
      packetsUiTimerRef.current = null;
    }
    telemetryPacketsRef.current = 0;
    lastPacketsUiFlushAtRef.current = 0;
    setStatus('disconnected');
    setLatencyMs(null);
    setWasmReady(null);
    setLvarsActive(null);
    setLvarsCount(null);
    setTelemetryPackets(0);
  }, []);

  const connectWebSocket = useCallback(() => {
    disconnectWebSocket();
    setErrorMessage(null);
    const protocol = config.useSecureWs ? 'wss' : 'ws';
    const url = `${protocol}://${config.host.trim()}:${config.port}`;

    if (window.location.protocol === 'https:' && !config.useSecureWs) {
      setMode('websocket');
      setStatus('error');
      const host = config.host.trim();
      setErrorMessage(
        trLang(
          langRef.current,
          `Connexion ws:// bloquée depuis une page HTTPS (même installée en PWA). Activez le mode WSS ci-dessus, téléchargez le nouveau tbm850_bridge.py et validez une fois https://${host}:${config.port} sur la tablette.`,
          `ws:// connection blocked from an HTTPS page (even when installed as a PWA). Enable WSS mode above, download the updated tbm850_bridge.py, and accept https://${host}:${config.port} once on the tablet.`
        )
      );
      return;
    }

    setMode('websocket');
    setStatus('connecting');

    try {
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setStatus('connected');
        setErrorMessage(null);
        setTelemetry((prev) => ({
          ...LIVE_NEUTRAL_TELEMETRY,
          efis: {
            ...LIVE_NEUTRAL_TELEMETRY.efis,
            baroUnitInHg: prev.efis.baroUnitInHg,
          },
        }));
        flashLabel(trLang(langRef.current, 'Pont TBM 850 connecté', 'TBM 850 Bridge connected'));
        pingSentAtRef.current = performance.now();
        ws.send(JSON.stringify({ type: 'ping' }));
        ws.send(JSON.stringify({ type: 'get_telemetry' }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'pong') {
            if (pingSentAtRef.current !== null) {
              setLatencyMs(Math.round(performance.now() - pingSentAtRef.current));
              pingSentAtRef.current = null;
            }
            if (typeof msg.wasmReady === 'boolean') {
              setWasmReady(msg.wasmReady);
            }
            if (typeof msg.lvarsActive === 'boolean') {
              setLvarsActive(msg.lvarsActive);
            }
            if (typeof msg.lvarsCount === 'number') {
              setLvarsCount(msg.lvarsCount);
            }
            return;
          }
          if (msg.type === 'telemetry' && msg.data) {
            if (typeof msg.wasmReady === 'boolean') {
              setWasmReady(msg.wasmReady);
            }
            if (typeof msg.lvarsActive === 'boolean') {
              setLvarsActive(msg.lvarsActive);
            }
            if (typeof msg.lvarsCount === 'number') {
              setLvarsCount(msg.lvarsCount);
            }
            telemetryPacketsRef.current += 1;
            const nowPerf = performance.now();
            if (
              telemetryPacketsRef.current === 1 ||
              nowPerf - lastPacketsUiFlushAtRef.current >= 500
            ) {
              lastPacketsUiFlushAtRef.current = nowPerf;
              setTelemetryPackets(telemetryPacketsRef.current);
            } else if (packetsUiTimerRef.current === null) {
              packetsUiTimerRef.current = window.setTimeout(() => {
                packetsUiTimerRef.current = null;
                lastPacketsUiFlushAtRef.current = performance.now();
                setTelemetryPackets(telemetryPacketsRef.current);
              }, 500);
            }
            const applyData = (d: any) => {
              const nowMs = Date.now();
              setTelemetry((prev) => {
              const incomingTrim =
                nowMs < trimLockUntilRef.current ? undefined : d.trimPercent;
              const incomingEfis = { ...(d.efis || {}) };
              if (nowMs < baroLockUntilRef.current) {
                delete incomingEfis.baroHpa;
                delete incomingEfis.baroStd;
              }
              if (nowMs < ehsiLockUntilRef.current) {
                delete incomingEfis.ehsiSource;
              } else if (incomingEfis.ehsiSource) {
                incomingEfis.ehsiSource =
                  incomingEfis.ehsiSource === 'VOR1'
                    ? 'NAV1'
                    : incomingEfis.ehsiSource === 'VOR2'
                      ? 'NAV2'
                      : incomingEfis.ehsiSource;
              }
              if (nowMs < dhLockUntilRef.current) {
                delete incomingEfis.decisionHeight;
              }
              if (nowMs < altRefBugLockUntilRef.current) {
                delete incomingEfis.altRefBug;
              }
              if (nowMs < dmeLockUntilRef.current) {
                delete incomingEfis.dmeSource;
              }
              const incomingAp = { ...(d.autopilot || {}) };
              if (nowMs < hdgLockUntilRef.current) {
                delete incomingAp.targetHdg;
              }
              if (nowMs < obi1LockUntilRef.current) {
                delete incomingAp.obi1;
              }
              if (nowMs < obi2LockUntilRef.current) {
                delete incomingAp.obi2;
              }
              if (nowMs < altLockUntilRef.current) {
                delete incomingAp.targetAlt;
              }
              if (nowMs < vsLockUntilRef.current) {
                delete incomingAp.targetVs;
              }
              if (nowMs < iasLockUntilRef.current) {
                delete incomingAp.targetIas;
              }
              const incomingCabin = { ...(d.cabin || {}) };
              if (nowMs < pressGoalLockUntilRef.current) {
                delete incomingCabin.pressurizationGoal;
              }
              if (nowMs < pressRateLockUntilRef.current) {
                delete incomingCabin.pressurizationRate;
              }
              if (nowMs < cabinTempLockUntilRef.current) {
                delete incomingCabin.cabinTempKnob;
                delete incomingCabin.cabinTempC;
              }
              if (nowMs < airFlowLockUntilRef.current) {
                delete incomingCabin.airFlowSelector;
              }
              const incomingAudio = { ...(d.radioStack?.audio || {}) };
              for (const volKey of ['com1Volume', 'com2Volume', 'nav1Volume', 'nav2Volume'] as const) {
                if (nowMs < (audioVolLockUntilRef.current[volKey] || 0)) {
                  delete incomingAudio[volKey];
                }
              }
              const incomingEngine = { ...(d.engine || {}) };
              if (
                typeof incomingEngine.etmClockSec === 'number' ||
                typeof incomingEngine.etmClockRunning === 'boolean'
              ) {
                lastBridgeEtmClockAtRef.current = nowMs;
              }
              if (nowMs < etmClockLockUntilRef.current) {
                delete incomingEngine.etmClockRunning;
                delete incomingEngine.etmClockSec;
              }
              const nextWarnings = shallowMergeIfChanged(prev.warnings, d.warnings);
              const nextEfis = shallowMergeIfChanged(prev.efis, incomingEfis);
              const nextAp = shallowMergeIfChanged(prev.autopilot, incomingAp);
              const nextElec = shallowMergeIfChanged(prev.electrical, d.electrical);
              const nextEngine = shallowMergeIfChanged(prev.engine, incomingEngine);
              const nextDeice = shallowMergeIfChanged(prev.deice, d.deice);
              const nextCabin = shallowMergeIfChanged(prev.cabin, incomingCabin);
              const incomingUtility = { ...(d.utility || {}) };
              if (
                typeof incomingUtility.chronoSec === 'number' ||
                typeof incomingUtility.chronoRunning === 'boolean'
              ) {
                lastBridgeLc2ClockAtRef.current = nowMs;
              }
              if (nowMs < lc2ClockLockUntilRef.current) {
                delete incomingUtility.chronoRunning;
                delete incomingUtility.chronoSec;
                delete incomingUtility.chronoMode;
                delete incomingUtility.chronoShowDate;
              }
              const nextUtility = shallowMergeIfChanged(prev.utility, incomingUtility);
              const nextRadioStack = (() => {
                const incomingRadio = { ...(d.radioStack || {}) };
                if (nowMs < dmeLockUntilRef.current) {
                  delete incomingRadio.dmeMode;
                }
                const com1 = shallowMergeIfChanged(prev.radioStack.com1, d.radioStack?.com1);
                const com2 = shallowMergeIfChanged(prev.radioStack.com2, d.radioStack?.com2);
                const nav1 = shallowMergeIfChanged(prev.radioStack.nav1, d.radioStack?.nav1);
                const nav2 = shallowMergeIfChanged(prev.radioStack.nav2, d.radioStack?.nav2);
                const adf = shallowMergeIfChanged(prev.radioStack.adf, d.radioStack?.adf);
                const audio = shallowMergeIfChanged(prev.radioStack.audio, incomingAudio);
                const radar = shallowMergeIfChanged(prev.radioStack.radar, d.radioStack?.radar);
                const flatMerged = shallowMergeIfChanged(prev.radioStack, {
                  ...incomingRadio,
                  com1,
                  com2,
                  nav1,
                  nav2,
                  adf,
                  audio,
                  radar,
                });
                return flatMerged;
              })();
              const nextLights = (() => {
                const incoming = d.lights || {};
                const merged = shallowMergeIfChanged(prev.lights, incoming);
                const hasIndividualLanding =
                  typeof incoming.landingL === 'boolean' ||
                  typeof incoming.landingR === 'boolean';
                if (!hasIndividualLanding && typeof incoming.anyLanding === 'boolean') {
                  if (!incoming.anyLanding && (merged.landingL || merged.landingR)) {
                    return { ...merged, landingL: false, landingR: false };
                  }
                  if (incoming.anyLanding && !prev.lights.landingL && !prev.lights.landingR) {
                    return { ...merged, landingL: true, landingR: true };
                  }
                }
                return merged;
              })();
              const incomingFc = { ...(d.flightControls || {}) };
              if (nowMs < throttleLockUntilRef.current) {
                delete incomingFc.throttlePct;
              }
              if (nowMs < yokeLockUntilRef.current) {
                delete incomingFc.elevatorPos;
                delete incomingFc.aileronPos;
              }
              if (nowMs < rudderLockUntilRef.current) {
                delete incomingFc.rudderPos;
              }
              const nextFlightControls =
                prev.flightControls || d.flightControls
                  ? shallowMergeIfChanged(
                      prev.flightControls ?? LIVE_NEUTRAL_TELEMETRY.flightControls!,
                      incomingFc,
                    )
                  : undefined;
              const nextSyncedLvars =
                Array.isArray(d.syncedLvars) && stringArrayEqual(prev.syncedLvars, d.syncedLvars)
                  ? prev.syncedLvars
                  : d.syncedLvars;
              const topUpdate: Partial<SimTelemetry> = {
                ...d,
                warnings: nextWarnings,
                efis: nextEfis,
                autopilot: nextAp,
                electrical: nextElec,
                engine: nextEngine,
                deice: nextDeice,
                radioStack: nextRadioStack,
                cabin: nextCabin,
                lights: nextLights,
                utility: nextUtility,
                ...(nextFlightControls !== undefined ? { flightControls: nextFlightControls } : {}),
                ...(incomingTrim !== undefined ? { trimPercent: incomingTrim } : { trimPercent: prev.trimPercent }),
                ...(nextSyncedLvars !== undefined ? { syncedLvars: nextSyncedLvars } : {}),
              };
                return shallowMergeIfChanged(prev, topUpdate);
              });
            };
            applyWsTelemetryRef.current = applyData;
            pendingWsTelemetryRef.current = msg.data;
            scheduleWsTelemetryFlush();
          }
        } catch {
          // ignore malformed packets
        }
      };

      ws.onerror = () => {
        setStatus('error');
        const host = config.host.trim();
        const port = config.port;
        if (!config.useSecureWs) {
          setErrorMessage(
            trLang(
              langRef.current,
              `Impossible de joindre ws://${host}:${port}. Vérifiez sur le PC que tbm850_bridge.py v3.13 est actif (port ${port}), et sur la tablette que Chrome autorise « Contenu non sécurisé » pour ce site (Paramètres du site → Contenu non sécurisé → Autoriser).`,
              `Unable to reach ws://${host}:${port}. On the PC, verify tbm850_bridge.py v3.13 is running (port ${port}), and on the tablet allow "Insecure content" in Chrome (Site settings → Insecure content → Allow).`
            )
          );
          return;
        }
        setErrorMessage(
          trLang(
            langRef.current,
            `Impossible de joindre ${url}. Diagnostic en cours...`,
            `Unable to reach ${url}. Running diagnostics...`
          )
        );
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 2500);
        fetch(`https://${host}:${port}/status`, { mode: 'cors', signal: controller.signal })
          .then(async (res) => {
            window.clearTimeout(timer);
            if (!res.ok) throw new Error('HTTP ' + res.status);
            let ver = '';
            try {
              const j = await res.json();
              if (j?.version) ver = ` (Bridge v${j.version})`;
            } catch {
              // ignore JSON parse issues
            }
            setErrorMessage(
              trLang(
                langRef.current,
                `Le PC répond bien en HTTPS sur ${host}:${port}${ver}, mais ce navigateur tablette refuse la session wss://. Fermez puis rouvrez complètement Chrome / l'icône ARC après avoir accepté le certificat, ou basculez ci-dessus sur « ws:// (port 8766, sans certif.) » en autorisant le contenu non sécurisé dans Chrome.`,
                `The PC responds over HTTPS at ${host}:${port}${ver}, but this tablet browser rejected the wss:// session. Fully close and reopen Chrome / the ARC app icon after accepting the certificate, or switch above to "ws:// (port 8766, no cert)" with Insecure content allowed in Chrome.`
              )
            );
          })
          .catch(() => {
            window.clearTimeout(timer);
            setErrorMessage(
              trLang(
                langRef.current,
                `Impossible de joindre https://${host}:${port} depuis la tablette. Vérifiez : 1) que l'IP saisie (${host}) correspond exactement à celle affichée dans la fenêtre noire du PC, 2) que le PC et la tablette sont sur le même Wi-Fi, 3) que Lancer_Bridge_TBM850.bat (v3.13) tourne sur le PC (Pare-feu port ${port}) et 4) que vous avez ouvert https://${host}:${port} dans ce navigateur.`,
                `Unable to reach https://${host}:${port} from the tablet. Check: 1) entered IP (${host}) matches the one shown in the PC console window, 2) PC and tablet are on the same Wi-Fi, 3) Lancer_Bridge_TBM850.bat (v3.13) is running on the PC (Firewall port ${port}), and 4) you opened https://${host}:${port} in this browser.`
              )
            );
          });
      };

      ws.onclose = () => {
        setStatus((prev) => (prev === 'error' ? 'error' : 'disconnected'));
        wsRef.current = null;
      };
    } catch {
      setStatus('error');
      setErrorMessage(
        trLang(langRef.current, 'Adresse IP ou port WebSocket invalide.', 'Invalid IP address or WebSocket port.')
      );
    }
  }, [config.host, config.port, config.useSecureWs, disconnectWebSocket, flashLabel, scheduleWsTelemetryFlush]);

  const autoRetriedOnFocusRef = useRef(false);

  // Auto-connect when served directly by the local PC bridge (ports 8765/8766) or returning from certificate approval (?autoconnect=1)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const isLocalBridgeOrigin = window.location.port === '8765' || window.location.port === '8766';
    const hasAutoConnect = url.searchParams.get('autoconnect') === '1';
    if (!isLocalBridgeOrigin && !hasAutoConnect) return;
    if (hasAutoConnect) {
      url.searchParams.delete('autoconnect');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
    if (window.location.protocol === 'https:' && !config.useSecureWs) {
      updateConfig({ useSecureWs: true });
    }
    const t = window.setTimeout(() => {
      connectWebSocket();
    }, 200);
    return () => window.clearTimeout(t);
    // Run once on mount when opened from the local bridge or returning from certificate approval
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When returning from the certificate tab (either via pending flag or after a WSS error), connect automatically
  useEffect(() => {
    if (status !== 'error') {
      autoRetriedOnFocusRef.current = false;
    }
    const tryAutoConnectOnReturn = () => {
      if (document.visibilityState === 'hidden') return;
      let pendingCert = false;
      try {
        pendingCert = sessionStorage.getItem('arc_pending_cert_connect') === '1';
        if (pendingCert) sessionStorage.removeItem('arc_pending_cert_connect');
      } catch {
        // ignore storage errors
      }
      if (pendingCert && status !== 'connected' && status !== 'connecting') {
        connectWebSocket();
        return;
      }
      if (
        mode === 'websocket' &&
        status === 'error' &&
        !autoRetriedOnFocusRef.current
      ) {
        autoRetriedOnFocusRef.current = true;
        connectWebSocket();
      }
    };
    document.addEventListener('visibilitychange', tryAutoConnectOnReturn);
    window.addEventListener('focus', tryAutoConnectOnReturn);
    return () => {
      document.removeEventListener('visibilitychange', tryAutoConnectOnReturn);
      window.removeEventListener('focus', tryAutoConnectOnReturn);
    };
  }, [connectWebSocket, mode, status]);

  const switchToDemo = useCallback(() => {
    disconnectWebSocket();
    setMode('demo');
    setErrorMessage(null);
    flashLabel(trLang(langRef.current, 'Mode Démo TBM 850 v1.5', 'Demo Mode TBM 850 v1.5'));
  }, [disconnectWebSocket, flashLabel]);

  const sendCommand = useCallback(
    (opts: SendTbmOptions) => {
      const { action, rpn, key, value, label, skipOptimistic } = opts;
      const isContinuousFlight = action.startsWith('FLIGHT_');
      if (!isContinuousFlight) {
        uiPriorityUntilRef.current = Math.max(uiPriorityUntilRef.current, performance.now() + 380);
        const isRotaryTick =
          action.endsWith('_DELTA') ||
          action === 'AUDIO_VOL' ||
          action === 'CABIN_GOAL' ||
          action === 'CABIN_RATE' ||
          action === 'CABIN_TEMP' ||
          action === 'ALT_REF_BUG' ||
          action === 'RADAR_GAIN' ||
          action === 'RADAR_TILT';
        triggerHaptic(isRotaryTick ? 6 : 14);
      }

      if (action === 'HDG_SYNC') cancelCoalescedKey('HDG_SET');
      if (action === 'BARO_STD') cancelCoalescedKey('BARO_SET');

      const getCoalesceKey = (act: string, rpnStr?: string): string | null => {
        if (!rpnStr) return null;
        if (act === 'ALT_SET' && rpnStr.includes('(>K:AP_ALT_VAR_SET_ENGLISH)')) return 'ALT_SET';
        if ((act === 'VS_DELTA' || act === 'VS_SET') && rpnStr.includes('(>K:AP_VS_VAR_SET_ENGLISH)')) return 'VS_SET';
        if ((act === 'HDG_DELTA' || act === 'HDG_SET') && rpnStr.includes('(>K:HEADING_BUG_SET)')) return 'HDG_SET';
        if ((act === 'OBI_DELTA' || act === 'OBI_SET') && rpnStr.includes('(>K:VOR1_SET)')) return 'OBI1_SET';
        if ((act === 'OBI_DELTA' || act === 'OBI_SET') && rpnStr.includes('(>K:VOR2_SET)')) return 'OBI2_SET';
        if (act === 'BARO_DELTA' && rpnStr.includes('(>K:KOHLSMAN_SET)')) return 'BARO_SET';
        if ((act === 'ALT_REF_BUG' || act === 'ALT_REF_BUG_SET') && rpnStr.includes('(>L:var_AltitudeReferenceBug)')) return 'ALT_REF_BUG';
        return null;
      };

      if (mode === 'websocket' && wsRef.current?.readyState === WebSocket.OPEN) {
        if (key) {
          wsRef.current.send(JSON.stringify({ type: 'key', key }));
        } else if (rpn) {
          const coalesceKey = getCoalesceKey(action, rpn);
          if (coalesceKey) {
            const map = pendingCoalescedRef.current;
            if (!map[coalesceKey]) {
              map[coalesceKey] = { rpn: null, timer: null, lastSentAt: 0 };
            }
            const entry = map[coalesceKey];
            bumpCoalescedLock(coalesceKey);
            if (rotaryHoldActiveRef.current) {
              // While finger is down, only keep the latest displayed target locally
              // and wait until release to send ONE single exact command to MSFS.
              entry.rpn = rpn;
              if (entry.timer !== null) {
                window.clearTimeout(entry.timer);
                entry.timer = null;
              }
            } else {
              // Quick tap / wheel / keyboard key: send immediately
              if (entry.timer !== null) {
                window.clearTimeout(entry.timer);
                entry.timer = null;
              }
              entry.rpn = null;
              entry.lastSentAt = Date.now();
              wsRef.current.send(JSON.stringify({ type: 'rpn', rpn }));
            }
          } else {
            wsRef.current.send(JSON.stringify({ type: 'rpn', rpn }));
          }
        }
      }

      if (label) flashLabel(label);

      if (isContinuousFlight) {
        if (action === 'FLIGHT_THROTTLE_SET') {
          throttleLockUntilRef.current = Date.now() + 550;
          demoFlightControlsRef.current.throttlePct = clamp(Number(value ?? 0), -25, 100);
        } else if (action === 'FLIGHT_YOKE_SET') {
          yokeLockUntilRef.current = Date.now() + 450;
          if (typeof value === 'string' && value.includes(',')) {
            const [aStr, eStr] = value.split(',');
            demoFlightControlsRef.current.aileronPos = clamp(Number(aStr) || 0, -1, 1);
            demoFlightControlsRef.current.elevatorPos = clamp(Number(eStr) || 0, -1, 1);
          }
        } else if (action === 'FLIGHT_RUDDER_SET') {
          rudderLockUntilRef.current = Date.now() + 450;
          demoFlightControlsRef.current.rudderPos = clamp(Number(value ?? 0), -1, 1);
        }
        if (skipOptimistic) return;
      }

      setTelemetry((prev) => {
        switch (action) {
          // --- WARNINGS & TESTS ---
          case 'MASTER_WARNING_RESET':
            return { ...prev, warnings: { ...prev.warnings, masterWarning: false } };
          case 'MASTER_CAUTION_RESET':
            return { ...prev, warnings: { ...prev.warnings, masterCaution: false } };
          case 'ANNUN_DIM':
            return {
              ...prev,
              warnings: { ...prev.warnings, annunciatorDim: !prev.warnings.annunciatorDim },
            };
          case 'ANNUN_TEST': {
            if (testTimerRef.current) window.clearTimeout(testTimerRef.current);
            testTimerRef.current = window.setTimeout(() => {
              setTelemetry((curr) => ({
                ...curr,
                warnings: { ...curr.warnings, testActive: false },
              }));
            }, 2200);
            return { ...prev, warnings: { ...prev.warnings, testActive: true } };
          }

          // --- EFIS & COMPASS & ALTIMETER ---
          case 'EFIS_MASTER':
            return { ...prev, efis: { ...prev.efis, efisMaster: !prev.efis.efisMaster } };
          case 'EFIS_CMPST':
            return { ...prev, efis: { ...prev.efis, compositeMode: !prev.efis.compositeMode } };
          case 'EFIS_DME_SRC': {
            dmeLockUntilRef.current = Date.now() + 1200;
            const nextSrc = ((prev.efis.dmeSource + 1) % 3) as 0 | 1 | 2;
            return {
              ...prev,
              efis: { ...prev.efis, dmeSource: nextSrc },
              radioStack: { ...prev.radioStack, dmeMode: nextSrc + 1 },
            };
          }
          case 'RALT_MODE':
            return {
              ...prev,
              efis: { ...prev.efis, raltMode: value as 'TEST' | 'NORM' | 'DH_SET' },
            };
          case 'DH_DELTA':
            dhLockUntilRef.current = Date.now() + 1200;
            return {
              ...prev,
              efis: {
                ...prev.efis,
                decisionHeight: clamp(prev.efis.decisionHeight + Number(value || 0), 0, 2500),
              },
            };
          case 'EHSI_ARC':
            return { ...prev, efis: { ...prev.efis, ehsiArcMode: !prev.efis.ehsiArcMode } };
          case 'EHSI_SOURCE': {
            ehsiLockUntilRef.current = Date.now() + 1200;
            const order: ('GPS' | 'NAV1' | 'NAV2')[] = ['GPS', 'NAV1', 'NAV2'];
            const currentNorm =
              prev.efis.ehsiSource === 'VOR1'
                ? 'NAV1'
                : prev.efis.ehsiSource === 'VOR2'
                  ? 'NAV2'
                  : prev.efis.ehsiSource;
            const idx = order.indexOf(currentNorm as 'GPS' | 'NAV1' | 'NAV2');
            const nextSource = order[(idx >= 0 ? idx + 1 : 0) % order.length];
            return {
              ...prev,
              efis: { ...prev.efis, ehsiSource: nextSource },
            };
          }
          case 'GYRO_SLAVE':
            return { ...prev, efis: { ...prev.efis, gyroSlave: !prev.efis.gyroSlave } };
          case 'GYRO_COMPASS_PWR':
            return {
              ...prev,
              efis: { ...prev.efis, gyroCompassPower: !prev.efis.gyroCompassPower },
            };
          case 'RMI_PWR':
            return { ...prev, efis: { ...prev.efis, rmiPower: !prev.efis.rmiPower } };
          case 'RNAV_DRIVES_HSI':
            return {
              ...prev,
              efis: { ...prev.efis, rnavDrivesHsi: !prev.efis.rnavDrivesHsi },
            };
          case 'GYRO_DRIFT':
            return {
              ...prev,
              heading: wrapHeading(prev.heading + Number(value || 0)),
            };
          case 'BARO_DELTA': {
            baroLockUntilRef.current = Date.now() + 1200;
            const rawVal = Number(value || 0);
            let nextBaro: number;
            if (rawVal >= 800) {
              nextBaro = clamp(rawVal, 940, 1055);
            } else {
              const inHg = prev.efis.baroUnitInHg;
              const base =
                inHg && (prev.efis.baroStd || Math.abs(prev.efis.baroHpa - 1013) < 0.05)
                  ? 1013.25
                  : inHg
                    ? prev.efis.baroHpa
                    : Math.round(prev.efis.baroHpa);
              nextBaro = inHg
                ? clamp(base + rawVal * 0.338638866667, 940, 1055)
                : clamp(base + rawVal, 940, 1055);
            }
            return {
              ...prev,
              efis: {
                ...prev.efis,
                baroStd: false,
                baroHpa: nextBaro,
              },
            };
          }
          case 'BARO_STD':
            baroLockUntilRef.current = Date.now() + 1200;
            return {
              ...prev,
              efis: { ...prev.efis, baroStd: !prev.efis.baroStd, baroHpa: 1013.25 },
            };
          case 'BARO_UNIT_TOGGLE': {
            const nextInHg = !prev.efis.baroUnitInHg;
            try {
              localStorage.setItem(BARO_UNIT_STORAGE_KEY, nextInHg ? '1' : '0');
            } catch {
              // ignore storage errors
            }
            return {
              ...prev,
              efis: { ...prev.efis, baroUnitInHg: nextInHg },
            };
          }
          case 'ALT_REF_BUG':
            altRefBugLockUntilRef.current = Date.now() + 1200;
            return {
              ...prev,
              efis: {
                ...prev.efis,
                altRefBug: clamp(prev.efis.altRefBug + Number(value || 0), 0, 35000),
              },
            };
          case 'ALT_REF_BUG_SET':
            altRefBugLockUntilRef.current = Date.now() + 1500;
            return {
              ...prev,
              efis: {
                ...prev.efis,
                altRefBug: clamp(Math.round(Number(value || 0)), 0, 35000),
              },
            };

          // --- AUTOPILOT KFC 325 / KMC 321 / KAS 297B ---
          case 'AP_TRIMS_SWITCH': {
            const nextPos = clamp(Number(value), 0, 2) as 0 | 1 | 2;
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                apTrimsSwitch: nextPos,
                master: nextPos === 2 ? prev.autopilot.master : false,
              },
            };
          }
          case 'AP_MASTER':
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                master:
                  mode !== 'websocket' ||
                  !prev.syncedLvars?.includes('BKSQ_AutopilotMasterSwitch') ||
                  prev.autopilot.apTrimsSwitch === 2
                    ? !prev.autopilot.master
                    : false,
              },
            };
          case 'AP_DISENGAGE':
            return {
              ...prev,
              autopilot: { ...prev.autopilot, master: false, yawDamper: false },
            };
          case 'FD_TOGGLE':
            return { ...prev, autopilot: { ...prev.autopilot, fd: !prev.autopilot.fd } };
          case 'YD_TOGGLE':
            return {
              ...prev,
              autopilot: { ...prev.autopilot, yawDamper: !prev.autopilot.yawDamper },
            };
          case 'SR_TOGGLE':
            return {
              ...prev,
              autopilot: { ...prev.autopilot, softRide: !prev.autopilot.softRide },
            };
          case 'HALF_BANK':
            return {
              ...prev,
              autopilot: { ...prev.autopilot, halfBank: !prev.autopilot.halfBank },
            };
          case 'TOGA':
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                fd: true,
                hdgHold: false,
                navMode: false,
                aprMode: false,
                altHold: false,
                vsHold: true,
                targetVs: 1500,
              },
            };
          case 'AP_TEST':
            return {
              ...prev,
              autopilot: { ...prev.autopilot, altAlert: true, altCapture: true, altArmed: true },
            };
          case 'AP_HDG':
            return {
              ...prev,
              autopilot: { ...prev.autopilot, hdgHold: !prev.autopilot.hdgHold, navMode: false },
            };
          case 'AP_NAV':
            return {
              ...prev,
              autopilot: { ...prev.autopilot, navMode: !prev.autopilot.navMode, hdgHold: false },
            };
          case 'AP_APR': {
            const nextApr = !prev.autopilot.aprMode;
            const isGpsSrc = prev.efis.ehsiSource === 'GPS' || prev.efis.ehsiSource === 'RNAV';
            if (mode === 'websocket') {
              return {
                ...prev,
                autopilot: {
                  ...prev.autopilot,
                  aprMode: nextApr,
                  bcMode: false,
                },
              };
            }
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                aprMode: nextApr,
                bcMode: false,
              },
              efis: {
                ...prev.efis,
                gsValid: nextApr,
                gsDeviation: nextApr ? 0.18 : 0,
                gsIsGps: isGpsSrc,
                cdiHasLocalizer: nextApr && !isGpsSrc,
              },
            };
          }
          case 'AP_BC':
            return {
              ...prev,
              autopilot: { ...prev.autopilot, bcMode: !prev.autopilot.bcMode, aprMode: false },
            };
          case 'AP_ALT':
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                altHold: !prev.autopilot.altHold,
                vsHold: false,
                flcMode: false,
                targetAlt:
                  mode !== 'websocket' && !prev.autopilot.altHold
                    ? Math.round(prev.altitude / 100) * 100
                    : prev.autopilot.targetAlt,
              },
            };
          case 'AP_FLC':
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                flcMode: !prev.autopilot.flcMode,
                altHold: false,
                vsHold: false,
                targetIas: mode !== 'websocket' ? prev.ias : prev.autopilot.targetIas,
              },
            };
          case 'AP_VS':
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                vsHold: !prev.autopilot.vsHold,
                altHold: false,
                flcMode: false,
              },
            };
          case 'KAS_ARM':
            return {
              ...prev,
              autopilot: { ...prev.autopilot, altArmed: !prev.autopilot.altArmed },
            };
          case 'KAS_PULL_VS':
            return {
              ...prev,
              autopilot: { ...prev.autopilot, vsAdjustPull: !prev.autopilot.vsAdjustPull },
            };
          case 'HDG_DELTA':
            hdgLockUntilRef.current = Date.now() + 1500;
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                targetHdg: wrapHeading(prev.autopilot.targetHdg + Number(value || 0)),
              },
            };
          case 'HDG_SET':
            hdgLockUntilRef.current = Date.now() + 1500;
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                targetHdg: wrapHeading(Number(value || 0)),
              },
            };
          case 'HDG_SYNC':
            hdgLockUntilRef.current = Date.now() + 1500;
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                targetHdg: wrapHeading(Math.round(prev.heading)),
              },
            };
          case 'ALT_SET':
            altLockUntilRef.current = Date.now() + 2000;
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                targetAlt: clamp(Math.round(Number(value || 0) / 100) * 100, 0, 31000),
              },
            };
          case 'ALT_DELTA':
            altLockUntilRef.current = Date.now() + 2000;
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                targetAlt: clamp(prev.autopilot.targetAlt + Number(value || 0), 0, 31000),
              },
            };
          case 'VS_DELTA':
            vsLockUntilRef.current = Date.now() + 1500;
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                targetVs: clamp(prev.autopilot.targetVs + Number(value || 0), -4000, 4000),
              },
            };
          case 'VS_SET':
            vsLockUntilRef.current = Date.now() + 1500;
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                targetVs: clamp(Math.round(Number(value || 0)), -4000, 4000),
              },
            };
          case 'IAS_DELTA':
            iasLockUntilRef.current = Date.now() + 1500;
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                targetIas: clamp(prev.autopilot.targetIas + Number(value || 0), 80, 266),
              },
            };
          case 'ACTIVE_OBI':
            return {
              ...prev,
              autopilot: { ...prev.autopilot, activeObi: value === 2 ? 2 : 1 },
            };
          case 'OBI_DELTA': {
            const delta = Number(value || 0);
            const useObi2 = prev.autopilot.activeObi === 2;
            if (!useObi2) {
              obi1LockUntilRef.current = Date.now() + 1200;
              return {
                ...prev,
                autopilot: {
                  ...prev.autopilot,
                  obi1: wrapHeading(prev.autopilot.obi1 + delta),
                },
              };
            }
            obi2LockUntilRef.current = Date.now() + 1200;
            return {
              ...prev,
              autopilot: {
                ...prev.autopilot,
                obi2: wrapHeading(prev.autopilot.obi2 + delta),
              },
            };
          }
          case 'OBI_SET': {
            const nextObi = wrapHeading(Number(value || 0));
            const useObi2 = prev.autopilot.activeObi === 2;
            if (!useObi2) {
              obi1LockUntilRef.current = Date.now() + 1500;
              return {
                ...prev,
                autopilot: { ...prev.autopilot, obi1: nextObi },
              };
            }
            obi2LockUntilRef.current = Date.now() + 1500;
            return {
              ...prev,
              autopilot: { ...prev.autopilot, obi2: nextObi },
            };
          }

          // --- ELECTRICAL ---
          case 'CRASH_BAR':
            return {
              ...prev,
              electrical: {
                ...prev.electrical,
                crashBarUp: !prev.electrical.crashBarUp,
                sourceSwitch: !prev.electrical.crashBarUp ? prev.electrical.sourceSwitch : 0,
                generatorSwitch: !prev.electrical.crashBarUp ? prev.electrical.generatorSwitch : 0,
              },
            };
          case 'SOURCE_SWITCH':
            return {
              ...prev,
              electrical: { ...prev.electrical, sourceSwitch: Number(value) as 0 | 1 | 2 },
            };
          case 'GENERATOR_SWITCH':
            return {
              ...prev,
              electrical: { ...prev.electrical, generatorSwitch: Number(value) as 0 | 1 | 2 },
            };
          case 'MAIN_GEN_RESET':
            return {
              ...prev,
              electrical: { ...prev.electrical, generatorSwitch: 1 },
            };
          case 'STBY_GEN_RESET':
            return {
              ...prev,
              electrical: { ...prev.electrical, generatorSwitch: 2 },
            };
          case 'ESS_BUS_COVER':
            return {
              ...prev,
              electrical: {
                ...prev.electrical,
                essentialBusCoverOpen: !prev.electrical.essentialBusCoverOpen,
                essentialBusTieEmer: prev.electrical.essentialBusCoverOpen
                  ? false
                  : prev.electrical.essentialBusTieEmer,
              },
            };
          case 'ESS_BUS_TIE':
            if (!prev.electrical.essentialBusCoverOpen) return prev;
            return {
              ...prev,
              electrical: {
                ...prev.electrical,
                essentialBusTieEmer: !prev.electrical.essentialBusTieEmer,
              },
            };

          case 'RADIO_MASTER':
            return {
              ...prev,
              electrical: { ...prev.electrical, radioMaster: !prev.electrical.radioMaster },
            };

          // --- ENGINE & FUEL ---
          case 'STARTER_TOGGLE':
            return { ...prev, engine: { ...prev.engine, starter: !prev.engine.starter } };
          case 'STARTER_ABORT':
            return { ...prev, engine: { ...prev.engine, starter: false } };
          case 'IGNITION_SWITCH':
            return {
              ...prev,
              engine: { ...prev.engine, ignition: Number(value) as 0 | 1 | 2 },
            };
          case 'CONDITION_LEVER':
            return {
              ...prev,
              engine: { ...prev.engine, conditionLever: Number(value) as 0 | 1 | 2 },
            };
          case 'MODE_850':
            if (prev.flapsPos !== 0) {
              flashLabel(
                trLang(
                  langRef.current,
                  '850 MODE interdit avec volets sortis',
                  '850 MODE inhibited with flaps extended'
                )
              );
              return prev;
            }
            return { ...prev, engine: { ...prev.engine, mode850: !prev.engine.mode850 } };
          case 'REVERSE_THRUST':
            return {
              ...prev,
              engine: { ...prev.engine, reverseThrust: !prev.engine.reverseThrust },
            };
          case 'AUX_BP':
            return {
              ...prev,
              engine: { ...prev.engine, auxBoostPump: Number(value) as 0 | 1 | 2 },
            };
          case 'AUTO_FUEL_SEL':
            return {
              ...prev,
              engine: { ...prev.engine, autoFuelSelector: !prev.engine.autoFuelSelector },
            };
          case 'FUEL_TANK':
            return {
              ...prev,
              engine: { ...prev.engine, fuelTank: value as 'LEFT' | 'RIGHT' | 'OFF' },
            };
          case 'ETM_MODE':
            return {
              ...prev,
              engine: {
                ...prev.engine,
                etmMode: clamp(Number(value), 0, 3) as 0 | 1 | 2 | 3,
                etmPage: 0,
              },
            };
          case 'ETM_PAGE':
            return {
              ...prev,
              engine: {
                ...prev.engine,
                etmPage: ((prev.engine.etmPage + Number(value || 0)) % 3 + 3) % 3,
              },
            };
          case 'ETM_CLOCK_START':
            etmClockLockUntilRef.current = Date.now() + 800;
            return { ...prev, engine: { ...prev.engine, etmClockRunning: true } };
          case 'ETM_CLOCK_STOP':
            etmClockLockUntilRef.current = Date.now() + 800;
            return { ...prev, engine: { ...prev.engine, etmClockRunning: false } };
          case 'ETM_CLOCK_RESET':
            etmClockLockUntilRef.current = Date.now() + 800;
            return {
              ...prev,
              engine: { ...prev.engine, etmClockRunning: false, etmClockSec: 0 },
            };

          // --- GEAR, FLAPS, BRAKES, TRIM ---
          case 'GEAR_TOGGLE': {
            if (gearTimerRef.current) window.clearTimeout(gearTimerRef.current);
            const targetDown = !prev.gearDown;
            gearTimerRef.current = window.setTimeout(() => {
              setTelemetry((curr) => ({ ...curr, gearTransit: false }));
            }, 1400);
            return { ...prev, gearDown: targetDown, gearTransit: true };
          }
          case 'EMERG_GEAR_DOOR':
            return { ...prev, emergGearDoorOpen: !prev.emergGearDoorOpen };
          case 'EMERG_GEAR_BYPASS':
            return { ...prev, emergGearBypass: !prev.emergGearBypass };
          case 'EMERG_GEAR_PUMP':
            if (!prev.emergGearDoorOpen || !prev.emergGearBypass) return prev;
            return { ...prev, gearDown: true, gearTransit: false };
          case 'FLAPS_SET': {
            const fp = clamp(Number(value), 0, 2) as 0 | 1 | 2;
            return {
              ...prev,
              flapsPos: fp,
              engine: fp !== 0 ? { ...prev.engine, mode850: false } : prev.engine,
            };
          }
          case 'PARKING_BRAKE':
            return { ...prev, parkingBrake: !prev.parkingBrake };
          case 'TRIM_DELTA':
            trimLockUntilRef.current = Date.now() + 900;
            return {
              ...prev,
              trimPercent: clamp(prev.trimPercent + Number(value || 0), -100, 100),
            };
          case 'TRIM_SET':
            trimLockUntilRef.current = Date.now() + 900;
            return {
              ...prev,
              trimPercent: clamp(Number(value || 0), -100, 100),
              autopilot: prev.autopilot.master
                ? { ...prev.autopilot, master: false }
                : prev.autopilot,
            };

          // --- DE-ICE PANEL (7 SWITCHES + INERT SEP) ---
          case 'DEICE_AIRFRAME':
            return {
              ...prev,
              deice: { ...prev.deice, airframeDeice: !prev.deice.airframeDeice },
            };
          case 'DEICE_ICE_LIGHT':
            return {
              ...prev,
              deice: { ...prev.deice, iceLight: !prev.deice.iceLight },
              lights: { ...prev.lights, wing: !prev.deice.iceLight },
            };
          case 'DEICE_PROP':
            return {
              ...prev,
              deice: { ...prev.deice, propDeice: !prev.deice.propDeice },
            };
          case 'DEICE_WINDSHIELD_L':
            return {
              ...prev,
              deice: { ...prev.deice, windshieldL: !prev.deice.windshieldL },
            };
          case 'DEICE_WINDSHIELD_R':
            return {
              ...prev,
              deice: { ...prev.deice, windshieldR: !prev.deice.windshieldR },
            };
          case 'DEICE_PITOT1':
            return {
              ...prev,
              deice: { ...prev.deice, pitot1: !prev.deice.pitot1 },
            };
          case 'DEICE_PITOT2_STALL':
            return {
              ...prev,
              deice: { ...prev.deice, pitot2Stall: !prev.deice.pitot2Stall },
            };
          case 'INERTIAL_SEP':
            return {
              ...prev,
              deice: { ...prev.deice, inertialSep: !prev.deice.inertialSep },
            };

          // --- RADIO STACK ---
          case 'COM1_SET':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                com1: { ...prev.radioStack.com1, standby: String(value) },
              },
            };
          case 'COM1_SWAP':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                com1: {
                  active: prev.radioStack.com1.standby,
                  standby: prev.radioStack.com1.active,
                },
              },
            };
          case 'COM2_SET':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                com2: { ...prev.radioStack.com2, standby: String(value) },
              },
            };
          case 'COM2_SWAP':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                com2: {
                  active: prev.radioStack.com2.standby,
                  standby: prev.radioStack.com2.active,
                },
              },
            };
          case 'NAV1_SET':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                nav1: { ...prev.radioStack.nav1, standby: String(value) },
              },
            };
          case 'NAV1_SWAP':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                nav1: {
                  active: prev.radioStack.nav1.standby,
                  standby: prev.radioStack.nav1.active,
                },
              },
            };
          case 'NAV2_SET':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                nav2: { ...prev.radioStack.nav2, standby: String(value) },
              },
            };
          case 'NAV2_SWAP':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                nav2: {
                  active: prev.radioStack.nav2.standby,
                  standby: prev.radioStack.nav2.active,
                },
              },
            };
          case 'ADF_SET':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                adf: { ...prev.radioStack.adf, standby: String(value) },
              },
            };
          case 'ADF_SWAP':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                adf: {
                  active: prev.radioStack.adf.standby,
                  standby: prev.radioStack.adf.active,
                },
              },
            };
          case 'ADF_ANT_MODE':
            return {
              ...prev,
              radioStack: { ...prev.radioStack, adfAntMode: !prev.radioStack.adfAntMode },
            };
          case 'ADF_BFO':
            return {
              ...prev,
              radioStack: { ...prev.radioStack, adfBfo: !prev.radioStack.adfBfo },
            };
          case 'ADF_TIMER_MODE':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                adfTimerMode: prev.radioStack.adfTimerMode === 'FLT' ? 'ET' : 'FLT',
              },
            };
          case 'DME_MODE': {
            dmeLockUntilRef.current = Date.now() + 1200;
            const nextDme = Number(value);
            return {
              ...prev,
              efis:
                nextDme >= 1 && nextDme <= 3
                  ? { ...prev.efis, dmeSource: (nextDme - 1) as 0 | 1 | 2 }
                  : prev.efis,
              radioStack: { ...prev.radioStack, dmeMode: nextDme },
            };
          }
          case 'XPDR_SET':
            return {
              ...prev,
              radioStack: { ...prev.radioStack, xpdrCode: String(value) },
            };
          case 'XPDR_MODE':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                xpdrMode: value as 'OFF' | 'STBY' | 'ON' | 'ALT' | 'TST',
              },
            };
          case 'XPDR_IDENT': {
            if (identTimerRef.current) window.clearTimeout(identTimerRef.current);
            identTimerRef.current = window.setTimeout(() => {
              setTelemetry((curr) => ({
                ...curr,
                radioStack: { ...curr.radioStack, xpdrIdent: false },
              }));
            }, 4000);
            return { ...prev, radioStack: { ...prev.radioStack, xpdrIdent: true } };
          }

          // --- AUDIO PANEL GMA 340 ---
          case 'AUDIO_TOGGLE': {
            const field = value as keyof typeof prev.radioStack.audio;
            const currentVal = prev.radioStack.audio[field];
            if (typeof currentVal !== 'boolean') return prev;
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                audio: { ...prev.radioStack.audio, [field]: !currentVal },
              },
            };
          }
          case 'AUDIO_VOL': {
            const [keyName, vol] = String(value).split(':');
            audioVolLockUntilRef.current[keyName] = Date.now() + 1200;
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                audio: {
                  ...prev.radioStack.audio,
                  [keyName]: clamp(Number(vol), 0, 100),
                },
              },
            };
          }
          case 'AUDIO_CDI':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                audio: {
                  ...prev.radioStack.audio,
                  gpsCdiMode: prev.radioStack.audio.gpsCdiMode === 'GPS' ? 'VLOC' : 'GPS',
                },
              },
            };
          case 'KNS80_MODE':
            return {
              ...prev,
              radioStack: { ...prev.radioStack, kns80Mode: value as 'VOR' | 'RNAV' },
            };
          case 'KNS80_HOLD':
            return {
              ...prev,
              radioStack: { ...prev.radioStack, kns80DmeHold: !prev.radioStack.kns80DmeHold },
            };
          case 'KNS80_DISPLAY': {
            const dispOrder: ('FREQ' | 'RAD' | 'DST')[] = ['FREQ', 'RAD', 'DST'];
            const idx = dispOrder.indexOf(prev.radioStack.kns80Display);
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                kns80Display: dispOrder[(idx + 1) % dispOrder.length],
              },
            };
          }

          // --- WEATHER RADAR RDR 1150XL ---
          case 'RADAR_MODE':
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                radar: { ...prev.radioStack.radar, mode: clamp(Number(value), 0, 5) },
              },
            };
          case 'RADAR_KNOB': {
            const [kName, kVal] = String(value).split(':');
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                radar: { ...prev.radioStack.radar, [kName]: clamp(Number(kVal), 0, 100) },
              },
            };
          }
          case 'RADAR_TOGGLE': {
            const f = value as 'alertMode' | 'verticalProfile' | 'hold' | 'mapMode';
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                radar: { ...prev.radioStack.radar, [f]: !prev.radioStack.radar[f] },
              },
            };
          }
          case 'RADAR_RANGE': {
            const ranges = [5, 10, 20, 40, 80, 160, 240];
            const idx = ranges.indexOf(prev.radioStack.radar.rangeNm);
            const nextIdx = clamp((idx === -1 ? 3 : idx) + Number(value || 0), 0, ranges.length - 1);
            return {
              ...prev,
              radioStack: {
                ...prev.radioStack,
                radar: { ...prev.radioStack.radar, rangeNm: ranges[nextIdx] },
              },
            };
          }

          // --- CABIN, ECS & OXYGEN ---
          case 'OXY_MASTER':
            return { ...prev, cabin: { ...prev.cabin, oxygenMaster: !prev.cabin.oxygenMaster } };
          case 'OXY_PAX':
            return {
              ...prev,
              cabin: { ...prev.cabin, passengerOxygen: !prev.cabin.passengerOxygen },
            };
          case 'OXY_PILOT_MASK':
            return {
              ...prev,
              cabin: { ...prev.cabin, pilotOxygenMask: !prev.cabin.pilotOxygenMask },
            };
          case 'BLEED_AIR':
            return {
              ...prev,
              cabin: { ...prev.cabin, bleedAir: Number(value) as 0 | 1 | 2 },
            };
          case 'AIR_COND':
            return {
              ...prev,
              cabin: { ...prev.cabin, airCond: Number(value) as 0 | 1 | 2 },
            };
          case 'FAN_FLOW':
            return { ...prev, cabin: { ...prev.cabin, fanFlowAuto: !prev.cabin.fanFlowAuto } };
          case 'AIR_FLOW_SEL':
            airFlowLockUntilRef.current = Date.now() + 1200;
            return {
              ...prev,
              cabin: { ...prev.cabin, airFlowSelector: clamp(Number(value), 0, 100) },
            };
          case 'CABIN_TEMP': {
            cabinTempLockUntilRef.current = Date.now() + 1200;
            const nextKnob = clamp(Number(value), 0, 20);
            return {
              ...prev,
              cabin: {
                ...prev.cabin,
                cabinTempKnob: nextKnob,
                cabinTempC: Number((((60 + nextKnob - 32) * 5) / 9).toFixed(1)),
              },
            };
          }
          case 'CABIN_TEMP_UNIT':
            return {
              ...prev,
              cabin: { ...prev.cabin, cabinTempFahrenheit: !prev.cabin.cabinTempFahrenheit },
            };
          case 'PRESS_GOAL':
            pressGoalLockUntilRef.current = Date.now() + 1200;
            return {
              ...prev,
              cabin: {
                ...prev.cabin,
                pressurizationGoal: clamp(Number(value), -1000, 15000),
              },
            };
          case 'PRESS_RATE':
            pressRateLockUntilRef.current = Date.now() + 1200;
            return {
              ...prev,
              cabin: {
                ...prev.cabin,
                pressurizationRate: clamp(Number(value), 150, 2000),
              },
            };
          case 'DUMP_COVER':
            return {
              ...prev,
              cabin: {
                ...prev.cabin,
                dumpCoverOpen: !prev.cabin.dumpCoverOpen,
                dumpActive: prev.cabin.dumpCoverOpen ? false : prev.cabin.dumpActive,
              },
            };
          case 'DUMP_SWITCH':
            if (!prev.cabin.dumpCoverOpen) return prev;
            return { ...prev, cabin: { ...prev.cabin, dumpActive: !prev.cabin.dumpActive } };
          case 'ALT_STATIC':
            return {
              ...prev,
              cabin: { ...prev.cabin, altStaticPull: !prev.cabin.altStaticPull },
            };
          case 'EMERG_RAM_AIR':
            return {
              ...prev,
              cabin: { ...prev.cabin, emergRamAirPull: !prev.cabin.emergRamAirPull },
            };
          case 'MASK_MIC_COVER':
            return {
              ...prev,
              cabin: {
                ...prev.cabin,
                maskMicCoverOpen: !prev.cabin.maskMicCoverOpen,
                maskMicActive: prev.cabin.maskMicCoverOpen ? false : prev.cabin.maskMicActive,
              },
            };
          case 'MASK_MIC_SWITCH':
            if (!prev.cabin.maskMicCoverOpen) return prev;
            return { ...prev, cabin: { ...prev.cabin, maskMicActive: !prev.cabin.maskMicActive } };

          // --- LIGHTS ---
          case 'LIGHT_TOGGLE': {
            const lk = value as keyof typeof prev.lights;
            if (typeof prev.lights[lk] !== 'boolean') return prev;
            return {
              ...prev,
              lights: { ...prev.lights, [lk]: !prev.lights[lk] },
              deice: lk === 'wing' ? { ...prev.deice, iceLight: !prev.lights.wing } : prev.deice,
            };
          }

          // --- PILOT UTILITY & DOORS ---
          case 'UTILITY_TOGGLE': {
            const uk = value as keyof typeof prev.utility;
            if (typeof prev.utility[uk] !== 'boolean') return prev;
            return {
              ...prev,
              utility: { ...prev.utility, [uk]: !prev.utility[uk] },
            };
          }
          case 'CHRONO_MODE':
            lc2ClockLockUntilRef.current = Date.now() + 800;
            return {
              ...prev,
              utility: {
                ...prev.utility,
                chronoMode: prev.utility.chronoMode === 'CLOCK' ? 'TIMER' : 'CLOCK',
              },
            };
          case 'CHRONO_START_STOP':
            lc2ClockLockUntilRef.current = Date.now() + 800;
            return {
              ...prev,
              utility: { ...prev.utility, chronoRunning: !prev.utility.chronoRunning },
            };
          case 'CHRONO_RESET':
            lc2ClockLockUntilRef.current = Date.now() + 800;
            return {
              ...prev,
              utility: { ...prev.utility, chronoRunning: false, chronoSec: 0 },
            };
          case 'CHRONO_DATE':
            lc2ClockLockUntilRef.current = Date.now() + 800;
            return {
              ...prev,
              utility: { ...prev.utility, chronoShowDate: !prev.utility.chronoShowDate },
            };
          case 'FLIGHT_THROTTLE_SET': {
            throttleLockUntilRef.current = Date.now() + 550;
            const thr = clamp(Number(value ?? 0), -25, 100);
            const curFc = prev.flightControls ?? {
              throttlePct: 0,
              elevatorPos: 0,
              aileronPos: 0,
              rudderPos: 0,
            };
            return {
              ...prev,
              flightControls: { ...curFc, throttlePct: thr },
              engine: { ...prev.engine, reverseThrust: thr < -1 },
            };
          }
          case 'FLIGHT_YOKE_SET': {
            yokeLockUntilRef.current = Date.now() + 450;
            const curFc = prev.flightControls ?? {
              throttlePct: 0,
              elevatorPos: 0,
              aileronPos: 0,
              rudderPos: 0,
            };
            let elev = curFc.elevatorPos;
            let ail = curFc.aileronPos;
            if (typeof value === 'string' && value.includes(',')) {
              const [aStr, eStr] = value.split(',');
              ail = clamp(Number(aStr) || 0, -1, 1);
              elev = clamp(Number(eStr) || 0, -1, 1);
            }
            return {
              ...prev,
              flightControls: { ...curFc, aileronPos: ail, elevatorPos: elev },
            };
          }
          case 'FLIGHT_RUDDER_SET': {
            rudderLockUntilRef.current = Date.now() + 450;
            const curFc = prev.flightControls ?? {
              throttlePct: 0,
              elevatorPos: 0,
              aileronPos: 0,
              rudderPos: 0,
            };
            const rud = clamp(Number(value ?? 0), -1, 1);
            return {
              ...prev,
              flightControls: { ...curFc, rudderPos: rud },
            };
          }
          default:
            return prev;
        }
      });
    },
    [bumpCoalescedLock, cancelCoalescedKey, flashLabel, flushCoalescedKey, mode, triggerHaptic]
  );

  const pingBridge = useCallback(() => {
    if (mode === 'websocket' && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      pingSentAtRef.current = performance.now();
      wsRef.current.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
      flashLabel(trLang(langRef.current, 'Test Ping envoyé au PC...', 'Ping test sent to PC...'));
      return;
    }
    flashLabel(
      trLang(
        langRef.current,
        'Mode Démo actif (connectez le PC pour tester)',
        'Demo Mode active (connect PC to test)'
      )
    );
  }, [flashLabel, mode]);

  return {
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
  };
}
