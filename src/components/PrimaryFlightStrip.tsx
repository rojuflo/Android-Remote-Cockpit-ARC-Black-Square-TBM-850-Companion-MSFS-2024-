import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SendTbmOptions } from '../hooks/useSimConnection';
import { SimTelemetry } from '../types/sim';
import { formatBaroDisplay } from '../utils/baro';
import { nextCdiTransition } from '../utils/cdi';
import { TbmArcGauge, TbmPanelFrame } from './TbmHardware';
import { ZoomedFlightControls } from './ZoomedFlightControls';
import { useLanguage } from '../i18n/LanguageContext';

interface PrimaryFlightStripProps {
  telemetry: SimTelemetry;
  sendCommand: (opts: SendTbmOptions) => void;
  section?: 'all' | 'alerts' | 'displays';
  isLiveMode?: boolean;
  telemetryPackets?: number;
}

interface LampDef {
  label: string;
  severity: 'red' | 'amber';
  active: boolean;
}

function compassLabel(deg: number) {
  const n = Math.round(((deg % 360) + 360) % 360);
  if (n === 0) return 'N';
  if (n === 90) return 'E';
  if (n === 180) return 'S';
  if (n === 270) return 'W';
  return String(Math.round(n / 10));
}

const BASE_PFD_W = 460;
const BASE_PFD_H = 325;

function computePfdViewBox(pxW: number, pxH: number): { w: number; h: number } {
  if (!Number.isFinite(pxW) || !Number.isFinite(pxH) || pxW < 24 || pxH < 24) {
    return { w: BASE_PFD_W, h: BASE_PFD_H };
  }
  const ratio = pxW / pxH;
  if (ratio >= BASE_PFD_W / BASE_PFD_H) {
    return {
      w: Math.max(BASE_PFD_W, Math.round(BASE_PFD_H * ratio * 10) / 10),
      h: BASE_PFD_H,
    };
  }
  return {
    w: BASE_PFD_W,
    h: Math.max(BASE_PFD_H, Math.round((BASE_PFD_W / ratio) * 10) / 10),
  };
}

const PrimaryFlightStripInner: React.FC<PrimaryFlightStripProps> = ({
  telemetry,
  sendCommand,
  section = 'all',
  isLiveMode = false,
  telemetryPackets,
}) => {
  const { tr } = useLanguage();
  const [isPfdZoomed, setIsPfdZoomed] = useState(false);
  const [showRadio2, setShowRadio2] = useState(false);
  const [oatFahrenheit, setOatFahrenheit] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tbm850_oat_fahrenheit') === '1';
    } catch {
      return false;
    }
  });
  const toggleOatUnit = () => {
    setOatFahrenheit((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('tbm850_oat_fahrenheit', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [trimDragPct, setTrimDragPct] = useState<number | null>(null);
  const trimDragRef = useRef<{ pointerId: number; startY: number; startTrim: number; currentTrim: number } | null>(null);
  const [showFlightControls, setShowFlightControls] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('tbm850_zoom_flight_controls');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const toggleFlightControls = () => {
    setShowFlightControls((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('tbm850_zoom_flight_controls', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [normalSvgDims, setNormalSvgDims] = useState<{ w: number; h: number }>({
    w: BASE_PFD_W,
    h: BASE_PFD_H,
  });
  const [zoomedSvgDims, setZoomedSvgDims] = useState<{ w: number; h: number }>({
    w: BASE_PFD_W,
    h: BASE_PFD_H,
  });
  const normalBezelRef = useRef<HTMLDivElement | null>(null);
  const zoomedBezelRef = useRef<HTMLDivElement | null>(null);
  const iasTrendRef = useRef<{ ias: number; t: number; rate: number } | null>(null);
  const iasTrendTimerRef = useRef<number | null>(null);
  const [iasTrendKts, setIasTrendKts] = useState(0);

  useEffect(() => {
    const now = performance.now();
    const prev = iasTrendRef.current;
    if (!prev) {
      iasTrendRef.current = { ias: telemetry.ias, t: now, rate: 0 };
      return;
    }
    const dt = (now - prev.t) / 1000;
    if (dt >= 2.0) {
      iasTrendRef.current = { ias: telemetry.ias, t: now, rate: 0 };
      setIasTrendKts(0);
      return;
    }
    if (dt >= 0.03) {
      const rawRate = Math.max(-6, Math.min(6, (telemetry.ias - prev.ias) / dt));
      const alpha = Math.min(1, dt / 0.65);
      const smoothed = prev.rate + (rawRate - prev.rate) * alpha;
      iasTrendRef.current = { ias: telemetry.ias, t: now, rate: smoothed };
      const delta6s = smoothed * 6;
      const clamped = Math.abs(delta6s) < 0.8 ? 0 : Math.max(-35, Math.min(35, delta6s));
      setIasTrendKts((old) => (Math.abs(old - clamped) >= 0.4 || (clamped === 0 && old !== 0) ? clamped : old));
      if (iasTrendTimerRef.current !== null) {
        window.clearTimeout(iasTrendTimerRef.current);
      }
      iasTrendTimerRef.current = window.setTimeout(() => {
        if (iasTrendRef.current) iasTrendRef.current.rate = 0;
        setIasTrendKts(0);
      }, 1200);
    }
  }, [telemetry.ias]);

  useEffect(() => {
    return () => {
      if (iasTrendTimerRef.current !== null) {
        window.clearTimeout(iasTrendTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isPfdZoomed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPfdZoomed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPfdZoomed]);

  useEffect(() => {
    if (section !== 'displays' || !telemetry.efis.efisMaster) return;

    const updateDims = (
      el: HTMLDivElement | null,
      setter: React.Dispatch<React.SetStateAction<{ w: number; h: number }>>,
    ) => {
      if (!el) return;
      const next = computePfdViewBox(el.clientWidth, el.clientHeight);
      setter((prev) =>
        Math.abs(prev.w - next.w) > 0.4 || Math.abs(prev.h - next.h) > 0.4 ? next : prev,
      );
    };

    updateDims(normalBezelRef.current, setNormalSvgDims);
    if (isPfdZoomed) updateDims(zoomedBezelRef.current, setZoomedSvgDims);

    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const target = entry.target as HTMLDivElement;
        const { width, height } = entry.contentRect;
        const next = computePfdViewBox(width || target.clientWidth, height || target.clientHeight);
        if (target === normalBezelRef.current) {
          setNormalSvgDims((prev) =>
            Math.abs(prev.w - next.w) > 0.4 || Math.abs(prev.h - next.h) > 0.4 ? next : prev,
          );
        } else if (target === zoomedBezelRef.current) {
          setZoomedSvgDims((prev) =>
            Math.abs(prev.w - next.w) > 0.4 || Math.abs(prev.h - next.h) > 0.4 ? next : prev,
          );
        }
      }
    });

    if (normalBezelRef.current) observer.observe(normalBezelRef.current);
    if (isPfdZoomed && zoomedBezelRef.current) observer.observe(zoomedBezelRef.current);

    return () => observer.disconnect();
  }, [section, telemetry.efis.efisMaster, isPfdZoomed]);

  const headingStr = String(((Math.round(telemetry.heading) % 360) + 360) % 360).padStart(3, '0');
  const navSource = telemetry.efis.ehsiSource;
  const isGpsHsi = navSource === 'GPS' || navSource === 'RNAV';
  const isVor2Hsi = navSource === 'NAV2' || navSource === 'VOR2';
  const crsVal = isGpsHsi
    ? (telemetry.autopilot.gpsDesiredTrack ?? 274)
    : isVor2Hsi
      ? telemetry.autopilot.obi2
      : telemetry.autopilot.obi1;
  const crsStr = String(Math.round(crsVal)).padStart(3, '0');
  const hdgBugRel = telemetry.autopilot.targetHdg - telemetry.heading;
  const crsRel = crsVal - telemetry.heading;
  const altStr = Math.round(telemetry.altitude).toLocaleString('fr-FR');
  const vsPrefix = telemetry.vs > 0 ? '+' : '';
  const test = telemetry.warnings.testActive;
  const dimClass = telemetry.warnings.annunciatorDim ? 'opacity-65' : 'opacity-100';

  const syncedSet = useMemo(
    () => (isLiveMode ? new Set(telemetry.syncedLvars || []) : null),
    [isLiveMode, telemetry.syncedLvars],
  );
  const hasLv = (name: string) => (syncedSet ? syncedSet.has(name) : true);
  const busPowered = !isLiveMode || telemetry.electrical.busVolts >= 10;
  const hasFuelLoaded =
    !isLiveMode || telemetry.engine.fuelLeftGal + telemetry.engine.fuelRightGal > 0.5;
  const genOnline =
    telemetry.engine.ngPercent > 50 &&
    (telemetry.electrical.generatorSwitch === 1 ||
      (!hasLv('BKSQ_GeneratorSwitch') && telemetry.electrical.busVolts >= 26.2));

  const redLamps: LampDef[] = [
    { label: 'ITT', severity: 'red', active: busPowered && telemetry.engine.ittCelsius > 850 },
    {
      label: 'TRQ',
      severity: 'red',
      active:
        busPowered &&
        telemetry.engine.torquePercent > (telemetry.engine.mode850 ? 121.4 : 100),
    },
    { label: 'CHIP', severity: 'red', active: false },
    {
      label: 'FUEL OFF',
      severity: 'red',
      active: busPowered && hasFuelLoaded && telemetry.engine.fuelTank === 'OFF',
    },
    {
      label: 'FUEL PRESS',
      severity: 'red',
      active:
        busPowered &&
        telemetry.engine.ngPercent > 52 &&
        telemetry.engine.fuelPressurePsi < 10,
    },
    {
      label: 'OIL PRESS',
      severity: 'red',
      active: busPowered && telemetry.engine.oilPressurePsi < 60 && telemetry.engine.ngPercent > 52,
    },
    { label: 'PARK BRAKE', severity: 'red', active: busPowered && telemetry.parkingBrake },
    { label: 'BLEED TEMP', severity: 'red', active: false },
    {
      label: 'CAB PRESS',
      severity: 'red',
      active:
        busPowered &&
        (telemetry.cabin.pressurizationDiffPsi > 6.25 ||
          (telemetry.altitude > 10500 && telemetry.cabin.pressurizationAlt > 10000)),
    },
    {
      label: 'DOOR',
      severity: 'red',
      active:
        busPowered &&
        (telemetry.utility.pilotDoorOpen ||
          telemetry.utility.aftDoorOpen ||
          telemetry.utility.baggageDoorOpen),
    },
    {
      label: 'FLAPS',
      severity: 'red',
      active:
        busPowered &&
        telemetry.flapsPos > 0 &&
        telemetry.ias > (telemetry.flapsPos === 2 ? 122 : 178),
    },
    {
      label: 'OXYGEN',
      severity: 'red',
      active:
        busPowered &&
        hasLv('var_oxygenMaster') &&
        !telemetry.cabin.oxygenMaster &&
        telemetry.cabin.pressurizationAlt > 10000,
    },
  ];

  const amberLamps: LampDef[] = [
    {
      label: 'STARTER',
      severity: 'amber',
      active: busPowered && telemetry.engine.starter,
    },
    {
      label: 'IGNITION',
      severity: 'amber',
      active:
        busPowered &&
        (telemetry.engine.ignition === 2 ||
          (telemetry.engine.ignition === 1 && telemetry.engine.starter)),
    },
    {
      label: 'BLEED OFF',
      severity: 'amber',
      active: busPowered && hasLv('var_bleedState') && telemetry.cabin.bleedAir === 0,
    },
    {
      label: 'PITOT 1',
      severity: 'amber',
      active: busPowered && hasLv('var_PitotHeat_L') && !telemetry.deice.pitot1,
    },
    {
      label: 'PITOT 2',
      severity: 'amber',
      active: busPowered && hasLv('var_PitotHeat_R') && !telemetry.deice.pitot2Stall,
    },
    {
      label: 'STALL HTR',
      severity: 'amber',
      active: busPowered && hasLv('var_PitotHeat_R') && !telemetry.deice.pitot2Stall,
    },
    {
      label: 'INERT SEP',
      severity: 'amber',
      active: busPowered && telemetry.deice.inertialSep,
    },
    {
      label: 'VACUUM LO',
      severity: 'amber',
      active:
        busPowered &&
        telemetry.engine.ngPercent > 52 &&
        telemetry.vacuumInHg > 0.05 &&
        telemetry.vacuumInHg < 4.0,
    },
    {
      label: 'BAT OFF',
      severity: 'amber',
      active: busPowered && hasLv('BKSQ_SourceSwitch') && telemetry.electrical.sourceSwitch === 0,
    },
    {
      label: 'MAIN GEN',
      severity: 'amber',
      active: busPowered && telemetry.engine.ngPercent > 52 && !genOnline,
    },
    {
      label: 'LO VOLT',
      severity: 'amber',
      active: busPowered && telemetry.electrical.busVolts > 0.5 && telemetry.electrical.busVolts < 23.5,
    },
    {
      label: 'GPU',
      severity: 'amber',
      active: busPowered && hasLv('BKSQ_SourceSwitch') && telemetry.electrical.sourceSwitch === 2,
    },
    {
      label: 'AUX BP ON',
      severity: 'amber',
      active: busPowered && telemetry.engine.auxBoostPump === 1,
    },
    {
      label: 'FUEL L LO',
      severity: 'amber',
      active: busPowered && hasFuelLoaded && telemetry.engine.fuelLeftGal < 9.5,
    },
    {
      label: 'FUEL R LO',
      severity: 'amber',
      active: busPowered && hasFuelLoaded && telemetry.engine.fuelRightGal < 9.5,
    },
    {
      label: 'AUTO SEL',
      severity: 'amber',
      active: busPowered && hasLv('var_AutoFuelSelectorSwitch') && !telemetry.engine.autoFuelSelector,
    },
    { label: 'BETA', severity: 'amber', active: busPowered && telemetry.engine.reverseThrust },
  ];

  const tqLimit = telemetry.engine.mode850 ? 121.4 : 100;
  const activeLatMode = telemetry.autopilot.aprMode
    ? 'APR'
    : telemetry.autopilot.bcMode
      ? 'BC'
      : telemetry.autopilot.navMode
        ? 'NAV'
        : telemetry.autopilot.hdgHold
          ? 'HDG'
          : 'ROL';
  const activeVertMode = telemetry.autopilot.altHold
    ? 'ALT'
    : telemetry.autopilot.flcMode
      ? 'IAS'
      : telemetry.autopilot.vsHold
        ? 'VS'
        : 'PIT';

  return (
    <div
      className={
        section === 'displays'
          ? 'flex-1 min-h-0 h-full flex flex-col'
          : section === 'alerts'
            ? 'flex-1 min-h-0 h-full flex flex-col'
            : 'space-y-2.5 flex-1 flex flex-col'
      }
    >
      {/* Glareshield Master Warning / Caution + 29-Lamp Annunciator Strip */}
      {section !== 'displays' && (
      <div className={`rounded-xl border-2 border-[#0A0D12] bg-gradient-to-b from-[#171B22] to-[#0C0F14] p-2 sm:p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_24px_rgba(0,0,0,0.65)] ${section === 'alerts' ? 'flex-1 min-h-0 flex flex-col' : ''}`}>
        <div className={`grid grid-cols-12 gap-2 items-stretch ${section === 'alerts' ? 'flex-1 min-h-0' : ''}`}>
          {/* Raised Master Warning / Caution Pushbuttons */}
          <div className="col-span-4 sm:col-span-3 flex flex-col gap-2 min-h-0">
            <button
              type="button"
              onClick={() =>
                sendCommand({
                  action: 'MASTER_WARNING_RESET',
                  rpn: '0 (>L:var_masterWarningLatching)',
                  label: 'Master Warning Reset',
                })
              }
              className={`cockpit-key flex-1 min-h-[44px] rounded-md border-2 font-mono-avionics text-xs sm:text-sm md:text-lg lg:text-xl font-extrabold tracking-widest uppercase transition-all ${
                telemetry.warnings.masterWarning || test
                  ? 'border-red-300 bg-red-600 text-white shadow-[0_0_20px_rgba(239,68,68,0.85)] animate-pulse'
                  : 'border-red-950 bg-[#261113] text-red-900/75'
              }`}
            >
              WARNING
            </button>
            <button
              type="button"
              onClick={() =>
                sendCommand({
                  action: 'MASTER_CAUTION_RESET',
                  rpn: '0 (>L:var_masterCautionLatching)',
                  label: 'Master Caution Reset',
                })
              }
              className={`cockpit-key flex-1 min-h-[44px] rounded-md border-2 font-mono-avionics text-xs sm:text-sm md:text-lg lg:text-xl font-extrabold tracking-widest uppercase transition-all ${
                telemetry.warnings.masterCaution || test
                  ? 'border-amber-200 bg-amber-500 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.75)]'
                  : 'border-amber-950 bg-[#241B0D] text-amber-900/75'
              }`}
            >
              CAUTION
            </button>
          </div>

          {/* Recessed Dark-Tinted 29-Lamp Glareshield Annunciator Slab */}
          <div className={`col-span-8 sm:col-span-9 tbm-glass rounded-md border border-slate-800 p-1.5 sm:p-2 flex flex-col justify-center gap-1.5 min-h-0 ${dimClass} transition-opacity`}>
            <div className="grid grid-cols-4 sm:grid-cols-6 sm:grid-rows-2 gap-1.5 flex-[2] min-h-0 items-stretch">
              {redLamps.map((lamp) => {
                const lit = lamp.active || test;
                return (
                  <div
                    key={lamp.label}
                    className={`rounded-[4px] border px-1.5 py-1 flex items-center justify-center text-center font-mono-avionics text-[8.5px] sm:text-[10px] md:text-[12px] lg:text-[13px] font-bold tracking-tight whitespace-nowrap truncate ${
                      lit
                        ? 'border-red-300/90 bg-red-600/85 text-white shadow-[0_0_10px_rgba(239,68,68,0.75)]'
                        : 'border-white/[0.05] bg-[#0B0E12] text-[#353C49]'
                    }`}
                  >
                    {lamp.label}
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-6 sm:grid-rows-3 gap-1.5 flex-[3] min-h-0 items-stretch">
              {amberLamps.map((lamp) => {
                const lit = lamp.active || test;
                return (
                  <div
                    key={lamp.label}
                    className={`rounded-[4px] border px-1.5 py-1 flex items-center justify-center text-center font-mono-avionics text-[8.5px] sm:text-[10px] md:text-[12px] lg:text-[13px] font-bold tracking-tight whitespace-nowrap truncate ${
                      lit
                        ? 'border-amber-200/90 bg-amber-500/85 text-slate-950 shadow-[0_0_10px_rgba(251,191,36,0.7)]'
                        : 'border-white/[0.05] bg-[#0B0E12] text-[#353C49]'
                    }`}
                  >
                    {lamp.label}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Unified EFIS EFS 40 View (Page Vol) or Classic Dual-CRT Stack (Overview) */}
      {section !== 'alerts' && (() => {
        const isUnifiedPfd = section === 'displays';
        const iasRounded = Math.round(telemetry.ias);
        const pitchClamped = Math.max(-45, Math.min(45, telemetry.pitch));
        const pxPerDeg = 3.6;
        const pitchPx = pitchClamped * pxPerDeg;
        const isGpsSource = navSource === 'GPS';
        const isRnavSource = navSource === 'RNAV';
        const isVor2Source = navSource === 'NAV2' || navSource === 'VOR2';
        const isAdfSource = navSource === 'ADF';
        const isMagentaSource = isGpsSource || isRnavSource;
        const cdiColor = isAdfSource ? '#38BDF8' : isMagentaSource ? '#E879F9' : '#22C55E';
        const cdiBorder = isAdfSource
          ? 'rgba(56,189,248,0.55)'
          : isMagentaSource
            ? 'rgba(232,121,249,0.55)'
            : 'rgba(34,197,94,0.55)';
        const cdiValid = telemetry.efis.cdiValid ?? !isLiveMode;
        const cdiDev = Math.max(-1, Math.min(1, telemetry.efis.cdiDeviation ?? 0));
        const cdiPx = cdiDev * 20;
        const cdiPxSmall = cdiDev * 22;
        const cdiToFrom = telemetry.efis.cdiToFrom ?? (cdiValid ? 1 : 0);
        const cdiHasLoc = Boolean(telemetry.efis.cdiHasLocalizer) && !isMagentaSource && !isAdfSource;
        const gsValid = Boolean(telemetry.efis.gsValid);
        const gsDev = Math.max(-1, Math.min(1, telemetry.efis.gsDeviation ?? 0));
        const gsIsGps = Boolean(telemetry.efis.gsIsGps ?? isMagentaSource);
        const gsColor = gsIsGps ? '#E879F9' : '#22C55E';
        const showGsScale = gsValid || cdiHasLoc || telemetry.autopilot.aprMode;
        const { next: nextNavSource, rpn: nextNavRpn } = nextCdiTransition(navSource);
        const vsClamped = Math.max(-2200, Math.min(2200, telemetry.vs));
        const targetVsClamped = Math.max(-2200, Math.min(2200, telemetry.autopilot.targetVs));
        const hasRealFd =
          typeof telemetry.autopilot.fdPitch === 'number' &&
          typeof telemetry.autopilot.fdBank === 'number';
        const fdBankOffset = hasRealFd
          ? Math.max(-25, Math.min(25, telemetry.autopilot.fdBank! - telemetry.bank))
          : Math.max(-18, Math.min(18, -telemetry.bank * 0.45));
        const fdPitchOffset = hasRealFd
          ? Math.max(-42, Math.min(42, -(telemetry.autopilot.fdPitch! - telemetry.pitch) * pxPerDeg))
          : Math.max(-14, Math.min(14, (telemetry.vs - (telemetry.autopilot.vsHold ? telemetry.autopilot.targetVs : 0)) / 180));

        const iasBase = Math.floor(telemetry.ias / 5) * 5;
        const altBase = Math.floor(telemetry.altitude / 20) * 20;

        const compassRoseSvg = (svgClass: string) => (
          <svg viewBox="0 0 180 180" className={svgClass} aria-label={tr('Rose des caps HSI', 'HSI compass rose')}>
            <circle cx="90" cy="90" r="82" fill="rgba(4,7,12,0.72)" stroke="rgba(148,163,184,0.35)" strokeWidth="1.2" />
            <polygon points="90,5 85,14 95,14" fill="#FFFFFF" />
            <g transform={`rotate(${-telemetry.heading} 90 90)`}>
              <circle cx="90" cy="90" r="70" fill="none" stroke="#94A3B8" strokeWidth="1.2" opacity="0.6" />
              {Array.from({ length: 36 }).map((_, i) => {
                const deg = i * 10;
                const major = deg % 30 === 0;
                return (
                  <g key={deg} transform={`rotate(${deg} 90 90)`}>
                    <line
                      x1="90"
                      y1="20"
                      x2="90"
                      y2={major ? 29 : 25}
                      stroke="#E2E8F0"
                      strokeWidth={major ? 1.8 : 1}
                    />
                    {major && (
                      <text
                        x="90"
                        y="40"
                        textAnchor="middle"
                        fill="#F8FAFC"
                        fontSize="9"
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="700"
                      >
                        {compassLabel(deg)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
            <g transform={`rotate(${hdgBugRel} 90 90)`}>
              <path
                d="M 83 18 L 83 24 L 87 24 L 90 21 L 93 24 L 97 24 L 97 18 Z"
                fill="#38BDF8"
              />
            </g>
            <g transform={`rotate(${crsRel} 90 90)`}>
              {isAdfSource ? (
                /* G1000 ADF Bearing Pointer (cyan thin RMI arrow, no deviation dots) */
                <>
                  <line x1="90" y1="26" x2="90" y2="146" stroke={cdiColor} strokeWidth="2" />
                  <polygon points="90,22 85,32 95,32" fill="none" stroke={cdiColor} strokeWidth="1.8" />
                  <circle cx="90" cy="149" r="3" fill="none" stroke={cdiColor} strokeWidth="1.6" />
                </>
              ) : isVor2Source ? (
                /* G1000 VOR2 double-line green CDI */
                <>
                  <line x1="87.5" y1="34" x2="87.5" y2="62" stroke={cdiColor} strokeWidth="1.6" />
                  <line x1="92.5" y1="34" x2="92.5" y2="62" stroke={cdiColor} strokeWidth="1.6" />
                  <polygon points="90,24 84,35 96,35" fill="none" stroke={cdiColor} strokeWidth="1.8" />
                  {cdiValid && (
                    <>
                      <line x1={87.5 + cdiPxSmall} y1="68" x2={87.5 + cdiPxSmall} y2="112" stroke={cdiColor} strokeWidth="1.8" />
                      <line x1={92.5 + cdiPxSmall} y1="68" x2={92.5 + cdiPxSmall} y2="112" stroke={cdiColor} strokeWidth="1.8" />
                    </>
                  )}
                  <line x1="87.5" y1="118" x2="87.5" y2="152" stroke={cdiColor} strokeWidth="1.6" />
                  <line x1="92.5" y1="118" x2="92.5" y2="152" stroke={cdiColor} strokeWidth="1.6" />
                  {[-22, -11, 11, 22].map((dx) => (
                    <circle key={dx} cx={90 + dx} cy="90" r="1.8" fill="#E2E8F0" opacity="0.7" />
                  ))}
                </>
              ) : isRnavSource ? (
                /* G1000 RNAV magenta dashed course with diamond scale */
                <>
                  <line x1="90" y1="32" x2="90" y2="62" stroke={cdiColor} strokeWidth="2.2" strokeDasharray="4 2.5" />
                  <polygon points="90,23 84.5,33 95.5,33" fill={cdiColor} />
                  <polygon points="90,27 87.5,31.5 92.5,31.5" fill="#05080D" />
                  {cdiValid && (
                    <line x1={90 + cdiPxSmall} y1="68" x2={90 + cdiPxSmall} y2="112" stroke={cdiColor} strokeWidth="2.8" />
                  )}
                  <line x1="90" y1="118" x2="90" y2="152" stroke={cdiColor} strokeWidth="2" strokeDasharray="4 2.5" />
                  {[-22, -11, 11, 22].map((dx) => (
                    <polygon
                      key={dx}
                      points={`${90 + dx},87.5 ${92.5 + dx},90 ${90 + dx},92.5 ${87.5 + dx},90`}
                      fill="none"
                      stroke="#E879F9"
                      strokeWidth="1.1"
                    />
                  ))}
                </>
              ) : (
                /* G1000 NAV1 (green) / GPS (magenta) single-line solid CDI */
                <>
                  <line x1="90" y1="30" x2="90" y2="62" stroke={cdiColor} strokeWidth="2.5" />
                  <polygon points="90,26 85,35 95,35" fill={cdiColor} />
                  {cdiValid && (
                    <line x1={90 + cdiPxSmall} y1="68" x2={90 + cdiPxSmall} y2="112" stroke={cdiColor} strokeWidth="2.8" />
                  )}
                  <line x1="90" y1="118" x2="90" y2="152" stroke={cdiColor} strokeWidth="2.5" />
                  {[-22, -11, 11, 22].map((dx) => (
                    <circle key={dx} cx={90 + dx} cy="90" r="1.8" fill="#E2E8F0" opacity="0.7" />
                  ))}
                </>
              )}
            </g>
            <g stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round">
              <line x1="90" y1="81" x2="90" y2="99" />
              <line x1="80" y1="90" x2="100" y2="90" />
              <line x1="86" y1="97" x2="94" y2="97" />
            </g>
          </svg>
        );

        if (isUnifiedPfd) {
          const pitchRungs = [
            -30, -25, -20, -15, -10, -7.5, -5, -2.5,
            2.5, 5, 7.5, 10, 15, 20, 25, 30,
          ];
          const bankMarks = [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60];
          const renderPfdSvg = (zoomed: boolean) => {
            const idPfx = zoomed ? 'z-' : '';
            const { w: vbW, h: vbH } = zoomed ? zoomedSvgDims : normalSvgDims;
            const cx = vbW / 2;
            const extraH = Math.max(0, vbH - BASE_PFD_H);
            const attY = 106 + Math.round(extraH * 0.35);
            const hsiCy = 252 + extraH;
            const tapeTop = 46;
            const tapeBot = 294 + extraH;
            const tapeH = tapeBot - tapeTop;
            const tapeMidY = 172 + Math.round(extraH / 2);
            const altX = vbW - 88;
            const vsiX = vbW - 24;
            const vsiTop = 62;
            const vsiH = 220 + extraH;
            const vsiMidY = vsiTop + vsiH / 2;
            const vsiHalf = vsiH / 2 - 16;
            const vsPointerY = vsiMidY - (vsClamped / 2200) * vsiHalf;
            const targetVsY = vsiMidY - (targetVsClamped / 2200) * vsiHalf;
            const targetAltY = tapeMidY - (telemetry.autopilot.targetAlt - telemetry.altitude) * 0.36;
            const targetIasY = tapeMidY - (telemetry.autopilot.targetIas - telemetry.ias) * 2.6;
            const ladderX = 72;
            const ladderW = Math.max(120, altX - 76);
            const ladderH = Math.max(120, hsiCy - 88 - 30);

            const aglVal = Math.max(0, Math.round(telemetry.agl ?? 0));
            const groundAlt = telemetry.altitude - (telemetry.agl ?? 0);
            const groundY = tapeMidY - (groundAlt - telemetry.altitude) * 0.36;
            const dhVal = telemetry.efis.decisionHeight;
            const raltTest = telemetry.efis.raltMode === 'TEST';
            const showRa = aglVal <= 2500 || raltTest;
            const atMinima = raltTest || (dhVal > 0 && aglVal > 5 && aglVal <= dhVal);
            const nearMinima = !atMinima && dhVal > 0 && aglVal > dhVal && aglVal <= dhVal + 100;
            const dhMslY = dhVal > 0 ? tapeMidY - (groundAlt + dhVal - telemetry.altitude) * 0.36 : -999;

            const vMaxLimit = telemetry.flapsPos === 2 ? 122 : telemetry.flapsPos === 1 ? 178 : 266;
            const vLowLimit = telemetry.flapsPos === 2 ? 65 : telemetry.flapsPos === 1 ? 72 : 80;
            const iasOverspeed = telemetry.ias > vMaxLimit;
            const iasLowSpeed = aglVal > 100 && telemetry.ias > 25 && telemetry.ias < vLowLimit;

            const altDiff = Math.abs(telemetry.autopilot.targetAlt - telemetry.altitude);
            const apOrFd = telemetry.autopilot.master || telemetry.autopilot.fd;
            const altDevWarning =
              telemetry.autopilot.master &&
              telemetry.autopilot.altHold &&
              altDiff > 200 &&
              altDiff <= 1000;
            const hasKasAltAlert = isLiveMode && hasLv('var_kas297b_AltAlert');
            const altAlertActive = hasKasAltAlert
              ? Boolean(telemetry.autopilot.altAlert || altDevWarning)
              : Boolean(
                  telemetry.autopilot.altAlert ||
                  altDevWarning ||
                  (apOrFd && telemetry.autopilot.targetAlt > 0 && aglVal > 50 && altDiff >= 200 && altDiff <= 1000),
                );
            const altCaptured = telemetry.autopilot.targetAlt > 0 && altDiff <= 200;

            const dmeMode = telemetry.radioStack.dmeMode ?? 0;
            const dmeLabel = dmeMode === 1 ? 'N1' : dmeMode === 2 ? 'HLD' : dmeMode === 3 ? 'N2' : 'OFF';
            const dmeHasDist =
              dmeMode !== 0 &&
              telemetry.radioStack.dmeHasNav !== false &&
              typeof telemetry.radioStack.dmeDistanceNm === 'number' &&
              telemetry.radioStack.dmeDistanceNm > 0;
            const dmeDistStr = dmeHasDist ? `${telemetry.radioStack.dmeDistanceNm!.toFixed(1)}` : '---';
            const dmeSpdStr =
              dmeHasDist && typeof telemetry.radioStack.dmeSpeedKts === 'number' && telemetry.radioStack.dmeSpeedKts > 0
                ? `${Math.round(telemetry.radioStack.dmeSpeedKts)}K`
                : '---';
            const dmeTimeStr =
              dmeHasDist && typeof telemetry.radioStack.dmeTimeMin === 'number' && telemetry.radioStack.dmeTimeMin >= 0
                ? `${Math.round(telemetry.radioStack.dmeTimeMin)}m`
                : '--';

            const halfIasSpan = Math.ceil((tapeH / 2) / 2.6 / 5) * 5 + 10;
            const iasTicks: number[] = [];
            for (let spd = iasBase - halfIasSpan; spd <= iasBase + halfIasSpan; spd += 5) {
              if (spd >= 0 && spd <= 340) iasTicks.push(spd);
            }

            const halfAltSpan = Math.ceil((tapeH / 2) / 0.36 / 20) * 20 + 40;
            const altTicks: number[] = [];
            for (let alt = altBase - halfAltSpan; alt <= altBase + halfAltSpan; alt += 20) {
              if (alt >= -1000 && alt <= 45000) altTicks.push(alt);
            }

            const isArcMode = Boolean(telemetry.efis.ehsiArcMode);

            return (
              <svg
                viewBox={`0 0 ${vbW} ${vbH}`}
                preserveAspectRatio="none"
                className="w-full h-full block font-mono-avionics"
                role="img"
                aria-label={tr('Écran EFIS Bendix/King EFS 40', 'Bendix/King EFS 40 EFIS display')}
              >
                <defs>
                  <linearGradient id={`${idPfx}g1000-sky`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#08327A" />
                    <stop offset="65%" stopColor="#1255B3" />
                    <stop offset="100%" stopColor="#2A80E6" />
                  </linearGradient>
                  <linearGradient id={`${idPfx}g1000-earth`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#855123" />
                    <stop offset="45%" stopColor="#5D3513" />
                    <stop offset="100%" stopColor="#321B08" />
                  </linearGradient>
                  <pattern
                    id={`${idPfx}alt-ground-hatch`}
                    width="6"
                    height="6"
                    patternUnits="userSpaceOnUse"
                    patternTransform="rotate(45)"
                  >
                    <rect width="6" height="6" fill="rgba(120,53,15,0.72)" />
                    <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(245,158,11,0.55)" strokeWidth="1.5" />
                  </pattern>
                  <clipPath id={`${idPfx}g1000-att-screen`}>
                    <rect x="0" y="26" width={vbW} height={vbH - 26} />
                  </clipPath>
                  <clipPath id={`${idPfx}g1000-ladder-zone`}>
                    <rect x={ladderX} y="30" width={ladderW} height={ladderH} />
                  </clipPath>
                  <clipPath id={`${idPfx}g1000-ias-clip`}>
                    <rect x="4" y={tapeTop} width="64" height={tapeH} />
                  </clipPath>
                  <clipPath id={`${idPfx}g1000-alt-clip`}>
                    <rect x={altX} y={tapeTop} width="62" height={tapeH} />
                  </clipPath>
                  <clipPath id={`${idPfx}g1000-hsi-arc-clip`}>
                    <rect x="128" y="182" width="204" height="140" rx="4" />
                  </clipPath>
                </defs>

                {/* 1. FULL-BLEED ARTIFICIAL HORIZON (Sky + Earth + Exact Pitch & Roll) */}
                <g clipPath={`url(#${idPfx}g1000-att-screen)`}>
                  <g transform={`translate(${cx}, ${attY}) rotate(${-telemetry.bank}) translate(0, ${pitchPx})`}>
                    <rect x="-1200" y="-1200" width="2400" height="1200" fill={`url(#${idPfx}g1000-sky)`} />
                    <rect x="-1200" y="0" width="2400" height="1200" fill={`url(#${idPfx}g1000-earth)`} />
                    <line x1="-1200" y1="0" x2="1200" y2="0" stroke="#FFFFFF" strokeWidth="2.2" />
                  </g>
                </g>

                {/* 2. CLIPPED G1000 PITCH LADDER (Moves identically with horizon) */}
                <g clipPath={`url(#${idPfx}g1000-ladder-zone)`}>
                  <g transform={`translate(${cx}, ${attY}) rotate(${-telemetry.bank}) translate(0, ${pitchPx})`}>
                    {pitchRungs.map((deg) => {
                      const y = -deg * pxPerDeg;
                      const isMajor = Math.abs(deg) % 10 === 0;
                      const isFive = Math.abs(deg) % 5 === 0 && !isMajor;
                      const halfW = isMajor ? 28 : isFive ? 15 : 6;
                      const isNeg = deg < 0;
                      return (
                        <g key={deg}>
                          <line
                            x1={-halfW}
                            y1={y}
                            x2={halfW}
                            y2={y}
                            stroke="#FFFFFF"
                            strokeWidth={isMajor ? 1.7 : 1.2}
                            strokeDasharray={isNeg && (isMajor || isFive) ? '4 2.5' : undefined}
                          />
                          {isMajor && (
                            <>
                              <text
                                x={-halfW - 4}
                                y={y + 3}
                                textAnchor="end"
                                fill="#FFFFFF"
                                fontSize="9"
                                fontWeight="700"
                                stroke="#000000"
                                strokeWidth="0.35"
                              >
                                {Math.abs(deg)}
                              </text>
                              <text
                                x={halfW + 4}
                                y={y + 3}
                                textAnchor="start"
                                fill="#FFFFFF"
                                fontSize="9"
                                fontWeight="700"
                                stroke="#000000"
                                strokeWidth="0.35"
                              >
                                {Math.abs(deg)}
                              </text>
                            </>
                          )}
                        </g>
                      );
                    })}
                    {/* Flight Path Vector (FPV / « oiseau ») aligned with horizon & pitch ladder */}
                    {telemetry.gs >= 35 && (() => {
                      const speedKts = Math.max(35, telemetry.gs);
                      const fpaRad = Math.atan2(telemetry.vs, speedKts * 101.269);
                      const fpaDeg = Math.max(-25, Math.min(25, (fpaRad * 180) / Math.PI));
                      const relWindRad = ((((telemetry.windDirDeg ?? 0) + 180 - telemetry.heading) * Math.PI) / 180);
                      const crossWindKts = (telemetry.windSpeedKts ?? 0) * Math.sin(relWindRad);
                      const driftDeg = (Math.atan2(crossWindKts, speedKts) * 180) / Math.PI;
                      const fpvX = Math.max(-54, Math.min(54, driftDeg * pxPerDeg));
                      const fpvY = -fpaDeg * pxPerDeg;
                      return (
                        <g
                          transform={`translate(${fpvX.toFixed(1)}, ${fpvY.toFixed(1)})`}
                          aria-label={`Vecteur de trajectoire FPV ${fpaDeg.toFixed(1)}°`}
                        >
                          <g fill="none" stroke="#000000" strokeWidth="3.2" strokeLinecap="round" opacity="0.75">
                            <circle cx="0" cy="0" r="4.2" />
                            <line x1="-11.5" y1="0" x2="-4.2" y2="0" />
                            <line x1="4.2" y1="0" x2="11.5" y2="0" />
                            <line x1="0" y1="-4.2" x2="0" y2="-9" />
                          </g>
                          <g fill="none" stroke="#34D399" strokeWidth="1.7" strokeLinecap="round">
                            <circle cx="0" cy="0" r="4.2" />
                            <line x1="-11.5" y1="0" x2="-4.2" y2="0" />
                            <line x1="4.2" y1="0" x2="11.5" y2="0" />
                            <line x1="0" y1="-4.2" x2="0" y2="-9" />
                          </g>
                        </g>
                      );
                    })()}
                  </g>
                </g>

                {/* 3. FIXED BANK ROLL SCALE ARC + ROTATING POINTER & SLIP/SKID */}
                <g>
                  <path
                    d={`M ${cx - 66 * Math.sin((60 * Math.PI) / 180)} ${attY - 66 * Math.cos((60 * Math.PI) / 180)} A 66 66 0 0 1 ${cx + 66 * Math.sin((60 * Math.PI) / 180)} ${attY - 66 * Math.cos((60 * Math.PI) / 180)}`}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="1.2"
                    opacity="0.85"
                  />
                  {/* 0° Fixed Inverted Triangle */}
                  <polygon points={`${cx},${attY - 66} ${cx - 4},${attY - 73} ${cx + 4},${attY - 73}`} fill="#FFFFFF" />
                  {bankMarks.map((deg) => {
                    const len = Math.abs(deg) === 30 || Math.abs(deg) === 60 ? 7 : 4.5;
                    return (
                      <g key={deg} transform={`rotate(${deg} ${cx} ${attY})`}>
                        {Math.abs(deg) === 45 ? (
                          <polygon points={`${cx},${attY - 66} ${cx - 2.5},${attY - 71} ${cx + 2.5},${attY - 71}`} fill="#FFFFFF" />
                        ) : (
                          <line
                            x1={cx}
                            y1={attY - 66 - len}
                            x2={cx}
                            y2={attY - 66}
                            stroke="#FFFFFF"
                            strokeWidth={Math.abs(deg) % 30 === 0 ? 1.6 : 1.1}
                          />
                        )}
                      </g>
                    );
                  })}
                  {/* Rotating Roll Pointer & Live Slip/Skid Bar (TURN COORDINATOR BALL) */}
                  <g transform={`rotate(${-telemetry.bank} ${cx} ${attY})`}>
                    <polygon points={`${cx},${attY - 65} ${cx - 4.5},${attY - 58} ${cx + 4.5},${attY - 58}`} fill="#FFFFFF" />
                    <rect
                      x={cx - 6 + Math.max(-1, Math.min(1, telemetry.slipSkid ?? 0)) * 18}
                      y={attY - 56.5}
                      width="12"
                      height="2.6"
                      rx="0.6"
                      fill="#FFFFFF"
                      stroke="#000000"
                      strokeWidth="0.4"
                    />
                  </g>
                </g>

                {/* 4. GARMIN G1000 FLIGHT DIRECTOR (MAGENTA V-BAR) & YELLOW AIRCRAFT CHEVRON */}
                <g>
                  {telemetry.autopilot.fd && (
                    <g transform={`translate(${cx}, ${attY + fdPitchOffset}) rotate(${fdBankOffset}) translate(${-cx}, ${-attY})`}>
                      <polygon
                        points={`${cx - 40},${attY + 7} ${cx},${attY - 4.5} ${cx + 40},${attY + 7} ${cx + 33},${attY + 9.5} ${cx},${attY - 0.5} ${cx - 33},${attY + 9.5}`}
                        fill="#E879F9"
                        stroke="#4A044E"
                        strokeWidth="0.9"
                      />
                    </g>
                  )}
                  {/* Fixed Yellow Horizon Wing Tabs */}
                  <rect x={cx - 62} y={attY - 1.5} width="18" height="3.2" fill="#FACC15" stroke="#000000" strokeWidth="0.7" />
                  <rect x={cx + 44} y={attY - 1.5} width="18" height="3.2" fill="#FACC15" stroke="#000000" strokeWidth="0.7" />
                  {/* Fixed Yellow Single-Cue Aircraft Delta (Apex at exact center) */}
                  <polygon
                    points={`${cx - 23},${attY + 11} ${cx},${attY} ${cx + 23},${attY + 11} ${cx + 15},${attY + 11} ${cx},${attY + 4} ${cx - 15},${attY + 11}`}
                    fill="#FACC15"
                    stroke="#000000"
                    strokeWidth="0.9"
                  />
                  {/* Marker Beacon Annunciator (O / M / I) */}
                  {telemetry.markerBeacon && (() => {
                    const mb = telemetry.markerBeacon;
                    const mbFill = mb === 'O' ? '#0284C7' : mb === 'M' ? '#F59E0B' : '#FFFFFF';
                    const mbStroke = mb === 'O' ? '#7DD3FC' : mb === 'M' ? '#FEF08A' : '#CBD5E1';
                    const mbText = mb === 'O' ? '#FFFFFF' : '#030508';
                    return (
                      <g aria-label={`Balise Marker ${mb}`} className="animate-pulse">
                        <circle
                          cx={altX - 16}
                          cy={40}
                          r="9"
                          fill={mbFill}
                          stroke={mbStroke}
                          strokeWidth="1.4"
                        />
                        <text
                          x={altX - 16}
                          y={43.5}
                          textAnchor="middle"
                          fill={mbText}
                          fontSize="10.5"
                          fontWeight="900"
                        >
                          {mb}
                        </text>
                      </g>
                    );
                  })()}
                  {/* Radio Altimeter (AGL) & MINIMA Alert under horizon */}
                  {showRa && (
                    <g aria-label={tr('Radio-altimètre', 'Radio altimeter')}>
                      {atMinima && (
                        <g className="animate-pulse">
                          <rect
                            x={cx - 26}
                            y={hsiCy - 117}
                            width="52"
                            height="13"
                            rx="2"
                            fill="#DC2626"
                            stroke="#FEF08A"
                            strokeWidth="0.9"
                          />
                          <text
                            x={cx}
                            y={hsiCy - 107.5}
                            textAnchor="middle"
                            fill="#FFFFFF"
                            fontSize="8"
                            fontWeight="900"
                            letterSpacing="0.5"
                          >
                            MINIMA
                          </text>
                        </g>
                      )}
                      <rect
                        x={cx - 30}
                        y={hsiCy - 102}
                        width="60"
                        height="14.5"
                        rx="2"
                        fill={atMinima ? 'rgba(69,10,10,0.92)' : 'rgba(5,9,15,0.88)'}
                        stroke={atMinima ? '#F87171' : nearMinima ? '#FBBF24' : 'rgba(255,255,255,0.38)'}
                        strokeWidth={atMinima || nearMinima ? '1.2' : '0.8'}
                      />
                      <text
                        x={cx - 26}
                        y={hsiCy - 92}
                        fill={atMinima ? '#FCA5A5' : '#94A3B8'}
                        fontSize="7"
                        fontWeight="800"
                      >
                        RA
                      </text>
                      <text
                        x={cx + 26}
                        y={hsiCy - 91.5}
                        textAnchor="end"
                        fill={atMinima ? '#FCA5A5' : nearMinima ? '#FDE047' : '#FFFFFF'}
                        fontSize="9.5"
                        fontWeight="800"
                      >
                        {raltTest ? 'TST' : `${aglVal}`}
                      </text>
                    </g>
                  )}
                </g>

                {/* 5. TOP GARMIN G1000 FMA & NAV/COM SCOREBOARD BAR (y = 0..26) */}
                <g>
                  <rect x="0" y="0" width={vbW} height="26" fill="#060A10" />
                  <line x1="0" y1="26" x2={vbW} y2="26" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />

                  {/* Left: Active NAV1/COM1 ↔ NAV2/COM2 (tap to toggle 1/2) */}
                  <g
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowRadio2((v) => !v);
                    }}
                    className="cursor-pointer"
                  >
                    <title>{tr('Cliquer pour basculer NAV1/COM1 ↔ NAV2/COM2', 'Click to toggle NAV1/COM1 ↔ NAV2/COM2')}</title>
                    <rect x="2" y="2" width={Math.max(76, cx - 146)} height="22" rx="2" fill="rgba(15,23,42,0.55)" stroke="rgba(255,255,255,0.12)" strokeWidth="0.6" />
                    <text x="6" y="10.5" fill={showRadio2 ? '#FBBF24' : '#38BDF8'} fontSize="7.5" fontWeight="700">
                      {showRadio2 ? 'NAV2' : 'NAV1'}
                    </text>
                    <text x="29" y="10.5" fill="#E2E8F0" fontSize="8" fontWeight="700">
                      {showRadio2 ? telemetry.radioStack.nav2.active : telemetry.radioStack.nav1.active}
                    </text>
                    <text x="6" y="21" fill="#94A3B8" fontSize="7.5" fontWeight="700">
                      {showRadio2 ? 'COM2' : 'COM1'}
                    </text>
                    <text x="29" y="21" fill="#34F5A4" fontSize="8" fontWeight="700">
                      {showRadio2 ? telemetry.radioStack.com2.active : telemetry.radioStack.com1.active}
                    </text>
                    <text x={cx - 148} y="10.5" textAnchor="end" fill="#64748B" fontSize="6.5" fontWeight="800">
                      {showRadio2 ? '2/2' : '1/2'}
                    </text>
                  </g>

                  {/* Center FMA Scoreboard (3 compartments) */}
                  <line x1={cx - 142} y1="2" x2={cx - 142} y2="24" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
                  <line x1={cx - 54} y1="2" x2={cx - 54} y2="24" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
                  <line x1={cx + 22} y1="2" x2={cx + 22} y2="24" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
                  <line x1={cx + 140} y1="2" x2={cx + 140} y2="24" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />

                  {/* Lateral Mode + GS Armed/Captured / HALF BNK / GPS-VLOC badge */}
                  <text
                    x={cx - 98}
                    y="12"
                    textAnchor="middle"
                    fill={apOrFd ? '#22C55E' : '#475569'}
                    fontSize="10"
                    fontWeight="800"
                  >
                    {apOrFd ? activeLatMode : '---'}
                  </text>
                  <text
                    x={cx - 98}
                    y="22"
                    textAnchor="middle"
                    fill={
                      telemetry.autopilot.aprMode && gsValid
                        ? '#22C55E'
                        : telemetry.autopilot.aprMode
                          ? '#E2E8F0'
                          : telemetry.autopilot.halfBank
                            ? '#FBBF24'
                            : telemetry.radioStack.audio.gpsCdiMode === 'GPS'
                              ? '#E879F9'
                              : '#34D399'
                    }
                    fontSize="7"
                    fontWeight="800"
                  >
                    {telemetry.autopilot.aprMode
                      ? `${gsValid ? 'GS' : 'GS ARMED'}${telemetry.autopilot.halfBank ? ' · ½B' : ''}`
                      : telemetry.autopilot.halfBank
                        ? 'HALF BNK'
                        : `${telemetry.radioStack.audio.gpsCdiMode} · ${telemetry.efis.ehsiSource}`}
                  </text>

                  {/* AFCS Master / YD / FD */}
                  <text
                    x={cx - 34}
                    y="15"
                    textAnchor="middle"
                    fill={telemetry.autopilot.master ? '#22C55E' : '#475569'}
                    fontSize="10"
                    fontWeight="800"
                  >
                    AP
                  </text>
                  <text
                    x={cx - 13}
                    y="15"
                    textAnchor="middle"
                    fill={telemetry.autopilot.yawDamper ? '#22C55E' : '#475569'}
                    fontSize="10"
                    fontWeight="800"
                  >
                    YD
                  </text>
                  <text
                    x={cx + 7}
                    y="15"
                    textAnchor="middle"
                    fill={telemetry.autopilot.fd ? '#38BDF8' : '#475569'}
                    fontSize="10"
                    fontWeight="800"
                  >
                    FD
                  </text>

                  {/* Vertical Mode + Armed Altitude */}
                  <text
                    x={cx + 81}
                    y="12"
                    textAnchor="middle"
                    fill={apOrFd ? '#22C55E' : '#475569'}
                    fontSize="9.5"
                    fontWeight="800"
                  >
                    {!apOrFd
                      ? '---'
                      : activeVertMode === 'VS'
                        ? `VS ${telemetry.autopilot.targetVs >= 0 ? '+' : ''}${telemetry.autopilot.targetVs}`
                        : activeVertMode === 'IAS'
                          ? `IAS ${telemetry.autopilot.targetIas}`
                          : activeVertMode}
                  </text>
                  <text
                    x={cx + 81}
                    y="22"
                    textAnchor="middle"
                    fill={telemetry.autopilot.altCapture ? '#FBBF24' : telemetry.autopilot.altArmed ? '#FFFFFF' : '#64748B'}
                    fontSize="7"
                    fontWeight="700"
                  >
                    {telemetry.autopilot.altCapture ? 'ALT CAP' : telemetry.autopilot.altArmed ? 'ALTS' : 'ALT SEL'}
                  </text>

                  {/* Right: XPDR & Vacuum / Gear */}
                  <text x={vbW - 6} y="10.5" textAnchor="end" fill="#34F5A4" fontSize="8" fontWeight="700">
                    XPDR {telemetry.radioStack.xpdrCode} {telemetry.radioStack.xpdrMode}
                  </text>
                  <text x={vbW - 6} y="21.5" textAnchor="end" fill="#CBD5E1" fontSize="7.5" fontWeight="700">
                    VAC {telemetry.vacuumInHg.toFixed(1)} · {telemetry.gearDown ? 'GEAR DN' : 'GEAR UP'}
                  </text>
                </g>

                {/* 6. LEFT G1000 SCROLLING AIRSPEED TAPE (x = 4..68) */}
                <g>
                  {/* Top Cyan Speed Bug Box */}
                  <rect x="4" y="30" width="64" height="16" rx="2" fill="#070B12" stroke="rgba(255,255,255,0.28)" strokeWidth="0.9" />
                  <text x="10" y="41" fill="#38BDF8" fontSize="7.5" fontWeight="700">IAS</text>
                  <text x="63" y="41" textAnchor="end" fill="#38BDF8" fontSize="9.5" fontWeight="800">
                    {Math.round(telemetry.autopilot.targetIas)}
                  </text>

                  {/* Tape Translucent Backing */}
                  <rect x="4" y={tapeTop} width="64" height={tapeH} fill="rgba(6,10,16,0.62)" stroke="rgba(255,255,255,0.2)" strokeWidth="0.8" />

                  {/* Scrolling Scale + Dynamic V-Speed Color Bars */}
                  <g clipPath={`url(#${idPfx}g1000-ias-clip)`}>
                    {/* V-Speed Strips on right edge of tape (adapts Vfe to flaps position) */}
                    {(telemetry.flapsPos === 2
                      ? [
                          { min: 122, max: 350, color: '#EF4444' },
                          { min: 61, max: 122, color: '#22C55E' },
                          { min: 55, max: 122, color: '#FFFFFF', inset: true },
                        ]
                      : telemetry.flapsPos === 1
                        ? [
                            { min: 178, max: 350, color: '#EF4444' },
                            { min: 65, max: 178, color: '#22C55E' },
                            { min: 55, max: 122, color: '#FFFFFF', inset: true },
                          ]
                        : [
                            { min: 266, max: 350, color: '#EF4444' },
                            { min: 220, max: 266, color: '#FACC15' },
                            { min: 80, max: 220, color: '#22C55E' },
                            { min: 55, max: 122, color: '#FFFFFF', inset: true },
                          ]
                    ).map((band, idx) => {
                      const yTop = tapeMidY - (band.max - telemetry.ias) * 2.6;
                      const yBot = tapeMidY - (band.min - telemetry.ias) * 2.6;
                      return (
                        <rect
                          key={idx}
                          x={band.inset ? 60 : 63.5}
                          y={yTop}
                          width={band.inset ? 3 : 4}
                          height={Math.max(0, yBot - yTop)}
                          fill={band.color}
                          opacity={0.92}
                        />
                      );
                    })}

                    {/* Ticks & Numbers */}
                    {iasTicks.map((spd) => {
                      const y = tapeMidY - (spd - telemetry.ias) * 2.6;
                      const isTen = spd % 10 === 0;
                      return (
                        <g key={spd}>
                          <line
                            x1={isTen ? 50 : 54}
                            y1={y}
                            x2={60}
                            y2={y}
                            stroke="#E2E8F0"
                            strokeWidth={isTen ? 1.4 : 0.9}
                          />
                          {isTen && (
                            <text
                              x="47"
                              y={y + 3.5}
                              textAnchor="end"
                              fill="#F8FAFC"
                              fontSize="9.5"
                              fontWeight="700"
                            >
                              {spd}
                            </text>
                          )}
                        </g>
                      );
                    })}

                    {/* Cyan Airspeed Bug */}
                    {targetIasY >= tapeTop && targetIasY <= tapeBot && (
                      <polygon
                        points={`68,${targetIasY - 5} 61,${targetIasY - 5} 61,${targetIasY - 2} 64,${targetIasY} 61,${targetIasY + 2} 61,${targetIasY + 5} 68,${targetIasY + 5}`}
                        fill="#38BDF8"
                      />
                    )}
                    {/* 6-second IAS Trend Vector (magenta bar) */}
                    {iasTrendKts !== 0 && (() => {
                      const trendPx = Math.max(-72, Math.min(72, iasTrendKts * 2.6));
                      const y1 = tapeMidY;
                      const y2 = tapeMidY - trendPx;
                      return (
                        <line
                          x1="65.5"
                          y1={y1}
                          x2="65.5"
                          y2={y2}
                          stroke="#E879F9"
                          strokeWidth="2.8"
                          strokeLinecap="round"
                        />
                      );
                    })()}
                  </g>

                  {/* Center Black Pointer Box (red/amber cues on flap/Vmo overspeed or low-speed margin) */}
                  <polygon
                    points={`4,${tapeMidY - 14} 53,${tapeMidY - 14} 62,${tapeMidY} 53,${tapeMidY + 14} 4,${tapeMidY + 14}`}
                    fill={iasOverspeed ? '#450A0A' : iasLowSpeed ? '#422006' : '#030508'}
                    stroke={iasOverspeed ? '#EF4444' : iasLowSpeed ? '#FBBF24' : '#FFFFFF'}
                    strokeWidth={iasOverspeed || iasLowSpeed ? '1.7' : '1.3'}
                  />
                  <text
                    x="48"
                    y={tapeMidY + 5}
                    textAnchor="end"
                    fill={iasOverspeed ? '#FCA5A5' : iasLowSpeed ? '#FDE047' : '#FFFFFF'}
                    fontSize="14.5"
                    fontWeight="800"
                  >
                    {iasRounded}
                  </text>

                  {/* Bottom TAS / GS Box */}
                  <rect x="4" y={tapeBot} width="64" height="24" rx="2" fill="#070B12" stroke="rgba(255,255,255,0.28)" strokeWidth="0.9" />
                  <text x="8" y={tapeBot + 10} fill="#94A3B8" fontSize="7" fontWeight="700">TAS</text>
                  <text x="64" y={tapeBot + 10} textAnchor="end" fill="#FFFFFF" fontSize="8" fontWeight="700">{Math.round(telemetry.tas)}KT</text>
                  <text x="8" y={tapeBot + 20.5} fill="#94A3B8" fontSize="7" fontWeight="700">GS</text>
                  <text x="64" y={tapeBot + 20.5} textAnchor="end" fill="#E879F9" fontSize="8" fontWeight="700">{Math.round(telemetry.gs)}KT</text>
                </g>

                {/* 7. RIGHT G1000 SCROLLING ALTITUDE TAPE + VSI */}
                <g>
                  {/* Top Selected Altitude Box (strong ALT ALERT highlight) */}
                  <rect
                    x={altX}
                    y="30"
                    width="62"
                    height="16"
                    rx="2"
                    fill={altDevWarning ? '#450A0A' : altAlertActive ? '#422006' : '#070B12'}
                    stroke={
                      altDevWarning
                        ? '#F87171'
                        : altAlertActive
                          ? '#FBBF24'
                          : altCaptured
                            ? '#34D399'
                            : 'rgba(56,189,248,0.6)'
                    }
                    strokeWidth={altAlertActive || altDevWarning ? '1.6' : '1'}
                    className={altDevWarning ? 'animate-pulse' : undefined}
                  />
                  <path
                    d={`M ${altX + 4} 34 L ${altX + 9} 34 L ${altX + 9} 36.5 L ${altX + 6.5} 38 L ${altX + 9} 39.5 L ${altX + 9} 42 L ${altX + 4} 42 Z`}
                    fill={altDevWarning ? '#FCA5A5' : altAlertActive ? '#FBBF24' : '#38BDF8'}
                  />
                  <text
                    x={altX + 58}
                    y="41"
                    textAnchor="end"
                    fill={altDevWarning ? '#FCA5A5' : altAlertActive ? '#FDE047' : altCaptured ? '#6EE7B7' : '#38BDF8'}
                    fontSize="9.5"
                    fontWeight="800"
                  >
                    {telemetry.autopilot.targetAlt.toLocaleString('fr-FR')}
                  </text>

                  {/* Altitude Tape Backing */}
                  <rect x={altX} y={tapeTop} width="62" height={tapeH} fill="rgba(6,10,16,0.62)" stroke="rgba(255,255,255,0.2)" strokeWidth="0.8" />

                  {/* Scrolling Altitude Ticks */}
                  <g clipPath={`url(#${idPfx}g1000-alt-clip)`}>
                    {altTicks.map((alt) => {
                      const y = tapeMidY - (alt - telemetry.altitude) * 0.36;
                      const isHundred = alt % 100 === 0;
                      return (
                        <g key={alt}>
                          <line
                            x1={altX}
                            y1={y}
                            x2={altX + (isHundred ? 11 : 6)}
                            y2={y}
                            stroke="#E2E8F0"
                            strokeWidth={isHundred ? 1.4 : 0.9}
                          />
                          {isHundred && (
                            <text
                              x={altX + 14}
                              y={y + 3.5}
                              textAnchor="start"
                              fill="#F8FAFC"
                              fontSize="9"
                              fontWeight="700"
                            >
                              {alt}
                            </text>
                          )}
                        </g>
                      );
                    })}

                    {/* Rising Ground Reference Band (AGL) */}
                    {groundY <= tapeBot && (
                      <g aria-label="Bande sol">
                        <rect
                          x={altX}
                          y={Math.max(tapeTop, groundY)}
                          width="62"
                          height={Math.max(0, tapeBot - Math.max(tapeTop, groundY))}
                          fill={`url(#${idPfx}alt-ground-hatch)`}
                        />
                        {groundY >= tapeTop && (
                          <line
                            x1={altX}
                            y1={groundY}
                            x2={altX + 62}
                            y2={groundY}
                            stroke="#F59E0B"
                            strokeWidth="2"
                          />
                        )}
                      </g>
                    )}

                    {/* Decision Height (DH) Amber Marker on Altitude Tape */}
                    {showRa && dhVal > 0 && dhMslY >= tapeTop && dhMslY <= tapeBot && (
                      <g aria-label={tr('Repère DH', 'DH marker')}>
                        <line
                          x1={altX}
                          y1={dhMslY}
                          x2={altX + 18}
                          y2={dhMslY}
                          stroke={atMinima ? '#EF4444' : '#FBBF24'}
                          strokeWidth="1.8"
                        />
                        <rect
                          x={altX + 18}
                          y={dhMslY - 5}
                          width="14"
                          height="10"
                          rx="1.5"
                          fill={atMinima ? '#DC2626' : '#B45309'}
                        />
                        <text
                          x={altX + 25}
                          y={dhMslY + 2.5}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="6"
                          fontWeight="800"
                        >
                          DH
                        </text>
                      </g>
                    )}

                    {/* Selected Altitude Cyan Bug on Tape */}
                    {targetAltY >= tapeTop && targetAltY <= tapeBot && (
                      <polygon
                        points={`${altX},${targetAltY - 6} ${altX + 7},${targetAltY - 6} ${altX + 7},${targetAltY - 2.5} ${altX + 3},${targetAltY} ${altX + 7},${targetAltY + 2.5} ${altX + 7},${targetAltY + 6} ${altX},${targetAltY + 6}`}
                        fill={altAlertActive ? '#FBBF24' : '#38BDF8'}
                      />
                    )}
                    {/* 6-second Altitude Trend Vector (magenta bar from VS) */}
                    {Math.abs(telemetry.vs) >= 80 && (() => {
                      const altTrendPx = Math.max(-72, Math.min(72, telemetry.vs * 0.1 * 0.36));
                      return (
                        <line
                          x1={altX + 2.2}
                          y1={tapeMidY}
                          x2={altX + 2.2}
                          y2={tapeMidY - altTrendPx}
                          stroke="#E879F9"
                          strokeWidth="2.8"
                          strokeLinecap="round"
                        />
                      );
                    })()}
                  </g>

                  {/* Center Black Altitude Pointer Box (pulses amber/red on ALT ALERT) */}
                  <polygon
                    points={`${altX + 62},${tapeMidY - 15} ${altX + 10},${tapeMidY - 15} ${altX},${tapeMidY} ${altX + 10},${tapeMidY + 15} ${altX + 62},${tapeMidY + 15}`}
                    fill={altDevWarning ? '#450A0A' : altAlertActive ? '#2C1A05' : '#030508'}
                    stroke={altDevWarning ? '#F87171' : altAlertActive ? '#FBBF24' : '#FFFFFF'}
                    strokeWidth={altAlertActive || altDevWarning ? '1.7' : '1.3'}
                  />
                  <text
                    x={altX + 58}
                    y={tapeMidY + 4.5}
                    textAnchor="end"
                    fill={altDevWarning ? '#FCA5A5' : altAlertActive ? '#FDE047' : '#FFFFFF'}
                    fontSize="11.5"
                    fontWeight="800"
                  >
                    {altStr}
                  </text>

                  {/* Bottom Baro QNH / STD Box */}
                  <rect x={altX} y={tapeBot} width="62" height="24" rx="2" fill="#070B12" stroke="rgba(56,189,248,0.45)" strokeWidth="0.9" />
                  <text x={altX + 31} y={tapeBot + 10} textAnchor="middle" fill="#94A3B8" fontSize="7" fontWeight="700">
                    {telemetry.efis.baroStd ? 'BARO' : 'QNH'}
                  </text>
                  <text x={altX + 31} y={tapeBot + 20.5} textAnchor="middle" fill="#38BDF8" fontSize="9.5" fontWeight="800">
                    {formatBaroDisplay(telemetry.efis.baroHpa, telemetry.efis.baroStd, telemetry.efis.baroUnitInHg, { unitSuffix: false })}
                  </text>

                  {/* Right-Edge Vertical Speed Indicator (VSI) */}
                  <rect x={vsiX} y={vsiTop} width="20" height={vsiH} rx="2" fill="rgba(6,10,16,0.78)" stroke="rgba(255,255,255,0.22)" strokeWidth="0.8" />
                  {[
                    { lbl: '+2', y: vsiMidY - vsiHalf },
                    { lbl: '+1', y: vsiMidY - vsiHalf / 2 },
                    { lbl: '0', y: vsiMidY },
                    { lbl: '-1', y: vsiMidY + vsiHalf / 2 },
                    { lbl: '-2', y: vsiMidY + vsiHalf },
                  ].map((mark) => (
                    <g key={mark.lbl}>
                      <line x1={vsiX} y1={mark.y} x2={vsiX + (mark.lbl === '0' ? 9 : 5)} y2={mark.y} stroke="#CBD5E1" strokeWidth={mark.lbl === '0' ? 1.4 : 0.9} />
                      <text x={vsiX + 18} y={mark.y + 3} textAnchor="end" fill="#94A3B8" fontSize="7.5" fontWeight="700">
                        {mark.lbl}
                      </text>
                    </g>
                  ))}
                  {/* Cyan Target VS Bug when VS Hold active */}
                  {telemetry.autopilot.vsHold && (
                    <polygon
                      points={`${vsiX},${targetVsY - 4} ${vsiX + 5},${targetVsY - 4} ${vsiX + 3},${targetVsY} ${vsiX + 5},${targetVsY + 4} ${vsiX},${targetVsY + 4}`}
                      fill="#38BDF8"
                    />
                  )}
                  {/* Moving White VSI Pointer */}
                  <g>
                    <polygon
                      points={`${vsiX},${vsPointerY} ${vsiX + 6},${vsPointerY - 5} ${vsiX + 20},${vsPointerY - 5} ${vsiX + 20},${vsPointerY + 5} ${vsiX + 6},${vsPointerY + 5}`}
                      fill="#FFFFFF"
                    />
                    <text x={vsiX + 13} y={vsPointerY + 2.5} textAnchor="middle" fill="#030508" fontSize="6.5" fontWeight="800">
                      {Math.round(telemetry.vs / 100)}
                    </text>
                  </g>

                  {/* Vertical Glide Slope / ILS / GPS Glidepath Scale (Left of Altitude Tape) */}
                  {showGsScale && (() => {
                    const gsX = altX - 15;
                    const gsW = 13;
                    const gsCx = gsX + gsW / 2;
                    const gsTop = tapeMidY - 60;
                    const gsH = 120;
                    const gsHalf = 44;
                    const gsY = tapeMidY + gsDev * gsHalf;
                    return (
                      <g aria-label="Indicateur Glide Slope / Plan de descente">
                        <rect
                          x={gsX}
                          y={gsTop - 13}
                          width={gsW}
                          height="12"
                          rx="1.5"
                          fill="#070B12"
                          stroke={gsValid ? gsColor : 'rgba(255,255,255,0.28)'}
                          strokeWidth="0.8"
                        />
                        <text
                          x={gsCx}
                          y={gsTop - 4.5}
                          textAnchor="middle"
                          fill={gsValid ? gsColor : '#94A3B8'}
                          fontSize="7.5"
                          fontWeight="800"
                        >
                          {gsIsGps ? 'V' : 'G'}
                        </text>
                        <rect
                          x={gsX}
                          y={gsTop}
                          width={gsW}
                          height={gsH}
                          rx="1.5"
                          fill="rgba(6,10,16,0.78)"
                          stroke="rgba(255,255,255,0.22)"
                          strokeWidth="0.8"
                        />
                        <line x1={gsX + 2} y1={tapeMidY} x2={gsX + gsW - 2} y2={tapeMidY} stroke="#E2E8F0" strokeWidth="1.2" />
                        {[-gsHalf, -gsHalf / 2, gsHalf / 2, gsHalf].map((dy) => (
                          <circle
                            key={dy}
                            cx={gsCx}
                            cy={tapeMidY + dy}
                            r="1.7"
                            fill="none"
                            stroke="#E2E8F0"
                            strokeWidth="1.1"
                            opacity="0.9"
                          />
                        ))}
                        {gsValid && (
                          <polygon
                            points={`${gsCx},${gsY - 5} ${gsCx + 4.5},${gsY} ${gsCx},${gsY + 5} ${gsCx - 4.5},${gsY}`}
                            fill={gsColor}
                            stroke="#030508"
                            strokeWidth="0.9"
                          />
                        )}
                      </g>
                    );
                  })()}
                </g>

                {/* 8. LOWER-CENTER GARMIN G1000 HSI COMPASS ROSE (centered horizontally and anchored to bottom) */}
                <g transform={`translate(${cx - 230}, ${hsiCy - 252})`}>
                  {/* Top HDG & CRS Readout Row (y = 166..182) */}
                  <rect x="132" y="167" width="68" height="14" rx="2" fill="rgba(5,9,15,0.88)" stroke="rgba(56,189,248,0.45)" strokeWidth="0.8" />
                  <text x="136" y="177" fill="#94A3B8" fontSize="7.5" fontWeight="700">HDG</text>
                  <text x="196" y="177" textAnchor="end" fill="#38BDF8" fontSize="9" fontWeight="800">
                    {String(Math.round(telemetry.autopilot.targetHdg)).padStart(3, '0')}°
                  </text>

                  <rect x="206" y="165" width="48" height="17" rx="2" fill="#030508" stroke="#FFFFFF" strokeWidth="1.2" />
                  <text x="230" y="177.5" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800">
                    {headingStr}°
                  </text>

                  <rect x="260" y="167" width="68" height="14" rx="2" fill="rgba(5,9,15,0.88)" stroke={cdiBorder} strokeWidth="0.8" />
                  <text x="264" y="177" fill="#94A3B8" fontSize="7.5" fontWeight="700">
                    {isAdfSource ? 'BRG' : 'CRS'}
                  </text>
                  <text x="324" y="177" textAnchor="end" fill={cdiColor} fontSize="9" fontWeight="800">
                    {crsStr}°
                  </text>

                  {/* HSI Display: Full 360° Compass Rose OR Forward 120° ARC Mode */}
                  {isArcMode ? (
                    <g clipPath={`url(#${idPfx}g1000-hsi-arc-clip)`} aria-label="HSI Mode ARC">
                      {/* Dark ARC Sector Floor */}
                      <circle cx="230" cy="308" r="112" fill="rgba(4,7,13,0.88)" stroke="rgba(226,232,240,0.45)" strokeWidth="1.2" />
                      {/* White Lubber Triangle at top of ARC */}
                      <polygon points="230,196 226,188 234,188" fill="#FFFFFF" />
                      {/* Rotating Arc Compass Card */}
                      <g transform={`rotate(${-telemetry.heading} 230 308)`}>
                        <circle cx="230" cy="308" r="102" fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="0.8" />
                        {Array.from({ length: 72 }).map((_, i) => {
                          const deg = i * 5;
                          const isTen = deg % 10 === 0;
                          const isMajor = deg % 30 === 0;
                          return (
                            <g key={deg} transform={`rotate(${deg} 230 308)`}>
                              <line
                                x1="230"
                                y1="196"
                                x2="230"
                                y2={isMajor ? 206 : isTen ? 202.5 : 200}
                                stroke="#F8FAFC"
                                strokeWidth={isMajor ? 1.6 : isTen ? 1.1 : 0.7}
                              />
                              {isMajor && (
                                <text
                                  x="230"
                                  y="216"
                                  textAnchor="middle"
                                  fill="#FFFFFF"
                                  fontSize="9.5"
                                  fontWeight="800"
                                >
                                  {compassLabel(deg)}
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </g>
                      {/* Cyan Heading Bug + Vector Line */}
                      <g transform={`rotate(${hdgBugRel} 230 308)`}>
                        <line x1="230" y1="201" x2="230" y2="306" stroke="#38BDF8" strokeWidth="1.1" strokeDasharray="3 3" opacity="0.65" />
                        <path d="M 223 193 L 223 200 L 227 200 L 230 196.5 L 233 200 L 237 200 L 237 193 Z" fill="#38BDF8" />
                      </g>
                      {/* ARC Course Pointer & CDI Deviation Bar */}
                      <g transform={`rotate(${crsRel} 230 308)`}>
                        <line x1="230" y1="202" x2="230" y2="246" stroke={cdiColor} strokeWidth={isVor2Source ? 2 : 2.5} />
                        <polygon points="230,196 224.5,205.5 235.5,205.5" fill={isAdfSource || isVor2Source ? 'none' : cdiColor} stroke={cdiColor} strokeWidth="1.6" />
                        {cdiValid && cdiToFrom === 1 && (
                          <polygon points="230,248 226,255 234,255" fill={cdiColor} />
                        )}
                        {cdiValid && cdiToFrom === 2 && (
                          <polygon points="230,295 226,288 234,288" fill={cdiColor} />
                        )}
                        {cdiValid && !isAdfSource && (
                          <line x1={230 + cdiDev * 28} y1="250" x2={230 + cdiDev * 28} y2="296" stroke={cdiColor} strokeWidth="2.8" />
                        )}
                        {[-28, -14, 14, 28].map((dx) => (
                          <circle key={dx} cx={230 + dx} cy="273" r="1.8" fill="none" stroke="#E2E8F0" strokeWidth="1.1" opacity="0.85" />
                        ))}
                      </g>
                      {/* Center Aircraft Silhouette at pivot */}
                      <g fill="#FFFFFF" stroke="#000000" strokeWidth="0.5">
                        <path d="M 230 295 L 231.6 302 L 241 307 L 241 309.5 L 231.6 307 L 231.6 313 L 235 316 L 235 317.5 L 230 316 L 225 317.5 L 225 316 L 228.4 313 L 228.4 307 L 219 309.5 L 219 307 L 228.4 302 Z" />
                      </g>
                    </g>
                  ) : (
                    <>
                      {/* Dark HSI Circular Floor & Outer Ring */}
                      <circle cx="230" cy="252" r="66" fill="rgba(4,7,13,0.85)" stroke="rgba(226,232,240,0.4)" strokeWidth="1.2" />
                      {/* White Lubber Triangle */}
                      <polygon points="230,188 226,181 234,181" fill="#FFFFFF" />

                      {/* Rotating Compass Card */}
                      <g transform={`rotate(${-telemetry.heading} 230 252)`}>
                        <circle cx="230" cy="252" r="57" fill="none" stroke="rgba(148,163,184,0.45)" strokeWidth="0.8" />
                        {Array.from({ length: 72 }).map((_, i) => {
                          const deg = i * 5;
                          const isTen = deg % 10 === 0;
                          const isMajor = deg % 30 === 0;
                          return (
                            <g key={deg} transform={`rotate(${deg} 230 252)`}>
                              <line
                                x1="230"
                                y1="186"
                                x2="230"
                                y2={isMajor ? 195 : isTen ? 192 : 189.5}
                                stroke="#F8FAFC"
                                strokeWidth={isMajor ? 1.5 : isTen ? 1.1 : 0.7}
                              />
                              {isMajor && (
                                <text
                                  x="230"
                                  y="204.5"
                                  textAnchor="middle"
                                  fill="#FFFFFF"
                                  fontSize="8.5"
                                  fontWeight="800"
                                >
                                  {compassLabel(deg)}
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </g>

                      {/* Cyan Heading Bug + Dashed Vector Line */}
                      <g transform={`rotate(${hdgBugRel} 230 252)`}>
                        <line x1="230" y1="191" x2="230" y2="252" stroke="#38BDF8" strokeWidth="1" strokeDasharray="3 3" opacity="0.65" />
                        <path d="M 224 184 L 224 190 L 227.5 190 L 230 187 L 232.5 190 L 236 190 L 236 184 Z" fill="#38BDF8" />
                      </g>

                      {/* G1000 CDI Course Pointer / Deviation Bar / TO-FROM / Bearing Pointer */}
                      <g transform={`rotate(${crsRel} 230 252)`}>
                        {isAdfSource ? (
                          <>
                            <line x1="230" y1="194" x2="230" y2="302" stroke="#38BDF8" strokeWidth="1.9" />
                            <polygon points="230,190 225,200 235,200" fill="none" stroke="#38BDF8" strokeWidth="1.8" />
                            <line x1="226" y1="296" x2="234" y2="296" stroke="#38BDF8" strokeWidth="1.5" />
                            <circle cx="230" cy="306" r="3.6" fill="none" stroke="#38BDF8" strokeWidth="1.6" />
                          </>
                        ) : isVor2Source ? (
                          <>
                            <line x1="227.8" y1="201" x2="227.8" y2="232" stroke="#22C55E" strokeWidth="1.5" />
                            <line x1="232.2" y1="201" x2="232.2" y2="232" stroke="#22C55E" strokeWidth="1.5" />
                            <polygon points="230,191 224.5,202 235.5,202" fill="none" stroke="#22C55E" strokeWidth="1.8" />
                            {cdiValid && cdiToFrom === 1 && (
                              <polygon points="230,223 226,230 234,230" fill="none" stroke="#22C55E" strokeWidth="1.4" />
                            )}
                            {cdiValid && cdiToFrom === 2 && (
                              <polygon points="230,281 226,274 234,274" fill="none" stroke="#22C55E" strokeWidth="1.4" />
                            )}
                            {cdiValid && (
                              <>
                                <line x1={228.5 + cdiPx} y1="234" x2={228.5 + cdiPx} y2="270" stroke="#22C55E" strokeWidth="1.7" />
                                <line x1={231.5 + cdiPx} y1="234" x2={231.5 + cdiPx} y2="270" stroke="#22C55E" strokeWidth="1.7" />
                              </>
                            )}
                            <line x1="227.8" y1="274" x2="227.8" y2="310" stroke="#22C55E" strokeWidth="1.5" />
                            <line x1="232.2" y1="274" x2="232.2" y2="310" stroke="#22C55E" strokeWidth="1.5" />
                            {[-20, -10, 10, 20].map((dx) => (
                              <circle key={dx} cx={230 + dx} cy="252" r="1.7" fill="none" stroke="#E2E8F0" strokeWidth="1.1" opacity="0.85" />
                            ))}
                          </>
                        ) : isRnavSource ? (
                          <>
                            <line x1="230" y1="201" x2="230" y2="232" stroke="#E879F9" strokeWidth="2.2" strokeDasharray="4 2.5" />
                            <polygon points="230,191 224.5,201 235.5,201" fill="#E879F9" />
                            <polygon points="230,195.5 227.5,200 232.5,200" fill="#05080D" />
                            {cdiValid && cdiToFrom === 1 && (
                              <polygon points="230,223 226.5,227 230,231 233.5,227" fill="#E879F9" />
                            )}
                            {cdiValid && cdiToFrom === 2 && (
                              <polygon points="230,281 226.5,277 230,273 233.5,277" fill="#E879F9" />
                            )}
                            {cdiValid && (
                              <line x1={230 + cdiPx} y1="234" x2={230 + cdiPx} y2="270" stroke="#E879F9" strokeWidth="2.8" />
                            )}
                            <line x1="230" y1="274" x2="230" y2="310" stroke="#E879F9" strokeWidth="2" strokeDasharray="4 2.5" />
                            {[-20, -10, 10, 20].map((dx) => (
                              <polygon
                                key={dx}
                                points={`${230 + dx},249.5 ${232.5 + dx},252 ${230 + dx},254.5 ${227.5 + dx},252`}
                                fill="none"
                                stroke="#E879F9"
                                strokeWidth="1.1"
                              />
                            ))}
                          </>
                        ) : isGpsSource ? (
                          <>
                            <line x1="230" y1="196" x2="230" y2="232" stroke="#E879F9" strokeWidth="2.6" />
                            <polygon points="230,192 225.5,200.5 234.5,200.5" fill="#E879F9" />
                            {cdiValid && cdiToFrom === 1 && (
                              <polygon points="230,224 226.5,230 233.5,230" fill="#E879F9" />
                            )}
                            {cdiValid && cdiToFrom === 2 && (
                              <polygon points="230,280 226.5,274 233.5,274" fill="#E879F9" />
                            )}
                            {cdiValid && (
                              <line x1={230 + cdiPx} y1="234" x2={230 + cdiPx} y2="270" stroke="#E879F9" strokeWidth="2.8" />
                            )}
                            <line x1="230" y1="274" x2="230" y2="310" stroke="#E879F9" strokeWidth="2.4" />
                            {[-20, -10, 10, 20].map((dx) => (
                              <circle key={dx} cx={230 + dx} cy="252" r="1.6" fill="#E2E8F0" opacity="0.85" />
                            ))}
                          </>
                        ) : (
                          <>
                            <line x1="230" y1="196" x2="230" y2="232" stroke="#22C55E" strokeWidth="2.3" />
                            <polygon points="230,192 225.5,200 234.5,200" fill="#22C55E" />
                            {cdiValid && cdiToFrom === 1 && (
                              <polygon points="230,224 226.5,230 233.5,230" fill="#22C55E" />
                            )}
                            {cdiValid && cdiToFrom === 2 && (
                              <polygon points="230,280 226.5,274 233.5,274" fill="#22C55E" />
                            )}
                            {cdiValid && (
                              <line x1={230 + cdiPx} y1="234" x2={230 + cdiPx} y2="270" stroke="#22C55E" strokeWidth="2.5" />
                            )}
                            <line x1="230" y1="274" x2="230" y2="310" stroke="#22C55E" strokeWidth="2.1" />
                            {[-20, -10, 10, 20].map((dx) => (
                              <circle key={dx} cx={230 + dx} cy="252" r="1.6" fill="#E2E8F0" opacity="0.85" />
                            ))}
                          </>
                        )}
                      </g>

                      {/* Center White Aircraft Silhouette */}
                      <g fill="#FFFFFF" stroke="#000000" strokeWidth="0.5">
                        <path d="M 230 242 L 231.5 248 L 241 253 L 241 255.5 L 231.5 253 L 231.5 259 L 235 262 L 235 263.5 L 230 262 L 225 263.5 L 225 262 L 228.5 259 L 228.5 253 L 219 255.5 L 219 253 L 228.5 248 Z" />
                      </g>
                    </>
                  )}

                  {/* Side Corner Info Boxes Flanking HSI Disc */}
                  <g>
                    {/* DME Distance / Speed / Time Block (above SOURCE) */}
                    <rect
                      x="74"
                      y="258"
                      width="52"
                      height="33"
                      rx="2"
                      fill="rgba(5,9,15,0.88)"
                      stroke={dmeHasDist ? 'rgba(56,189,248,0.55)' : 'rgba(255,255,255,0.16)'}
                      strokeWidth="0.8"
                    />
                    <text x="78" y="267" fill="#94A3B8" fontSize="6.5" fontWeight="700">
                      DME {dmeLabel}
                    </text>
                    <text x="122" y="278" textAnchor="end" fill={dmeHasDist ? '#38BDF8' : '#64748B'} fontSize="9.5" fontWeight="800">
                      {dmeDistStr}
                    </text>
                    <text x="78" y="287" fill={dmeHasDist ? '#CBD5E1' : '#475569'} fontSize="6.5" fontWeight="700">
                      {dmeSpdStr}
                    </text>
                    <text x="122" y="287" textAnchor="end" fill={dmeHasDist ? '#CBD5E1' : '#475569'} fontSize="6.5" fontWeight="700">
                      {dmeTimeStr}
                    </text>

                    <rect x="74" y="294" width="52" height="24" rx="2" fill="rgba(5,9,15,0.85)" stroke={cdiBorder} strokeWidth="0.8" />
                    <text x="78" y="304" fill="#94A3B8" fontSize="6.5" fontWeight="700">SOURCE</text>
                    <text x="78" y="314" fill={cdiColor} fontSize="8.5" fontWeight="800">
                      {cdiHasLoc ? (isVor2Source ? 'LOC2' : 'LOC1') : navSource}
                    </text>

                    {/* Clickable 360° / ARC Mode Toggle Badge */}
                    <g
                      onClick={(e) => {
                        e.stopPropagation();
                        sendCommand({
                          action: 'EHSI_ARC',
                          rpn: '1 (>H:EHSI_ArcMode)',
                          label: isArcMode ? 'HSI 360°' : 'HSI ARC',
                        });
                      }}
                      className="cursor-pointer"
                    >
                      <title>{tr('Basculer entre rose HSI 360° et mode ARC', 'Switch between 360° HSI rose and ARC mode')}</title>
                      <rect
                        x="314"
                        y="273"
                        width="52"
                        height="18"
                        rx="2"
                        fill={isArcMode ? 'rgba(14,116,144,0.35)' : 'rgba(5,9,15,0.85)'}
                        stroke={isArcMode ? '#38BDF8' : 'rgba(255,255,255,0.22)'}
                        strokeWidth="0.8"
                      />
                      <text x="340" y="284.5" textAnchor="middle" fill={isArcMode ? '#7DD3FC' : '#CBD5E1'} fontSize="7.5" fontWeight="800">
                        {isArcMode ? 'MODE ARC' : 'HSI 360°'}
                      </text>
                    </g>

                    <rect
                      x="314"
                      y="294"
                      width="52"
                      height="24"
                      rx="2"
                      fill={atMinima ? 'rgba(69,10,10,0.92)' : 'rgba(5,9,15,0.85)'}
                      stroke={atMinima ? '#F87171' : nearMinima ? '#FBBF24' : 'rgba(255,255,255,0.16)'}
                      strokeWidth={atMinima || nearMinima ? '1.2' : '0.8'}
                      className={atMinima ? 'animate-pulse' : undefined}
                    />
                    <text x="318" y="304" fill={atMinima ? '#FCA5A5' : '#94A3B8'} fontSize="6.5" fontWeight="700">
                      MINIMA
                    </text>
                    <text x="318" y="314" fill={atMinima ? '#FECACA' : '#FBBF24'} fontSize="8" fontWeight="800">
                      DH {dhVal}
                    </text>
                  </g>
                </g>
              </svg>
            );
          };

          const activeAlerts = [...redLamps, ...amberLamps].filter((l) => l.active);
          const gearColor = telemetry.gearTransit
            ? { fill: '#EF4444', stroke: '#FCA5A5', text: '#FFFFFF', label: 'TR' }
            : telemetry.gearDown || test
              ? { fill: '#10B981', stroke: '#A7F3D0', text: '#022C22', label: 'DN' }
              : { fill: '#090D14', stroke: '#334155', text: '#475569', label: 'UP' };
          const flapVisualDeg = telemetry.flapsPos === 0 ? 0 : telemetry.flapsPos === 1 ? 18 : 38;
          const flapOverspeed =
            telemetry.flapsPos > 0 && telemetry.ias > (telemetry.flapsPos === 2 ? 122 : 178);
          const flapLabel = telemetry.flapsPos === 0 ? 'UP' : telemetry.flapsPos === 1 ? 'TO' : 'LDG';
          const flapAccent = flapOverspeed
            ? '#EF4444'
            : telemetry.flapsPos === 2
              ? '#34D399'
              : telemetry.flapsPos === 1
                ? '#38BDF8'
                : '#94A3B8';
          const effectiveTrim = trimDragPct !== null ? trimDragPct : telemetry.trimPercent;
          const trimClamped = Math.max(-100, Math.min(100, effectiveTrim));
          const trimY = 40 + (trimClamped / 100) * 22;
          const trimLabel =
            trimDragPct !== null
              ? `${trimClamped > 0 ? '+' : ''}${Math.round(trimClamped)}%`
              : Math.abs(trimClamped) <= 12
                ? 'TO'
                : trimClamped > 0
                  ? 'NU'
                  : 'ND';
          const trimAccent =
            trimDragPct !== null
              ? '#38BDF8'
              : Math.abs(trimClamped) <= 12
                ? '#34D399'
                : '#FBBF24';

          const oatVal = Math.round(telemetry.oatCelsius ?? 15);
          const oatDisplayVal = oatFahrenheit ? Math.round((telemetry.oatCelsius ?? 15) * 9 / 5 + 32) : oatVal;
          const oatColor = oatVal <= 0 ? '#38BDF8' : oatVal >= 35 ? '#FBBF24' : '#34D399';
          const windSpd = Math.max(0, Math.round(telemetry.windSpeedKts ?? 0));
          const windDir = Math.round(((telemetry.windDirDeg ?? 0) % 360 + 360) % 360);
          // Relative wind arrow pointing in the direction the wind is blowing TO (relative to aircraft nose up)
          const windArrowRot = (windDir - telemetry.heading + 180 + 360) % 360;

          const chronoRunning = telemetry.utility.chronoRunning;
          const chronoSec = Math.max(0, Math.floor(telemetry.utility.chronoSec || 0));
          const chronoH = Math.floor(chronoSec / 3600);
          const chronoM = Math.floor((chronoSec % 3600) / 60);
          const chronoS = chronoSec % 60;
          const chronoStr =
            chronoH > 0
              ? `${chronoH}:${String(chronoM).padStart(2, '0')}:${String(chronoS).padStart(2, '0')}`
              : `${String(chronoM).padStart(2, '0')}:${String(chronoS).padStart(2, '0')}`;

          const renderLeftWing = (stopProp: boolean) => (
            <div className="flex flex-col gap-1 min-w-0 min-h-0 h-full justify-between">
              <div className="grid grid-cols-3 sm:grid-cols-1 sm:grid-rows-6 gap-1 flex-1 min-h-0">
                <TbmArcGauge
                  insideValue
                  label="TRQ"
                  value={telemetry.engine.torquePercent}
                  displayValue={telemetry.engine.torquePercent.toFixed(0)}
                  unit="%"
                  min={0}
                  max={135}
                  greenMin={0}
                  greenMax={100}
                  amberMin={100}
                  amberMax={121.4}
                  redMin={121.4}
                  warn={telemetry.engine.torquePercent > tqLimit}
                />
                <TbmArcGauge
                  insideValue
                  label="ITT"
                  value={telemetry.engine.ittCelsius}
                  displayValue={String(Math.round(telemetry.engine.ittCelsius))}
                  unit="°C"
                  min={0}
                  max={1100}
                  greenMin={400}
                  greenMax={840}
                  amberMin={840}
                  amberMax={850}
                  redMin={850}
                  warn={telemetry.engine.ittCelsius > 840}
                />
                <TbmArcGauge
                  insideValue
                  label="NG"
                  value={telemetry.engine.ngPercent}
                  displayValue={telemetry.engine.ngPercent.toFixed(1)}
                  unit="%"
                  min={0}
                  max={110}
                  greenMin={52}
                  greenMax={104.1}
                  redMin={104.1}
                  warn={telemetry.engine.ngPercent > 104.1}
                />
                <TbmArcGauge
                  insideValue
                  label="PROP"
                  value={telemetry.engine.propRpm}
                  displayValue={String(Math.round(telemetry.engine.propRpm))}
                  unit="RPM"
                  min={0}
                  max={2200}
                  greenMin={1100}
                  greenMax={2000}
                  redMin={2050}
                  warn={telemetry.engine.propRpm > 2050}
                />
                <TbmArcGauge
                  insideValue
                  label="FUEL L"
                  value={telemetry.engine.fuelLeftGal}
                  displayValue={telemetry.engine.fuelLeftGal.toFixed(0)}
                  unit="GAL"
                  min={0}
                  max={141}
                  greenMin={20}
                  greenMax={141}
                  amberMin={0}
                  amberMax={20}
                  warn={telemetry.engine.fuelLeftGal < 18}
                />
                <TbmArcGauge
                  insideValue
                  label="FUEL R"
                  value={telemetry.engine.fuelRightGal}
                  displayValue={telemetry.engine.fuelRightGal.toFixed(0)}
                  unit="GAL"
                  min={0}
                  max={141}
                  greenMin={20}
                  greenMax={141}
                  amberMin={0}
                  amberMax={20}
                  warn={telemetry.engine.fuelRightGal < 18}
                />
              </div>
              <button
                type="button"
                onClick={(e) => {
                  if (stopProp) e.stopPropagation();
                  sendCommand({
                    action: 'EHSI_SOURCE',
                    rpn: nextNavRpn,
                    label: `CDI · ${nextNavSource}`,
                  });
                }}
                className={`cockpit-key w-full h-[28px] min-h-[28px] rounded-md border bg-[#141922] font-mono-avionics flex items-center justify-center gap-1 leading-none transition-colors shrink-0 ${
                  isAdfSource
                    ? 'border-sky-400/70 text-sky-300 hover:border-sky-300'
                    : isMagentaSource
                      ? 'border-fuchsia-400/70 text-fuchsia-300 hover:border-fuchsia-300'
                      : 'border-emerald-400/70 text-emerald-300 hover:border-emerald-300'
                }`}
              >
                <span className="text-[9px] font-extrabold tracking-wider">CDI</span>
                <span className="text-[8px] font-bold opacity-90">{navSource}</span>
              </button>
            </div>
          );

          const renderRightWing = (stopProp: boolean) => (
            <div className="flex flex-col gap-1 min-w-0 min-h-0 h-full justify-between">
              <div className="grid grid-cols-3 sm:grid-cols-1 sm:grid-rows-6 gap-1 flex-1 min-h-0">
                {/* 1. Aviation Chronometer (synced with cockpit LC-2) */}
                <div
                  onClick={stopProp ? (e) => e.stopPropagation() : undefined}
                  className="tbm-glass rounded-xl border border-slate-700/70 px-1 py-0.5 lg:py-1 flex flex-col justify-between items-center min-h-0 h-full overflow-hidden"
                  aria-label={tr(`Chronomètre LC-2 ${chronoStr}`, `LC-2 Chronometer ${chronoStr}`)}
                >
                  <div className="w-full flex items-center justify-between px-0.5 text-[6.5px] font-mono-avionics font-bold leading-none shrink-0">
                    <span className="text-slate-400 tracking-wider">LC-2</span>
                    <span className={chronoRunning ? 'text-emerald-400' : 'text-slate-500'}>
                      {chronoRunning ? 'RUN' : 'ET'}
                    </span>
                  </div>
                  <div
                    className={`font-mono-avionics font-extrabold leading-none tracking-tight ${
                      stopProp
                        ? chronoH > 0
                          ? 'text-[11px] lg:text-xs'
                          : 'text-sm lg:text-base'
                        : chronoH > 0
                          ? 'text-[9px]'
                          : 'text-[11px] lg:text-[12px]'
                    } ${chronoRunning ? 'led-emerald' : 'led-amber'}`}
                  >
                    {chronoStr}
                  </div>
                  <div className="w-full grid grid-cols-2 gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        if (stopProp) e.stopPropagation();
                        sendCommand({
                          action: 'CHRONO_START_STOP',
                          rpn: '1 (>L:var_yokeTimerMode_L)',
                          label: chronoRunning ? 'LC-2 Chrono Stop' : 'LC-2 Chrono Start',
                        });
                      }}
                      className={`cockpit-key ${
                        stopProp ? 'h-[18px] md:h-[20px] lg:h-[22px] text-[7px] lg:text-[8px]' : 'h-[15px] xl:h-[18px] text-[5.5px] lg:text-[6px]'
                      } rounded-[4px] border font-mono-avionics font-extrabold leading-none transition-colors ${
                        chronoRunning
                          ? 'border-amber-400/80 bg-amber-500/20 text-amber-200'
                          : 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                      }`}
                    >
                      {chronoRunning ? 'STOP' : 'STRT'}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        if (stopProp) e.stopPropagation();
                        sendCommand({
                          action: 'CHRONO_RESET',
                          rpn: '2 (>L:var_yokeTimerMode_L)',
                          label: 'LC-2 Chrono Reset',
                        });
                      }}
                      className={`cockpit-key ${
                        stopProp ? 'h-[18px] md:h-[20px] lg:h-[22px] text-[7px] lg:text-[8px]' : 'h-[15px] xl:h-[18px] text-[5.5px] lg:text-[6px]'
                      } rounded-[4px] border border-slate-600/80 bg-[#141922] font-mono-avionics font-extrabold text-slate-300 leading-none hover:border-slate-400`}
                    >
                      RST
                    </button>
                  </div>
                </div>

                {/* 2. Outside Air Temperature (OAT — click to toggle °C / °F) */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleOatUnit();
                  }}
                  title={tr('Cliquer pour basculer °C / °F', 'Click to switch °C / °F')}
                  aria-label={tr(
                    `Température extérieure ${oatDisplayVal} degrés ${oatFahrenheit ? 'Fahrenheit' : 'Celsius'} — cliquer pour changer d'unité`,
                    `Outside air temperature ${oatDisplayVal} degrees ${oatFahrenheit ? 'Fahrenheit' : 'Celsius'} — click to switch unit`,
                  )}
                  className="cockpit-key w-full tbm-glass rounded-xl border border-slate-700/70 hover:border-sky-400/60 px-1 pt-1 pb-1 flex flex-col justify-between items-center min-h-0 h-full overflow-hidden cursor-pointer transition-colors"
                >
                  <div className="w-full flex items-center justify-between px-0.5 text-[6.5px] font-mono-avionics font-bold leading-none shrink-0">
                    <span className="text-slate-400 tracking-wider">OAT</span>
                    <span className={oatFahrenheit ? 'text-amber-300' : 'text-sky-300'}>
                      {oatFahrenheit ? '°F' : '°C'}
                    </span>
                  </div>
                  <div
                    className={`font-mono-avionics ${
                      stopProp ? 'text-base md:text-lg lg:text-xl' : 'text-[15px] lg:text-base'
                    } font-extrabold leading-none`}
                    style={{ color: oatColor }}
                  >
                    {oatDisplayVal > 0 ? `+${oatDisplayVal}` : oatDisplayVal}°
                  </div>
                  <div className="text-[5.5px] font-mono-avionics font-bold text-slate-400 leading-none tracking-wider shrink-0">
                    {oatVal <= 0 ? tr('GIVRAGE', 'ICING') : 'EXT'}
                  </div>
                </button>

                {/* 3. Wind Indicator */}
                <div
                  className="tbm-glass rounded-xl border border-slate-700/70 px-1 pt-1 pb-1 flex flex-col justify-between items-center min-h-0 h-full overflow-hidden"
                  aria-label={
                    windSpd > 0
                      ? tr(`Vent ${windDir} degrés ${windSpd} noeuds`, `Wind ${windDir} degrees ${windSpd} knots`)
                      : tr('Vent calme', 'Calm wind')
                  }
                >
                  <div className="w-full flex items-center justify-between px-0.5 text-[6.5px] font-mono-avionics font-bold leading-none shrink-0">
                    <span className="text-slate-400 tracking-wider">WIND</span>
                    <span className="text-slate-500">KT</span>
                  </div>
                  <svg viewBox="0 0 32 32" className="w-full max-w-[38px] flex-1 min-h-0" aria-hidden="true">
                    <circle cx="16" cy="16" r="13" fill="none" stroke="#334155" strokeWidth="1.2" />
                    {windSpd > 0 ? (
                      <g transform={`rotate(${windArrowRot} 16 16)`}>
                        <line x1="16" y1="25" x2="16" y2="8" stroke="#38BDF8" strokeWidth="2.4" strokeLinecap="round" />
                        <polygon points="16,5 11.5,12 20.5,12" fill="#38BDF8" />
                      </g>
                    ) : (
                      <circle cx="16" cy="16" r="3" fill="#475569" />
                    )}
                  </svg>
                  <div className="w-full flex items-center justify-center gap-0.5 font-mono-avionics leading-none shrink-0">
                    <span className={`${stopProp ? 'text-[9.5px]' : 'text-[7.5px]'} font-extrabold text-slate-100`}>
                      {windSpd > 0 ? `${String(windDir).padStart(3, '0')}°` : '---°'}
                    </span>
                    <span className={`${stopProp ? 'text-[9px]' : 'text-[7.5px]'} font-bold text-sky-300`}>
                      {windSpd > 0 ? `${windSpd}kt` : 'CLM'}
                    </span>
                  </div>
                </div>

                {/* 4. Symbolic Landing Gear (3 Tricycle LEDs: N, L, R — tap to toggle UP/DOWN) */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const goingUp = telemetry.gearDown;
                    sendCommand({
                      action: 'GEAR_TOGGLE',
                      rpn: goingUp ? '(>K:GEAR_UP)' : '(>K:GEAR_DOWN)',
                      label: goingUp ? 'GEAR UP' : 'GEAR DOWN',
                    });
                  }}
                  title={
                    telemetry.gearDown
                      ? tr('Cliquer pour rentrer le train (GEAR UP)', 'Click to retract gear (GEAR UP)')
                      : tr('Cliquer pour sortir le train (GEAR DOWN)', 'Click to extend gear (GEAR DOWN)')
                  }
                  className="cockpit-key w-full tbm-glass rounded-xl border border-slate-700/70 hover:border-emerald-400/60 px-1 pt-1 pb-1 flex flex-col justify-between items-center min-h-0 h-full overflow-hidden cursor-pointer transition-colors"
                  aria-label={tr(
                    `Train d'atterrissage ${gearColor.label} — cliquer pour ${telemetry.gearDown ? 'rentrer' : 'sortir'}`,
                    `Landing gear ${gearColor.label} — click to ${telemetry.gearDown ? 'retract' : 'extend'}`,
                  )}
                >
                  <div className="w-full flex items-center justify-between px-0.5 text-[6.5px] font-mono-avionics font-bold leading-none shrink-0">
                    <span className="text-slate-400 tracking-wider">GEAR</span>
                    <span
                      className={
                        telemetry.gearTransit
                          ? 'text-red-400 animate-pulse'
                          : telemetry.gearDown || test
                            ? 'text-emerald-400'
                            : 'text-slate-500'
                      }
                    >
                      {gearColor.label}
                    </span>
                  </div>
                  <svg viewBox="0 0 110 46" className="w-full flex-1 min-h-0" aria-hidden="true">
                    <line x1="55" y1="12" x2="26" y2="33" stroke="#334155" strokeWidth="1.4" />
                    <line x1="55" y1="12" x2="84" y2="33" stroke="#334155" strokeWidth="1.4" />
                    {[
                      { id: 'N', cx: 55, cy: 12 },
                      { id: 'L', cx: 26, cy: 33 },
                      { id: 'R', cx: 84, cy: 33 },
                    ].map((led) => (
                      <g
                        key={led.id}
                        className={telemetry.gearTransit ? 'animate-pulse' : undefined}
                      >
                        <circle
                          cx={led.cx}
                          cy={led.cy}
                          r="10.5"
                          fill={gearColor.fill}
                          stroke={gearColor.stroke}
                          strokeWidth="1.6"
                        />
                        <text
                          x={led.cx}
                          y={led.cy + 3.5}
                          textAnchor="middle"
                          fill={gearColor.text}
                          fontSize="9.5"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="800"
                        >
                          {led.id}
                        </text>
                      </g>
                    ))}
                  </svg>
                </button>

                {/* 5. Simplified Symbolic Flaps (tap top half = UP, bottom half = DOWN) */}
                <div
                  className={`relative tbm-glass rounded-xl border ${
                    flapOverspeed ? 'border-red-500/80' : 'border-slate-700/70'
                  } px-1 pt-1 pb-1 flex flex-col justify-between items-center min-h-0 h-full overflow-hidden`}
                  aria-label={tr(`Volets ${flapLabel}`, `Flaps ${flapLabel}`)}
                >
                  <div className="w-full flex items-center justify-between px-0.5 text-[6.5px] font-mono-avionics font-bold leading-none shrink-0 pointer-events-none">
                    <span className="text-slate-400 tracking-wider">FLAPS</span>
                    <span style={{ color: flapAccent }}>{flapLabel}</span>
                  </div>
                  <svg viewBox="0 0 100 38" className="w-full flex-1 min-h-0 pointer-events-none" aria-hidden="true">
                    <line
                      x1="12"
                      y1="15"
                      x2="54"
                      y2="15"
                      stroke="#94A3B8"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                    <g transform={`rotate(${flapVisualDeg} 56 15)`}>
                      <line
                        x1="56"
                        y1="15"
                        x2="88"
                        y2="15"
                        stroke={flapAccent}
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                    </g>
                    <circle cx="56" cy="15" r="2.6" fill="#E2E8F0" />
                  </svg>
                  {/* Discrete top (FLAPS UP) & bottom (FLAPS DOWN) touch zones */}
                  <button
                    type="button"
                    disabled={telemetry.flapsPos === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = Math.max(0, telemetry.flapsPos - 1) as 0 | 1 | 2;
                      sendCommand({
                        action: 'FLAPS_SET',
                        value: next,
                        rpn: next === 0 ? '(>K:FLAPS_UP)' : '(>K:FLAPS_DECR)',
                        label: next === 0 ? 'FLAPS UP' : 'FLAPS TO',
                      });
                    }}
                    title={tr('Rentrer un cran (Flaps UP)', 'Retract one notch (Flaps UP)')}
                    aria-label={tr("Rentrer les volets d'un cran (Flaps UP)", 'Retract flaps one notch (Flaps UP)')}
                    className={`absolute inset-x-0 top-0 h-1/2 flex items-start justify-center pt-0.5 transition-colors ${
                      telemetry.flapsPos === 0
                        ? 'opacity-20 cursor-default'
                        : 'cursor-pointer hover:bg-sky-400/15 active:bg-sky-400/25'
                    }`}
                  >
                    <span className="text-[6px] font-mono-avionics font-bold text-slate-300/70 leading-none">
                      ▲
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={telemetry.flapsPos === 2}
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = Math.min(2, telemetry.flapsPos + 1) as 0 | 1 | 2;
                      sendCommand({
                        action: 'FLAPS_SET',
                        value: next,
                        rpn: next === 2 ? '(>K:FLAPS_DOWN)' : '(>K:FLAPS_INCR)',
                        label: next === 2 ? 'FLAPS LDG' : 'FLAPS TO',
                      });
                    }}
                    title={tr('Sortir un cran (Flaps DOWN)', 'Extend one notch (Flaps DOWN)')}
                    aria-label={tr("Sortir les volets d'un cran (Flaps DOWN)", 'Extend flaps one notch (Flaps DOWN)')}
                    className={`absolute inset-x-0 bottom-0 h-1/2 flex items-end justify-center pb-0.5 transition-colors ${
                      telemetry.flapsPos === 2
                        ? 'opacity-20 cursor-default'
                        : 'cursor-pointer hover:bg-emerald-400/15 active:bg-emerald-400/25'
                    }`}
                  >
                    <span className="text-[6px] font-mono-avionics font-bold text-slate-300/70 leading-none">
                      ▼
                    </span>
                  </button>
                </div>

                {/* 6. Vertical Symbolic Trim Wheel (ND top - green TO - NU bottom — drag vertically like a wheel) */}
                <div
                  role="slider"
                  tabIndex={0}
                  aria-orientation="vertical"
                  aria-valuemin={-100}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(trimClamped)}
                  aria-label={tr(
                    `Trim profondeur ${trimLabel} (${trimClamped.toFixed(0)}%) — glisser haut-bas`,
                    `Elevator trim ${trimLabel} (${trimClamped.toFixed(0)}%) — drag up/down`,
                  )}
                  title={tr(
                    'Glisser vers le haut (ND) ou le bas (NU) comme une roulette de trim',
                    'Drag up (ND) or down (NU) like a trim wheel',
                  )}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const startTrim = Math.max(-100, Math.min(100, telemetry.trimPercent));
                    trimDragRef.current = {
                      pointerId: e.pointerId,
                      startY: e.clientY,
                      startTrim,
                      currentTrim: startTrim,
                    };
                    setTrimDragPct(startTrim);
                  }}
                  onPointerMove={(e) => {
                    const drag = trimDragRef.current;
                    if (!drag || drag.pointerId !== e.pointerId) return;
                    e.stopPropagation();
                    const dy = e.clientY - drag.startY;
                    const nextTrim = Math.max(
                      -100,
                      Math.min(100, Math.round((drag.startTrim + dy * 0.85) * 2) / 2),
                    );
                    drag.currentTrim = nextTrim;
                    setTrimDragPct(nextTrim);
                  }}
                  onPointerUp={(e) => {
                    const drag = trimDragRef.current;
                    if (!drag || drag.pointerId !== e.pointerId) return;
                    e.stopPropagation();
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                    const finalTrim = drag.currentTrim;
                    const moved = Math.abs(finalTrim - drag.startTrim) >= 0.5;
                    trimDragRef.current = null;
                    setTrimDragPct(null);
                    if (moved) {
                      const rawTrim = Math.round((finalTrim / 100) * 16383);
                      const apWasOn = telemetry.autopilot.master;
                      sendCommand({
                        action: 'TRIM_SET',
                        value: finalTrim,
                        rpn: apWasOn
                          ? `(>K:AUTOPILOT_OFF)\n${rawTrim} (>K:ELEVATOR_TRIM_SET)`
                          : `${rawTrim} (>K:ELEVATOR_TRIM_SET)`,
                        label: `TRIM ${finalTrim > 0 ? '+' : ''}${Math.round(finalTrim)}%${apWasOn ? ' · AP OFF' : ''}`,
                      });
                    }
                  }}
                  onPointerCancel={(e) => {
                    const drag = trimDragRef.current;
                    if (!drag || drag.pointerId !== e.pointerId) return;
                    trimDragRef.current = null;
                    setTrimDragPct(null);
                  }}
                  className={`tbm-glass rounded-xl border ${
                    trimDragPct !== null
                      ? 'border-sky-400/90 bg-sky-500/10'
                      : 'border-slate-700/70 hover:border-sky-400/50'
                  } px-1 pt-1 pb-1 flex flex-col justify-between items-center min-h-0 h-full overflow-hidden touch-none select-none cursor-ns-resize transition-colors`}
                >
                  <div className="w-full flex items-center justify-between px-0.5 text-[6.5px] font-mono-avionics font-bold leading-none shrink-0 pointer-events-none">
                    <span className="text-slate-400 tracking-wider">TRIM</span>
                    <span style={{ color: trimAccent }}>{trimLabel}</span>
                  </div>
                  <svg viewBox="0 0 80 76" className="w-full flex-1 min-h-0 pointer-events-none" aria-hidden="true">
                    {/* Subtle knurled trim wheel ticks on the left */}
                    {Array.from({ length: 9 }).map((_, i) => {
                      const offset = (trimClamped * 0.4 + i * 6) % 52;
                      const ty = 14 + (offset < 0 ? offset + 52 : offset);
                      return (
                        <line
                          key={i}
                          x1="10"
                          y1={ty}
                          x2="18"
                          y2={ty}
                          stroke={trimDragPct !== null ? '#38BDF8' : '#475569'}
                          strokeWidth="1.4"
                          strokeLinecap="round"
                          opacity={trimDragPct !== null ? '0.9' : '0.65'}
                        />
                      );
                    })}
                    <line x1="42" y1="14" x2="42" y2="66" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
                    <rect x="38.5" y="34" width="7" height="12" rx="1.5" fill="#22C55E" opacity="0.9" />
                    <text x="42" y="9" textAnchor="middle" fill="#94A3B8" fontSize="8" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                      ND
                    </text>
                    <text x="42" y="75" textAnchor="middle" fill="#94A3B8" fontSize="8" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                      NU
                    </text>
                    <polygon
                      points={`24,${trimY - 5} 24,${trimY + 5} 35,${trimY}`}
                      fill={trimAccent}
                      stroke="#05080D"
                      strokeWidth="0.9"
                    />
                    <line x1="36" y1={trimY} x2="48" y2={trimY} stroke={trimAccent} strokeWidth="2.2" strokeLinecap="round" />
                  </svg>
                </div>
              </div>

              {/* Active Alert Overlay (only shown when active alerts exist or in test mode; no NOMINAL) */}
              {(test || activeAlerts.length > 0) && (
                <div className="tbm-glass rounded-md border border-slate-800/90 px-1 py-0.5 shrink-0">
                  {test ? (
                    <div className="text-center font-mono-avionics text-[7.5px] font-bold text-amber-300 tracking-wider">
                      TEST
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-0.5">
                      {activeAlerts.slice(0, 3).map((lamp) => (
                        <div
                          key={lamp.label}
                          className={`rounded-[3px] border px-1 py-0.5 text-center font-mono-avionics text-[7px] font-bold leading-none truncate ${
                            lamp.severity === 'red'
                              ? 'border-red-300/90 bg-red-600/85 text-white'
                              : 'border-amber-200/90 bg-amber-500/85 text-slate-950'
                          }`}
                        >
                          {lamp.label}
                        </div>
                      ))}
                      {activeAlerts.length > 3 && (
                        <div className="text-center font-mono-avionics text-[7px] text-amber-300 font-bold leading-none">
                          +{activeAlerts.length - 3}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Bottom WARN / CAUT Bar (exact same height as CDI button on left wing) */}
              <div className="grid grid-cols-2 gap-1 shrink-0 h-[28px]">
                <button
                  type="button"
                  aria-label={tr('Acquitter Master Warning', 'Acknowledge Master Warning')}
                  onClick={(e) => {
                    if (stopProp) e.stopPropagation();
                    sendCommand({
                      action: 'MASTER_WARNING_RESET',
                      rpn: '0 (>L:var_masterWarningLatching)',
                      label: 'Master Warning Reset',
                    });
                  }}
                  className={`cockpit-key h-[28px] min-h-[28px] px-1 rounded-md border-2 font-mono-avionics text-[8px] font-extrabold tracking-wider uppercase leading-none transition-all ${
                    telemetry.warnings.masterWarning || test
                      ? 'border-red-300 bg-red-600 text-white shadow-[0_0_14px_rgba(239,68,68,0.85)] animate-pulse'
                      : 'border-red-950/90 bg-[#231012] text-red-400/60 hover:text-red-300'
                  }`}
                >
                  WARN
                </button>
                <button
                  type="button"
                  aria-label={tr('Acquitter Master Caution', 'Acknowledge Master Caution')}
                  onClick={(e) => {
                    if (stopProp) e.stopPropagation();
                    sendCommand({
                      action: 'MASTER_CAUTION_RESET',
                      rpn: '0 (>L:var_masterCautionLatching)',
                      label: 'Master Caution Reset',
                    });
                  }}
                  className={`cockpit-key h-[28px] min-h-[28px] px-1 rounded-md border-2 font-mono-avionics text-[8px] font-extrabold tracking-wider uppercase leading-none transition-all ${
                    telemetry.warnings.masterCaution || test
                      ? 'border-amber-200 bg-amber-500 text-slate-950 shadow-[0_0_14px_rgba(251,191,36,0.75)] animate-pulse'
                      : 'border-amber-950/90 bg-[#21190D] text-amber-400/60 hover:text-amber-300'
                  }`}
                >
                  CAUT
                </button>
              </div>
            </div>
          );

          return (
            <>
              <TbmPanelFrame
                hideHeader
                className="flex-1 h-full min-h-0 justify-between overflow-hidden"
              >
                <div className="flex-1 min-h-0 h-full flex flex-col sm:grid sm:grid-cols-[62px_minmax(0,1fr)_62px] md:grid-cols-[64px_minmax(0,1fr)_64px] lg:grid-cols-[66px_minmax(0,1fr)_66px] xl:grid-cols-[68px_minmax(0,1fr)_68px] gap-1 items-stretch">
                  {renderLeftWing(false)}

                  {/* CENTER: Height-constrained maximized Bendix/King EFIS EFS 40 Glass Bezel */}
                  <div className="w-full h-full min-w-0 min-h-0 flex items-center justify-center">
                    <div className="w-full h-full max-w-full max-h-full rounded-xl border-2 border-[#0A0D11] bg-[#040608] p-0 shadow-[inset_0_0_24px_rgba(0,0,0,1),0_4px_12px_rgba(0,0,0,0.65)] flex items-center justify-center overflow-hidden">
                      {telemetry.efis.efisMaster ? (
                        <div
                          ref={normalBezelRef}
                          role="button"
                          tabIndex={0}
                          aria-label={tr('Agrandir le PFD en plein écran', 'Expand PFD to fullscreen')}
                          title={tr(
                            'Cliquer pour agrandir le PFD et les panneaux latéraux en plein écran',
                            'Click to expand PFD and side strips to fullscreen',
                          )}
                          onClick={() => setIsPfdZoomed(true)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setIsPfdZoomed(true);
                            }
                          }}
                          className="relative w-full aspect-[460/325] sm:aspect-auto sm:h-full rounded-lg overflow-hidden border border-slate-700/80 bg-[#05080D] select-none cursor-zoom-in hover:border-sky-400/50 transition-colors flex items-center justify-center"
                        >
                          {renderPfdSvg(false)}
                        </div>
                      ) : (
                        <div className="w-full aspect-[460/325] sm:aspect-auto sm:h-full rounded-lg bg-[#050608] flex flex-col items-center justify-center gap-2.5 p-4 text-center font-mono-avionics">
                          <div className="text-sm font-bold tracking-widest led-red">
                            EFIS EFS 40 OFF
                          </div>
                          <div className="text-[10.5px] text-slate-400 max-w-[260px] leading-snug">
                            {tr(
                              `Vérifiez le bus batterie/avionique (${telemetry.electrical.busVolts.toFixed(1)} V) et l’interrupteur `,
                              `Check battery/avionics bus (${telemetry.electrical.busVolts.toFixed(1)} V) and the `,
                            )}
                            <span className="text-slate-200 font-semibold">EFIS PWR</span>
                            {tr('.', ' switch.')}
                          </div>
                          {isLiveMode && typeof telemetryPackets === 'number' && (
                            <div className="text-[10px] text-amber-300/90 leading-snug">
                              {telemetryPackets === 0
                                ? tr('En attente des données MSFS (0 paquet reçu)...', 'Waiting for MSFS telemetry (0 packets received)...')
                                : tr(`Télémétrie reçue (${telemetryPackets} paq.) · v3.12`, `Telemetry received (${telemetryPackets} pkt.) · v3.12`)}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              sendCommand({
                                action: 'EFIS_MASTER',
                                rpn: '1 (>L:var_EFIS_PowerSwitch)',
                                label: 'EFIS EFS 40 ON',
                              })
                            }
                            className="cockpit-key min-h-[38px] px-4 rounded-lg border border-emerald-400/70 bg-emerald-500/15 text-emerald-200 text-xs font-bold tracking-wider hover:bg-emerald-500/25"
                          >
                            {tr('ALLUMER EFIS', 'POWER ON EFIS')}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {renderRightWing(false)}
                </div>
              </TbmPanelFrame>

              {isPfdZoomed && telemetry.efis.efisMaster && (
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={tr("Revenir à l'affichage normal du PFD", 'Return to normal PFD view')}
                  onClick={() => setIsPfdZoomed(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
                      e.preventDefault();
                      setIsPfdZoomed(false);
                    }
                  }}
                  className="fixed inset-0 z-50 bg-[#030508]/95 backdrop-blur-sm p-1 sm:p-1.5 flex flex-col items-stretch justify-center cursor-zoom-out select-none"
                >
                  <div className="w-full flex-1 min-h-0 rounded-xl border-2 border-[#131822] bg-[#040608] p-1 sm:p-1.5 shadow-[0_0_50px_rgba(0,0,0,0.95)] flex flex-col overflow-y-auto sm:overflow-hidden">
                    <div className="flex-1 w-full min-h-0 flex flex-col sm:grid sm:grid-cols-[72px_minmax(0,1fr)_72px] md:grid-cols-[84px_minmax(0,1fr)_84px] lg:grid-cols-[96px_minmax(0,1fr)_96px] xl:grid-cols-[106px_minmax(0,1fr)_106px] gap-1.5 items-stretch">
                      {renderLeftWing(true)}
                      <div
                        ref={zoomedBezelRef}
                        className="relative w-full aspect-[460/325] sm:aspect-auto sm:h-full min-w-0 min-h-0 rounded-lg overflow-hidden border border-slate-700/80 bg-[#05080D] flex items-center justify-center"
                      >
                        {renderPfdSvg(true)}

                        {/* Close Zoom button at top-right sky */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsPfdZoomed(false);
                          }}
                          title={tr('Réduire le PFD', 'Close PFD zoom')}
                          aria-label={tr('Réduire le PFD', 'Close PFD zoom')}
                          className="cockpit-key absolute top-[9.5%] right-[19.5%] z-20 min-h-[28px] px-2.5 py-1 rounded-md border border-slate-500/70 bg-[#060A10]/75 font-mono-avionics text-[9.5px] font-bold text-slate-200 backdrop-blur-sm hover:border-sky-400/70"
                        >
                          {tr('✕ RÉDUIRE', '✕ CLOSE')}
                        </button>

                        {/* Compact clickable hotspot at bottom-right of zoomed PFD to toggle flight controls */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFlightControls();
                          }}
                          title={
                            showFlightControls
                              ? tr('Masquer les commandes de vol tactiles', 'Hide touch flight controls')
                              : tr('Afficher les commandes de vol tactiles', 'Show touch flight controls')
                          }
                          aria-label={
                            showFlightControls
                              ? tr('Masquer les commandes de vol tactiles', 'Hide touch flight controls')
                              : tr('Afficher les commandes de vol tactiles', 'Show touch flight controls')
                          }
                          aria-pressed={showFlightControls}
                          className={`cockpit-key absolute bottom-[0.6%] right-[0.6%] z-30 w-[28px] h-[22px] sm:w-[32px] sm:h-[24px] rounded-md border flex items-center justify-center transition-colors ${
                            showFlightControls
                              ? 'border-sky-400/65 bg-sky-950/65 text-sky-300 shadow-[0_0_10px_rgba(56,189,248,0.22)]'
                              : 'border-slate-600/50 bg-[#060A10]/55 text-slate-500 hover:text-slate-300 hover:border-slate-400/60'
                          }`}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="w-4 h-4 pointer-events-none"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <circle cx="12" cy="12" r="8.5" opacity={showFlightControls ? 0.9 : 0.55} />
                            <line x1="12" y1="6.5" x2="12" y2="17.5" />
                            <line x1="6.5" y1="12" x2="17.5" y2="12" />
                            <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
                          </svg>
                        </button>

                        {/* Isolated Memoized Dual-Thumb Flight Controls (120Hz zero-jank tracking) */}
                        {showFlightControls && (
                          <ZoomedFlightControls
                            simThrottlePct={telemetry.flightControls?.throttlePct ?? 0}
                            sendCommand={sendCommand}
                          />
                        )}
                      </div>
                      {renderRightWing(true)}
                    </div>
                  </div>
                </div>
              )}
            </>
          );
        }

        const classicPitchOffset = Math.max(-44, Math.min(44, telemetry.pitch * 2.2));
        return (
          <TbmPanelFrame
            title="EFIS EFS 40 · EADI & EHSI"
            subtitle={`QNH ${formatBaroDisplay(telemetry.efis.baroHpa, false, telemetry.efis.baroUnitInHg)}${telemetry.efis.baroStd ? ' STD' : ''}`}
            className="flex-1 h-full justify-between"
          >
            <div className="flex-1 flex flex-col items-center justify-center gap-2 max-w-[440px] w-full mx-auto">
              {/* EADI CRT TUBE (Artificial Horizon) */}
              <div className="w-full rounded-xl border-4 border-[#0A0D11] bg-[#040608] p-1.5 shadow-[inset_0_0_24px_rgba(0,0,0,1),0_4px_12px_rgba(0,0,0,0.65)]">
                {telemetry.efis.efisMaster ? (
                  <div className="relative h-40 rounded-lg overflow-hidden border border-slate-700/70 bg-[#05080C]">
                    <div
                      className="absolute inset-[-55%] transition-transform duration-150 ease-out"
                      style={{
                        transform: `rotate(${-telemetry.bank}deg) translateY(${classicPitchOffset}px)`,
                      }}
                    >
                      <div className="w-full h-1/2 bg-gradient-to-b from-[#0A4A9E] to-[#1D6AC4]" />
                      <div className="w-full h-[2px] bg-white shadow-[0_0_4px_#fff]" />
                      <div className="w-full h-1/2 bg-gradient-to-b from-[#7E491E] to-[#3E220D]" />
                      {[-10, -5, 5, 10].map((p) => (
                        <div
                          key={p}
                          className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5"
                          style={{ top: `calc(50% - ${p * 2.2}px)` }}
                        >
                          <span className="text-[7px] font-mono-avionics text-white/85">{Math.abs(p)}</span>
                          <span className="w-10 h-[1.5px] bg-white/85" />
                          <span className="text-[7px] font-mono-avionics text-white/85">{Math.abs(p)}</span>
                        </div>
                      ))}
                    </div>

                    <div className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 flex flex-col items-center">
                      <div className="w-24 h-2.5 border-t border-white/70 rounded-t-full relative">
                        <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-0 h-0 border-x-[4px] border-x-transparent border-t-[6px] border-t-amber-300" />
                      </div>
                    </div>

                    <div className="absolute top-1 left-1.5 right-1.5 flex items-center justify-between text-[9px] font-mono-avionics font-bold">
                      <span className="px-1 rounded bg-black/75 text-emerald-300">
                        {telemetry.autopilot.master ? 'AP' : telemetry.autopilot.fd ? 'FD' : 'MAN'}{' '}
                        {telemetry.autopilot.yawDamper ? 'YD' : ''}
                      </span>
                      <span className={`px-1 rounded bg-black/75 ${telemetry.autopilot.master || telemetry.autopilot.fd ? 'text-cyan-300' : 'text-slate-500'}`}>
                        {telemetry.autopilot.master || telemetry.autopilot.fd
                          ? `${activeLatMode} · ${activeVertMode}`
                          : '---'}
                      </span>
                    </div>

                    {telemetry.autopilot.fd && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="w-16 h-4 border-b-[3.5px] border-x-[2.5px] border-fuchsia-400 -translate-y-1 rounded-b-sm shadow-[0_0_8px_rgba(232,121,249,0.75)]" />
                      </div>
                    )}

                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="flex items-center gap-3">
                        <span className="w-7 h-[3px] bg-amber-400 shadow" />
                        <span className="w-2.5 h-2.5 rounded-full border-2 border-amber-400 bg-black/40" />
                        <span className="w-7 h-[3px] bg-amber-400 shadow" />
                      </div>
                    </div>

                    <div className="absolute bottom-1 left-1.5 right-1.5 flex items-end justify-between font-mono-avionics">
                      <div className="rounded bg-black/80 border border-white/15 px-1.5 py-0.5 leading-tight">
                        <div className="text-[7px] text-slate-400">IAS</div>
                        <div className="text-sm font-bold text-white">{iasRounded}</div>
                      </div>
                      <div className="rounded bg-black/75 px-1.5 py-0.5 text-[9px] text-amber-300 font-bold">
                        DH {telemetry.efis.decisionHeight}
                      </div>
                      <div className="rounded bg-black/80 border border-white/15 px-1.5 py-0.5 text-right leading-tight">
                        <div className="text-[7px] text-slate-400">ALT · {vsPrefix}{Math.round(telemetry.vs)}</div>
                        <div className="text-sm font-bold text-white">{altStr}</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-40 rounded-lg bg-[#050608] flex items-center justify-center font-mono-avionics text-xs led-red">
                    EADI OFF
                  </div>
                )}
                <div className="flex justify-between text-[9px] font-mono-avionics text-slate-400 mt-1 px-1">
                  <span>EADI · EFS 40</span>
                  <span>TAS {telemetry.tas} · GS {telemetry.gs} KT</span>
                </div>
              </div>

              {/* EHSI CRT TUBE */}
              <div className="w-full rounded-xl border-4 border-[#0A0D11] bg-[#040608] p-1.5 shadow-[inset_0_0_24px_rgba(0,0,0,1),0_4px_12px_rgba(0,0,0,0.65)]">
                {telemetry.efis.efisMaster ? (
                  <div className="relative h-40 rounded-lg overflow-hidden border border-slate-700/70 bg-[#05080D] flex items-center justify-center">
                    <div className="absolute top-1 left-1.5 text-[9px] font-mono-avionics font-bold text-cyan-300 bg-black/70 px-1 rounded">
                      HDG {headingStr}°
                    </div>
                    <div className="absolute top-1 right-1.5 text-[9px] font-mono-avionics font-bold text-amber-300 bg-black/70 px-1 rounded">
                      BUG {String(Math.round(telemetry.autopilot.targetHdg)).padStart(3, '0')}°
                    </div>
                    <div
                      className={`absolute bottom-1 left-1.5 text-[9px] font-mono-avionics font-bold bg-black/70 px-1 rounded ${
                        isAdfSource ? 'text-sky-300' : isMagentaSource ? 'text-fuchsia-300' : 'text-emerald-300'
                      }`}
                    >
                      {navSource}
                    </div>
                    <div
                      className={`absolute bottom-1 right-1.5 text-[9px] font-mono-avionics font-bold bg-black/70 px-1 rounded ${
                        isAdfSource ? 'text-sky-300' : isMagentaSource ? 'text-fuchsia-300' : 'text-emerald-300'
                      }`}
                    >
                      {isAdfSource ? 'BRG' : 'CRS'} {crsStr}°
                    </div>
                    {compassRoseSvg('w-36 h-36')}
                  </div>
                ) : (
                  <div className="h-40 rounded-lg bg-[#050608] flex items-center justify-center font-mono-avionics text-xs led-red">
                    EHSI OFF
                  </div>
                )}
                <div className="flex justify-between text-[9px] font-mono-avionics text-slate-400 mt-1 px-1">
                  <span>EHSI · {telemetry.efis.ehsiArcMode ? 'ARC' : '360°'}</span>
                  <span>VAC {telemetry.vacuumInHg.toFixed(1)} · {telemetry.gearDown ? 'GEAR DN' : 'GEAR UP'}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mt-2 shrink-0">
              {[
                { label: 'TRQ', val: `${telemetry.engine.torquePercent.toFixed(0)}%`, warn: telemetry.engine.torquePercent > tqLimit },
                { label: 'ITT', val: `${telemetry.engine.ittCelsius}°C`, warn: telemetry.engine.ittCelsius > 840 },
                { label: 'NG', val: `${telemetry.engine.ngPercent.toFixed(1)}%`, warn: telemetry.engine.ngPercent > 104.1 },
                { label: 'PROP', val: `${telemetry.engine.propRpm}`, warn: false },
                { label: 'FF', val: `${telemetry.engine.fuelFlowGph}`, warn: false },
                { label: 'DIFF PSI', val: `${telemetry.cabin.pressurizationDiffPsi.toFixed(1)}`, warn: telemetry.cabin.pressurizationDiffPsi > 6.1 },
              ].map((item) => (
                <div key={item.label} className="tbm-glass rounded-md border border-slate-800 px-1.5 py-1 text-center">
                  <div className="text-[8px] font-mono-avionics text-slate-400 tracking-wider">{item.label}</div>
                  <div className={`font-mono-avionics text-xs font-bold leading-tight ${item.warn ? 'led-red' : 'led-amber'}`}>
                    {item.val}
                  </div>
                </div>
              ))}
            </div>
          </TbmPanelFrame>
        );
      })()}
    </div>
  );
};

export const PrimaryFlightStrip = React.memo(PrimaryFlightStripInner, (prev, next) => {
  if (
    prev.section !== next.section ||
    prev.sendCommand !== next.sendCommand ||
    prev.isLiveMode !== next.isLiveMode
  ) {
    return false;
  }
  const pt = prev.telemetry;
  const nt = next.telemetry;
  if (next.section === 'alerts') {
    return (
      pt.warnings === nt.warnings &&
      pt.engine === nt.engine &&
      pt.electrical === nt.electrical &&
      pt.cabin === nt.cabin &&
      pt.deice === nt.deice &&
      pt.utility === nt.utility &&
      pt.parkingBrake === nt.parkingBrake &&
      pt.flapsPos === nt.flapsPos &&
      pt.syncedLvars === nt.syncedLvars &&
      Math.round(pt.ias) === Math.round(nt.ias) &&
      Math.round(pt.altitude) === Math.round(nt.altitude) &&
      pt.emergGearDoorOpen === nt.emergGearDoorOpen &&
      pt.emergGearBypass === nt.emergGearBypass
    );
  }
  if (pt !== nt) return false;
  if (!nt.efis.efisMaster && prev.telemetryPackets !== next.telemetryPackets) return false;
  return true;
});
