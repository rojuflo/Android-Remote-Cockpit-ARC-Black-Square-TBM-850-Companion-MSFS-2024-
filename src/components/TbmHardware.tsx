import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '../i18n/LanguageContext';

interface TbmPanelFrameProps {
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  hideHeader?: boolean;
  children: React.ReactNode;
  className?: string;
}

const ScrewHead: React.FC<{ angle?: number }> = ({ angle = 35 }) => (
  <span
    aria-hidden="true"
    className="w-1.5 h-1.5 rounded-full bg-gradient-to-br from-slate-500 via-slate-700 to-slate-900 border border-black/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_1px_2px_rgba(0,0,0,0.8)] flex items-center justify-center shrink-0"
  >
    <span
      className="relative w-1 h-1 flex items-center justify-center"
      style={{ transform: `rotate(${angle}deg)` }}
    >
      <span className="absolute w-1 h-[1px] bg-[#0B0E12] rounded-full" />
      <span className="absolute h-1 w-[1px] bg-[#0B0E12] rounded-full" />
    </span>
  </span>
);

export const TbmPanelFrame: React.FC<TbmPanelFrameProps> = ({
  title,
  subtitle,
  headerRight,
  hideHeader = false,
  children,
  className = '',
}) => {
  return (
    <section
      className={`tbm-plate relative rounded-xl border-2 border-[#12161B] ${
        hideHeader ? 'p-1' : 'p-1.5 sm:p-2'
      } flex flex-col ${className}`}
    >
      {/* 4 Authentic Corner Phillips/Dzus Fasteners */}
      <div className="pointer-events-none absolute top-0.5 left-0.5"><ScrewHead angle={22} /></div>
      <div className="pointer-events-none absolute top-0.5 right-0.5"><ScrewHead angle={68} /></div>
      <div className="pointer-events-none absolute bottom-0.5 left-0.5"><ScrewHead angle={112} /></div>
      <div className="pointer-events-none absolute bottom-0.5 right-0.5"><ScrewHead angle={42} /></div>

      {/* Compact White Silkscreen Engraved Panel Header */}
      {!hideHeader && (
        <div className="flex items-center justify-between gap-2 px-2 pb-0.5 mb-1 border-b border-white/15 shrink-0 min-h-[16px]">
          <h2 className="font-display text-[9.5px] sm:text-[10px] font-bold tracking-[0.09em] text-white/90 uppercase truncate leading-none">
            {title}
          </h2>
          <div className="flex items-center gap-1.5 shrink-0">
            {subtitle && (
              <span className="text-[7.5px] sm:text-[8px] font-mono-avionics text-slate-300/75 tracking-wider uppercase whitespace-nowrap leading-none">
                {subtitle}
              </span>
            )}
            {headerRight}
          </div>
        </div>
      )}
      {children}
    </section>
  );
};

interface TbmToggleSwitchProps {
  label: string;
  sublabel?: string;
  active: boolean;
  accent?: 'emerald' | 'amber' | 'sky';
  onToggle: () => void;
}

export const TbmToggleSwitch: React.FC<TbmToggleSwitchProps> = ({
  label,
  sublabel,
  active,
  accent = 'emerald',
  onToggle,
}) => {
  const jewelColor =
    accent === 'amber'
      ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]'
      : accent === 'sky'
        ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]'
        : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]';

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onToggle}
      className="cockpit-key rounded-lg border border-white/15 bg-[#191E25]/85 px-1.5 py-1.5 min-h-[82px] flex flex-col items-center justify-between text-center hover:border-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] w-full h-full"
    >
      {/* Top Silkscreen Legend + Tiny Jewel */}
      <div className="w-full flex items-center justify-between gap-1 px-0.5">
        <span className="text-[9.5px] font-bold tracking-[0.06em] text-white/95 uppercase truncate">
          {label}
        </span>
        <span
          aria-hidden="true"
          className={`w-2 h-2 rounded-full shrink-0 border border-black/80 ${
            active ? jewelColor : 'bg-[#0C0F14]'
          }`}
        />
      </div>

      {/* Physical Threaded Hex Nut + Chrome Bat-Handle */}
      <div className="relative my-0.5 w-9 h-10 flex items-center justify-center">
        {/* Engraved vertical silkscreen reference marks */}
        <span className="pointer-events-none absolute -left-0.5 top-0.5 text-[7px] font-mono-avionics text-white/40">
          I
        </span>
        <span className="pointer-events-none absolute -left-0.5 bottom-0.5 text-[7px] font-mono-avionics text-white/40">
          O
        </span>

        {/* Dark Recessed Grommet */}
        <div className="w-8 h-8 rounded-full bg-[#090C10] border-2 border-slate-600/80 shadow-inner flex items-center justify-center">
          {/* Hex Mounting Nut */}
          <div className="w-5 h-5 rounded-[3px] rotate-12 bg-gradient-to-b from-slate-300 via-slate-500 to-slate-700 border border-black/70 shadow-md flex items-center justify-center">
            <div className="w-3 h-3 rounded-full bg-[#0A0D12] border border-slate-600" />
          </div>
        </div>

        {/* Cast Shadow */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute w-3 h-6 rounded-full bg-black/55 blur-[2px] transition-transform duration-150 ${
            active ? '-translate-y-1.5 translate-x-1' : 'translate-y-2.5 translate-x-1'
          }`}
        />

        {/* Chrome Cylindrical Bat Lever */}
        <div
          aria-hidden="true"
          className={`tbm-bat-metal pointer-events-none absolute w-2.5 h-6 rounded-full border border-white/50 transition-transform duration-150 ${
            active ? '-translate-y-2.5 scale-y-105' : 'translate-y-2.5 opacity-90'
          }`}
        />
      </div>

      {/* Bottom Silkscreen Position */}
      <div className="flex items-center gap-1 text-[8.5px] font-mono-avionics font-bold tracking-wider uppercase truncate max-w-full">
        <span className={active ? 'text-emerald-300' : 'text-slate-400'}>
          {active ? 'ON' : 'OFF'}
        </span>
        {sublabel && <span className="text-white/45 truncate">· {sublabel}</span>}
      </div>
    </button>
  );
};

interface TbmGuardedSwitchProps {
  label: string;
  sublabel: string;
  coverOpen: boolean;
  active: boolean;
  activeLabel: string;
  inactiveLabel: string;
  onToggleCover: () => void;
  onToggleSwitch: () => void;
}

export const TbmGuardedSwitch: React.FC<TbmGuardedSwitchProps> = ({
  label,
  sublabel,
  coverOpen,
  active,
  activeLabel,
  inactiveLabel,
  onToggleCover,
  onToggleSwitch,
}) => {
  return (
    <div className="rounded-lg border-2 border-red-500/45 bg-[#151920] p-2.5 flex items-center justify-between gap-2.5">
      <div className="min-w-0">
        <div className="text-[10px] font-bold tracking-[0.08em] text-red-200 uppercase truncate">
          {label}
        </div>
        <div className="text-[9px] font-mono-avionics text-slate-400 mt-0.5 truncate">
          {sublabel}
        </div>
        <button
          type="button"
          onClick={onToggleCover}
          className={`cockpit-key mt-2 min-h-[36px] px-2.5 rounded border font-mono-avionics text-[10px] font-bold tracking-wider whitespace-nowrap ${
            coverOpen
              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
              : 'border-red-500/70 bg-red-600/25 text-red-100'
          }`}
        >
          {coverOpen ? 'FERMER CAPOT' : 'OUVRIR CAPOT'}
        </button>
      </div>

      {/* Physical Hinged Red Safety Cover over Toggle */}
      <button
        type="button"
        disabled={!coverOpen}
        onClick={onToggleSwitch}
        aria-label={`${label} ${active ? activeLabel : inactiveLabel}`}
        className={`cockpit-key relative w-16 h-20 rounded-lg border-2 overflow-hidden flex flex-col items-center justify-end pb-1.5 shrink-0 ${
          !coverOpen
            ? 'border-red-700/80 cursor-not-allowed'
            : active
              ? 'border-red-400 bg-red-950/60'
              : 'border-slate-500 bg-[#0B0E12]'
        }`}
      >
        {/* Inner Toggle Base */}
        <div className="w-8 h-8 rounded-full bg-[#090C10] border border-slate-600 flex items-center justify-center mb-1">
          <div
            className={`w-2.5 h-6 rounded-full tbm-bat-metal transition-transform duration-150 ${
              active ? '-translate-y-2' : 'translate-y-1.5'
            }`}
          />
        </div>
        <span className="font-mono-avionics text-[9px] font-bold text-slate-200">
          {active ? activeLabel : inactiveLabel}
        </span>

        {/* Hinged Red Flip Guard Overlay */}
        <div
          aria-hidden="true"
          className={`tbm-safety-guard absolute inset-x-0 top-0 rounded-t-md border-b-2 border-red-300/60 flex flex-col items-center justify-center transition-all duration-200 origin-top ${
            coverOpen ? 'h-4 opacity-90' : 'h-full opacity-95'
          }`}
        >
          {!coverOpen && (
            <span className="font-mono-avionics text-[9px] font-bold tracking-widest text-white/95 -rotate-90 whitespace-nowrap">
              GUARD
            </span>
          )}
        </div>
      </button>
    </div>
  );
};

interface TbmPushAnnunciatorProps {
  label: string;
  active: boolean;
  accent?: 'emerald' | 'amber' | 'sky' | 'red';
  onClick: () => void;
  className?: string;
}

export const TbmPushAnnunciator: React.FC<TbmPushAnnunciatorProps> = ({
  label,
  active,
  accent = 'amber',
  onClick,
  className = '',
}) => {
  const barStyle =
    accent === 'emerald'
      ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.85)]'
      : accent === 'sky'
        ? 'bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.85)]'
        : accent === 'red'
          ? 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.9)]'
          : 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.9)]';

  const textActive =
    accent === 'emerald'
      ? 'led-emerald'
      : accent === 'sky'
        ? 'text-sky-200'
        : accent === 'red'
          ? 'led-red'
          : 'led-amber';

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`cockpit-key w-full min-h-[44px] sm:min-h-[46px] rounded-md border-2 px-1.5 py-1 flex flex-col items-center justify-center gap-1.5 transition-all ${
        active
          ? 'border-[#333B46] bg-[#07090D] shadow-[inset_0_2px_6px_rgba(0,0,0,0.95)]'
          : 'border-[#0B0E12] bg-gradient-to-b from-[#232933] to-[#151A21] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_4px_rgba(0,0,0,0.65)] hover:from-[#2A313D]'
      } ${className}`}
    >
      <span
        className={`text-[9.5px] sm:text-[10.5px] font-mono-avionics font-bold tracking-[0.07em] uppercase whitespace-nowrap ${
          active ? textActive : 'text-slate-300/90'
        }`}
      >
        {label}
      </span>

      {/* Authentic Korry Dual-Slot Lens */}
      <span
        aria-hidden="true"
        className={`w-7 h-1.5 rounded-[2px] border border-black/70 transition-all ${
          active ? barStyle : 'bg-[#0C0F14]'
        }`}
      />
      <span className="sr-only">{active ? 'Actif' : 'Inactif'}</span>
    </button>
  );
};

interface TbmRotaryKnobVisualProps {
  value: number;
  min: number;
  max: number;
  accent?: 'amber' | 'sky' | 'emerald';
}

export const TbmRotaryKnobVisual: React.FC<TbmRotaryKnobVisualProps> = ({
  value,
  min,
  max,
  accent = 'amber',
}) => {
  const ratio = Math.max(0, Math.min(1, (value - min) / Math.max(1, max - min)));
  const angle = -135 + ratio * 270;
  const dotColor =
    accent === 'sky'
      ? 'bg-sky-300 shadow-[0_0_5px_#38bdf8]'
      : accent === 'emerald'
        ? 'bg-emerald-400 shadow-[0_0_5px_#34d399]'
        : 'bg-amber-400 shadow-[0_0_5px_#fbbf24]';

  return (
    <div
      aria-hidden="true"
      className="tbm-knob-knurl relative w-12 h-12 rounded-full border-2 border-black/90 flex items-center justify-center shrink-0"
    >
      <div
        className="w-8 h-8 rounded-full bg-gradient-to-b from-[#2A323D] to-[#0E1217] border border-slate-500/60 relative flex items-center justify-center shadow-inner transition-transform duration-100"
        style={{ transform: `rotate(${angle}deg)` }}
      >
        <span className={`absolute top-1 w-1 h-2.5 rounded-full ${dotColor}`} />
      </div>
    </div>
  );
};

interface TbmArcGaugeProps {
  label: string;
  value: number;
  displayValue: string;
  unit?: string;
  min: number;
  max: number;
  greenMin?: number;
  greenMax?: number;
  amberMin?: number;
  amberMax?: number;
  redMin?: number;
  warn?: boolean;
  hideDigital?: boolean;
  insideValue?: boolean;
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const s = polar(cx, cy, r, startDeg);
  const e = polar(cx, cy, r, endDeg);
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${e.x.toFixed(1)} ${e.y.toFixed(1)}`;
}

/** Authentic TBM 850 recessed circular arc dial gauge */
export const TbmArcGauge: React.FC<TbmArcGaugeProps> = ({
  label,
  value,
  displayValue,
  unit,
  min,
  max,
  greenMin,
  greenMax,
  amberMin,
  amberMax,
  redMin,
  warn = false,
  hideDigital = false,
  insideValue = false,
}) => {
  const startAngle = -130;
  const endAngle = 130;
  const span = endAngle - startAngle;
  const cy = insideValue ? 44 : 50;
  const radius = insideValue ? 35 : 36;
  const toAngle = (v: number) =>
    startAngle + Math.max(0, Math.min(1, (v - min) / Math.max(0.001, max - min))) * span;
  const needleAngle = toAngle(value);
  const needleTip = polar(50, cy, insideValue ? 29 : 31, needleAngle);
  const valFontSize = displayValue.length >= 5 ? '11.5' : displayValue.length >= 4 ? '12.5' : '13.5';

  return (
    <div
      className={`tbm-glass rounded-xl border ${
        warn ? 'border-red-500/80 shadow-[0_0_10px_rgba(239,68,68,0.35)]' : 'border-slate-700/70'
      } ${hideDigital || insideValue ? 'p-0.5' : 'p-1'} flex flex-col items-center justify-center relative h-full min-h-0`}
      aria-label={`${label} ${displayValue}${unit ? ` ${unit}` : ''}`}
      title={`${label} : ${displayValue}${unit ? ` ${unit}` : ''}`}
    >
      <svg
        viewBox={insideValue ? '0 4 100 80' : hideDigital ? '0 8 100 74' : '0 0 100 84'}
        className={
          insideValue
            ? 'w-full h-full max-h-full'
            : hideDigital
              ? 'w-full h-auto max-h-[76px] aspect-[100/74]'
              : 'w-full max-w-[140px] flex-1 min-h-0 max-h-full'
        }
        aria-hidden="true"
      >
        {/* Outer bezel dial track */}
        <path
          d={arcPath(50, cy, radius, startAngle, endAngle)}
          fill="none"
          stroke="#1E293B"
          strokeWidth="6"
          strokeLinecap="round"
        />

        {/* Green Normal Operating Arc */}
        {greenMin !== undefined && greenMax !== undefined && (
          <path
            d={arcPath(50, cy, radius, toAngle(greenMin), toAngle(greenMax))}
            fill="none"
            stroke="#22C55E"
            strokeWidth="5"
          />
        )}

        {/* Amber Caution Arc */}
        {amberMin !== undefined && amberMax !== undefined && (
          <path
            d={arcPath(50, cy, radius, toAngle(amberMin), toAngle(amberMax))}
            fill="none"
            stroke="#F59E0B"
            strokeWidth="5"
          />
        )}

        {/* Redline Segment */}
        {redMin !== undefined && (
          <path
            d={arcPath(50, cy, radius, toAngle(redMin), endAngle)}
            fill="none"
            stroke="#EF4444"
            strokeWidth="6"
          />
        )}

        {/* Tick marks */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const a = startAngle + t * span;
          const p1 = polar(50, cy, radius - 7, a);
          const p2 = polar(50, cy, radius + 3, a);
          return (
            <line
              key={t}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="#E2E8F0"
              strokeWidth="1.4"
              opacity="0.7"
            />
          );
        })}

        {/* White Instrument Needle */}
        <line
          x1="50"
          y1={cy}
          x2={needleTip.x}
          y2={needleTip.y}
          stroke={warn ? '#FF4D4F' : '#F8FAFC'}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="50" cy={cy} r={insideValue ? 3.8 : 4.5} fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />

        {/* Inside Digital Readout (between arc opening and label) */}
        {insideValue && (
          <text
            x="50"
            y="64"
            textAnchor="middle"
            fill={warn ? '#FF4D4F' : '#FFB020'}
            fontSize={valFontSize}
            fontFamily="JetBrains Mono, monospace"
            fontWeight="800"
          >
            {displayValue}
          </text>
        )}

        {/* Engraved Label */}
        <text
          x="50"
          y={insideValue ? '78' : hideDigital ? '76' : '74'}
          textAnchor="middle"
          fill={warn ? '#FCA5A5' : '#CBD5E1'}
          fontSize={insideValue ? '9.5' : hideDigital ? '10.5' : '9'}
          fontFamily="JetBrains Mono, monospace"
          fontWeight="800"
          letterSpacing="0.6"
        >
          {label}
        </text>
      </svg>

      {/* Recessed LED Digital Window (hidden in pure analog or inside-value mode) */}
      {!hideDigital && !insideValue && (
        <div
          className={`font-mono-avionics text-xs sm:text-sm md:text-base lg:text-lg font-bold leading-none -mt-1 shrink-0 pb-0.5 ${
            warn ? 'led-red' : 'led-amber'
          }`}
        >
          {displayValue}
          {unit && <span className="text-[9px] md:text-[10px] text-slate-400 ml-0.5">{unit}</span>}
        </div>
      )}
    </div>
  );
};

export interface TbmEncoderKeypadConfig {
  numeric?: boolean;
  keypadValue?: number;
  keypadMin?: number;
  keypadMax?: number;
  keypadUnit?: string;
  decimals?: number;
  allowNegative?: boolean;
  fineStepLabel?: string;
  fastStepLabel?: string;
  onDirectSet?: (val: number) => void;
  onFineStep?: (dir: -1 | 1) => void;
  onFastStep?: (dir: -1 | 1) => void;
}

export interface TbmRotaryEncoderProps {
  label: string;
  value: number;
  displayValue: string;
  primaryTag?: string;
  secondaryTag?: string;
  secondaryDisplay?: string;
  secondaryTone?: 'sky' | 'amber' | 'emerald';
  min: number;
  max: number;
  ariaLabel: string;
  accent?: 'amber' | 'sky' | 'emerald' | 'fuchsia';
  hasFastTier?: boolean;
  stepHint?: string;
  leftHint?: string;
  rightHint?: string;
  stepBadge?: (dir: -1 | 1, fast: boolean) => string;
  onStep: (dir: -1 | 1, fast: boolean) => void;
  extraControl?: React.ReactNode;
  layout?: 'row' | 'dial' | 'compactKnob' | 'cornerKnob';
  size?: 'sm' | 'md' | 'lg';
  hudAlign?: 'center' | 'left' | 'right';
  knobPosition?: 'left' | 'right';
  keypad?: TbmEncoderKeypadConfig;
}

const DIAL_DEAD_ZONE = 9;
const DIAL_MAX_DRAG = 78;

/**
 * Tactile avionics rotary encoder:
 * - Click/touch & hold on the knob, then move left to decrease or right to increase continuously.
 * - Speed scales smoothly with horizontal hold offset and unlocks fast tier past threshold.
 * - Quick tap on left/right side steps -1 / +1; mouse wheel & arrow keys also supported.
 * - `layout="dial"` places label + digital readout above an ergonomic knurled rotary dial.
 */
export const TbmRotaryEncoder: React.FC<TbmRotaryEncoderProps> = ({
  label,
  value,
  displayValue,
  primaryTag,
  secondaryTag,
  secondaryDisplay,
  secondaryTone = 'sky',
  min,
  max,
  ariaLabel,
  accent = 'amber',
  hasFastTier = false,
  stepHint,
  leftHint = '-',
  rightHint = '+',
  stepBadge,
  onStep,
  extraControl,
  layout = 'dial',
  size = 'md',
  hudAlign = 'center',
  knobPosition = 'left',
  keypad,
}) => {
  const { lang, tr } = useLanguage();
  const [knobActive, setKnobActive] = useState(false);
  const [offsetNorm, setOffsetNorm] = useState(0); // -1..+1 relative to press origin
  const [activeFast, setActiveFast] = useState(false);
  const [lastActiveDir, setLastActiveDir] = useState<-1 | 1 | 0>(0);
  const [stepAngle, setStepAngle] = useState(0);
  const [showHud, setShowHud] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [keypadBuffer, setKeypadBuffer] = useState('');
  const [keypadError, setKeypadError] = useState<string | null>(null);

  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  const timerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const hudTimerRef = useRef<number | null>(null);
  const knobElRef = useRef<HTMLDivElement | null>(null);

  const startXRef = useRef(0);
  const pointerIdRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const crossedDeadZoneRef = useRef(false);

  const holdStateRef = useRef<{
    active: boolean;
    dir: -1 | 1;
    fast: boolean;
    intervalMs: number;
  }>({ active: false, dir: 1, fast: false, intervalMs: 680 });

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const setGlobalRotaryHold = (active: boolean) => {
    try {
      window.dispatchEvent(new CustomEvent('arc:rotary-hold', { detail: { active } }));
      if (!active) {
        window.dispatchEvent(new CustomEvent('arc:flush-coalesced'));
      }
    } catch {
      // ignore if unavailable
    }
  };

  const triggerHud = (activeNow: boolean) => {
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
      hudTimerRef.current = null;
    }
    setShowHud(true);
    if (!activeNow) {
      hudTimerRef.current = window.setTimeout(() => {
        setShowHud(false);
        hudTimerRef.current = null;
      }, 1500);
    }
  };

  useEffect(() => {
    return () => {
      stopTimer();
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        setGlobalRotaryHold(false);
      }
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (knobActive) {
      triggerHud(true);
    }
  }, [displayValue, knobActive]);

  const flashFeedback = (dir: -1 | 1, fast: boolean) => {
    setLastActiveDir(dir);
    setActiveFast(fast);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      if (!holdStateRef.current.active) {
        setActiveFast(false);
        setLastActiveDir(0);
      }
    }, 280);
  };

  const emitStep = (dir: -1 | 1, forceFast: boolean) => {
    const accelFast = hasFastTier && forceFast;
    if (max <= min) {
      setStepAngle((prev) => prev + dir * (accelFast ? 36 : 18));
    }
    flashFeedback(dir, accelFast);
    triggerHud(holdStateRef.current.active);
    onStepRef.current(dir, accelFast);
  };

  const scheduleNext = (initialDelay = false) => {
    stopTimer();
    const st = holdStateRef.current;
    if (!st.active) return;
    const baseInterval = Math.max(90, Math.round(st.intervalMs));
    const dynamicInterval = initialDelay ? Math.max(baseInterval, 340) : baseInterval;
    timerRef.current = window.setTimeout(() => {
      const cur = holdStateRef.current;
      if (!cur.active) return;
      emitStep(cur.dir, cur.fast);
      scheduleNext(false);
    }, dynamicInterval);
  };

  const endInteraction = (releaseX?: number, target?: HTMLDivElement) => {
    const wasTap = !crossedDeadZoneRef.current;
    isDraggingRef.current = false;
    holdStateRef.current.active = false;
    stopTimer();

    if (pointerIdRef.current !== null && target) {
      try {
        if (target.hasPointerCapture(pointerIdRef.current)) {
          target.releasePointerCapture(pointerIdRef.current);
        }
      } catch {
        // ignore capture release errors
      }
    }

    if (wasTap && releaseX !== undefined && target) {
      const rect = target.getBoundingClientRect();
      const rel = (releaseX - rect.left) / Math.max(1, rect.width);
      if (rel < 0.36) {
        emitStep(-1, false);
      } else if (rel > 0.64) {
        emitStep(1, false);
      }
    }

    // Release hold and send ONLY the exact final displayed value to the simulator
    setGlobalRotaryHold(false);

    pointerIdRef.current = null;
    crossedDeadZoneRef.current = false;
    setKnobActive(false);
    setOffsetNorm(0);
    setActiveFast(false);
    setLastActiveDir(0);
    triggerHud(false);
  };

  const handleKnobDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    startXRef.current = e.clientX;
    pointerIdRef.current = e.pointerId;
    isDraggingRef.current = true;
    crossedDeadZoneRef.current = false;
    setGlobalRotaryHold(true);
    setKnobActive(true);
    setOffsetNorm(0);
    setActiveFast(false);
    setLastActiveDir(0);
    triggerHud(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
  };

  const handleKnobMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || pointerIdRef.current !== e.pointerId) return;
    triggerHud(true);
    const dx = e.clientX - startXRef.current;
    const absDx = Math.abs(dx);

    if (absDx <= DIAL_DEAD_ZONE) {
      holdStateRef.current.active = false;
      stopTimer();
      setOffsetNorm((dx / DIAL_MAX_DRAG) * 0.4);
      setActiveFast(false);
      setLastActiveDir(0);
      return;
    }

    const dir: -1 | 1 = dx > 0 ? 1 : -1;
    const norm = Math.min(1, (absDx - DIAL_DEAD_ZONE) / (DIAL_MAX_DRAG - DIAL_DEAD_ZONE));
    const wasActive = holdStateRef.current.active;
    const wasFast = holdStateRef.current.fast;
    const dirChanged = holdStateRef.current.dir !== dir;

    // Fast tier reachable near screen edges while keeping hysteresis against accidental jumps
    const fast = hasFastTier && (wasFast && !dirChanged ? norm >= 0.66 : norm >= 0.76);

    // Compact progressive curve: controllable fine ticks near center, rapid ramp within ~69px
    const minHz = 1.6;
    const maxHz = 10.5;
    const hz = minHz + (maxHz - minHz) * Math.pow(norm, 1.95);
    const intervalMs = Math.round(1000 / hz);

    const prevIntervalMs = holdStateRef.current.intervalMs;
    holdStateRef.current = { active: true, dir, fast, intervalMs };

    setOffsetNorm(dir * norm);
    setLastActiveDir(dir);
    setActiveFast(fast);

    if (!wasActive || dirChanged) {
      crossedDeadZoneRef.current = true;
      emitStep(dir, fast);
      scheduleNext(true);
    } else if (wasFast !== fast || Math.abs(intervalMs - prevIntervalMs) >= 40) {
      scheduleNext(false);
    }
  };

  const emitStepRef = useRef(emitStep);
  emitStepRef.current = emitStep;

  useEffect(() => {
    const el = knobElRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dir: -1 | 1 = e.deltaY < 0 || e.deltaX > 0 ? 1 : -1;
      const fast = e.shiftKey;
      triggerHud(false);
      emitStepRef.current(dir, fast);
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, []);

  const baseAngle =
    max > min
      ? -135 + Math.max(0, Math.min(1, (value - min) / (max - min))) * 270
      : stepAngle;
  const visualAngle = baseAngle + offsetNorm * 28;

  const dotColor =
    accent === 'sky'
      ? 'bg-sky-300 shadow-[0_0_6px_#38bdf8]'
      : accent === 'emerald'
        ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
        : accent === 'fuchsia'
          ? 'bg-fuchsia-400 shadow-[0_0_6px_#e879f9]'
          : 'bg-amber-400 shadow-[0_0_6px_#fbbf24]';

  const valueColor =
    accent === 'sky'
      ? 'text-sky-300'
      : accent === 'emerald'
        ? 'led-emerald'
        : accent === 'fuchsia'
          ? 'text-fuchsia-300'
          : 'led-amber';

  const accentStroke =
    accent === 'sky'
      ? '#38BDF8'
      : accent === 'emerald'
        ? '#34D399'
        : accent === 'fuchsia'
          ? '#E879F9'
          : '#FFB020';

  const ringClass = knobActive
    ? accent === 'sky'
      ? 'ring-2 ring-sky-400/90 shadow-[0_0_16px_rgba(56,189,248,0.45)]'
      : accent === 'emerald'
        ? 'ring-2 ring-emerald-400/90 shadow-[0_0_16px_rgba(52,211,153,0.45)]'
        : accent === 'fuchsia'
          ? 'ring-2 ring-fuchsia-400/90 shadow-[0_0_16px_rgba(232,121,249,0.45)]'
          : 'ring-2 ring-amber-400/90 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
    : 'hover:ring-1 hover:ring-white/30';

  const activeDir: -1 | 1 = offsetNorm < 0 ? -1 : 1;
  const liveBadge =
    knobActive && Math.abs(offsetNorm) > 0.08
      ? stepBadge
        ? stepBadge(activeDir, activeFast)
        : activeDir > 0
          ? '+'
          : '-'
      : null;

  const hudBorderClass =
    accent === 'sky'
      ? 'border-sky-400'
      : accent === 'emerald'
        ? 'border-emerald-400'
        : accent === 'fuchsia'
          ? 'border-fuchsia-400'
          : 'border-amber-400';

  const hudBgClass =
    accent === 'sky'
      ? 'bg-[#061524]/95'
      : accent === 'emerald'
        ? 'bg-[#061a12]/95'
        : accent === 'fuchsia'
          ? 'bg-[#190619]/95'
          : 'bg-[#140e05]/95';

  const hudShadowClass =
    accent === 'sky'
      ? 'shadow-[0_0_24px_rgba(56,189,248,0.7),0_8px_20px_rgba(0,0,0,0.9)]'
      : accent === 'emerald'
        ? 'shadow-[0_0_24px_rgba(52,211,153,0.7),0_8px_20px_rgba(0,0,0,0.9)]'
        : accent === 'fuchsia'
          ? 'shadow-[0_0_24px_rgba(232,121,249,0.7),0_8px_20px_rgba(0,0,0,0.9)]'
          : 'shadow-[0_0_24px_rgba(251,191,36,0.7),0_8px_20px_rgba(0,0,0,0.9)]';

  const hudCaretClass =
    accent === 'sky'
      ? 'border-t-sky-400'
      : accent === 'emerald'
        ? 'border-t-emerald-400'
        : accent === 'fuchsia'
          ? 'border-t-fuchsia-400'
          : 'border-t-amber-400';

  const floatingHud = showHud ? (
    <div
      className={`absolute -top-14 sm:-top-16 ${
        hudAlign === 'right'
          ? 'right-0 translate-x-0 items-end'
          : hudAlign === 'left'
            ? 'left-0 sm:left-2 translate-x-0 items-start'
            : 'left-1/2 -translate-x-1/2 items-center'
      } z-50 pointer-events-none flex flex-col select-none`}
      style={{ filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.9))' }}
      aria-hidden="true"
    >
      <div
        className={`px-3 py-1 rounded-lg border-2 ${hudBorderClass} ${hudBgClass} ${hudShadowClass} backdrop-blur-md flex flex-col items-center min-w-[76px] whitespace-nowrap`}
      >
        <span className="text-[8px] sm:text-[9px] font-mono-avionics font-bold text-slate-300 uppercase tracking-widest leading-none">
          {label}
        </span>
        <div className="flex items-center gap-1.5 mt-0.5">
          {primaryTag && (
            <span className="text-[8px] sm:text-[9px] font-mono-avionics font-bold text-slate-400 uppercase tracking-wider">
              {primaryTag}
            </span>
          )}
          <span className={`font-mono-avionics text-lg sm:text-2xl font-black leading-tight ${valueColor}`}>
            {displayValue}
          </span>
          {liveBadge && (
            <span
              className={`rounded px-1.5 py-0.2 text-[8.5px] font-mono-avionics font-extrabold ${
                activeFast ? 'bg-amber-400 text-slate-950' : 'bg-white/15 text-slate-100'
              }`}
            >
              {liveBadge}
            </span>
          )}
        </div>
        {secondaryDisplay && (
          <div className="flex items-center gap-1.5 mt-0.5 pt-0.5 border-t border-white/10 w-full justify-center">
            {secondaryTag && (
              <span className="text-[8px] font-mono-avionics font-bold text-slate-400 uppercase tracking-wider">
                {secondaryTag}
              </span>
            )}
            <span
              className={`font-mono-avionics text-xs sm:text-sm font-bold leading-none ${
                secondaryTone === 'amber'
                  ? 'text-amber-300'
                  : secondaryTone === 'emerald'
                    ? 'text-emerald-300'
                    : 'text-sky-300'
              }`}
            >
              {secondaryDisplay}
            </span>
          </div>
        )}
      </div>
      <div
        className={`w-0 h-0 border-x-[5px] border-x-transparent border-t-[6px] ${hudCaretClass} ${
          hudAlign === 'right' ? 'mr-3' : hudAlign === 'left' ? 'ml-3' : ''
        }`}
      />
    </div>
  ) : null;

  const kMin = keypad?.keypadMin ?? min;
  const kMax = keypad?.keypadMax ?? max;
  const kUnit = keypad?.keypadUnit ?? '';
  const kDecimals = keypad?.decimals ?? 0;
  const kAllowNegative = keypad?.allowNegative ?? kMin < 0;
  const numericEnabled = keypad?.numeric !== false && Boolean(keypad?.onDirectSet);
  const derivedFineLabel =
    keypad?.fineStepLabel ??
    (stepBadge ? stepBadge(1, false).replace(/^[+-]/, '') : '1');
  const derivedFastLabel =
    keypad?.fastStepLabel ??
    (hasFastTier && stepBadge
      ? stepBadge(1, true).replace(/^[+-]/, '')
      : stepBadge
        ? `${stepBadge(1, false).replace(/^[+-]/, '')}×5`
        : '5');

  const triggerFineInModal = (dir: -1 | 1) => {
    setKeypadBuffer('');
    setKeypadError(null);
    if (keypad?.onFineStep) {
      keypad.onFineStep(dir);
    } else {
      emitStep(dir, false);
    }
  };

  const triggerFastInModal = (dir: -1 | 1) => {
    setKeypadBuffer('');
    setKeypadError(null);
    if (keypad?.onFastStep) {
      keypad.onFastStep(dir);
    } else if (hasFastTier) {
      emitStep(dir, true);
    } else {
      for (let i = 0; i < 5; i += 1) {
        emitStep(dir, false);
      }
    }
  };

  const openKeypad = () => {
    setKeypadBuffer('');
    setKeypadError(null);
    setKeypadOpen(true);
  };

  const appendDigit = (ch: string) => {
    setKeypadError(null);
    setKeypadBuffer((prev) => {
      if (ch === '.') {
        if (kDecimals <= 0 || prev.includes('.')) return prev;
        return prev === '' || prev === '-' ? `${prev}0.` : `${prev}.`;
      }
      if (prev.replace('-', '').length >= 8) return prev;
      if (prev === '0') return ch;
      if (prev === '-0') return `-${ch}`;
      return `${prev}${ch}`;
    });
  };

  const toggleSignInBuffer = () => {
    if (!kAllowNegative) return;
    setKeypadError(null);
    setKeypadBuffer((prev) => (prev.startsWith('-') ? prev.slice(1) : `-${prev}`));
  };

  const backspaceBuffer = () => {
    setKeypadError(null);
    setKeypadBuffer((prev) => prev.slice(0, -1));
  };

  const clearBuffer = () => {
    setKeypadError(null);
    setKeypadBuffer('');
  };

  const commitKeypad = () => {
    if (!numericEnabled || !keypad?.onDirectSet) {
      setKeypadOpen(false);
      return;
    }
    const trimmed = keypadBuffer.trim();
    if (!trimmed || trimmed === '-' || trimmed === '.') {
      setKeypadOpen(false);
      return;
    }
    let parsed = Number(trimmed.replace(',', '.'));
    if (!Number.isFinite(parsed)) {
      setKeypadError(tr('Valeur invalide', 'Invalid value'));
      return;
    }
    if (kDecimals === 2 && kMax < 40 && parsed >= 2700 && parsed <= 3200) {
      parsed = Number((parsed / 100).toFixed(2));
    }
    if (parsed < kMin || parsed > kMax) {
      setKeypadError(
        tr(
          `Plage : ${kMin} à ${kMax}${kUnit ? ` ${kUnit}` : ''}`,
          `Range: ${kMin} to ${kMax}${kUnit ? ` ${kUnit}` : ''}`
        )
      );
      return;
    }
    keypad.onDirectSet(parsed);
    setKeypadOpen(false);
  };

  useEffect(() => {
    if (!keypadOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setKeypadOpen(false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        commitKeypad();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspaceBuffer();
      } else if (/^[0-9]$/.test(e.key) && numericEnabled) {
        e.preventDefault();
        appendDigit(e.key);
      } else if ((e.key === '.' || e.key === ',') && numericEnabled && kDecimals > 0) {
        e.preventDefault();
        appendDigit('.');
      } else if (e.key === '-' && numericEnabled && kAllowNegative) {
        e.preventDefault();
        toggleSignInBuffer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const keypadModal =
    keypadOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3"
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) setKeypadOpen(false);
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={tr(`Réglage ${label}`, `Adjust ${label}`)}
              className={`w-full max-w-[330px] rounded-2xl border-2 ${hudBorderClass} bg-[#0D1117] shadow-[0_20px_60px_rgba(0,0,0,0.9)] p-3 flex flex-col gap-2.5`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono-avionics text-xs font-extrabold tracking-wider text-slate-200 uppercase truncate">
                    {label}
                  </div>
                  {numericEnabled && (
                    <div className="font-mono-avionics text-[10px] text-slate-400">
                      {tr('Plage :', 'Range:')}{' '}
                      {kMin.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} ..{' '}
                      {kMax.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')}
                      {kUnit ? ` ${kUnit}` : ''}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setKeypadOpen(false)}
                  aria-label={tr('Fermer', 'Close')}
                  className="cockpit-key w-8 h-8 rounded-lg border border-white/15 bg-[#171D26] text-slate-300 hover:text-white hover:border-white/35 font-mono-avionics text-sm font-bold flex items-center justify-center shrink-0"
                >
                  ✕
                </button>
              </div>

              {/* Current + Buffer Readout */}
              <div className="tbm-glass rounded-xl border border-slate-700/80 px-3 py-2 flex items-center justify-between gap-2">
                <div className="flex flex-col min-w-0">
                  <span className="text-[9px] font-mono-avionics text-slate-400 uppercase tracking-wider">
                    {tr('Actuel', 'Current')}
                    {primaryTag ? ` · ${primaryTag}` : ''}
                  </span>
                  <span className={`font-mono-avionics text-lg font-extrabold leading-tight ${valueColor}`}>
                    {displayValue}
                  </span>
                  {secondaryDisplay && (
                    <span
                      className={`font-mono-avionics text-[11px] font-bold leading-tight mt-0.5 ${
                        secondaryTone === 'amber'
                          ? 'text-amber-300'
                          : secondaryTone === 'emerald'
                            ? 'text-emerald-300'
                            : 'text-sky-300'
                      }`}
                    >
                      {secondaryTag ? `${secondaryTag} ` : ''}
                      {secondaryDisplay}
                    </span>
                  )}
                </div>
                {numericEnabled && (
                  <div className="flex flex-col items-end min-w-0">
                    <span className="text-[9px] font-mono-avionics text-slate-400 uppercase tracking-wider">
                      {tr('Nouveau', 'New')}
                    </span>
                    <span
                      className={`font-mono-avionics text-xl font-black leading-tight tracking-wide ${
                        keypadBuffer ? 'text-white' : 'text-slate-500'
                      }`}
                    >
                      {keypadBuffer || '---'}
                      {keypadBuffer && kUnit ? (
                        <span className="text-xs font-bold text-slate-400 ml-1">{kUnit}</span>
                      ) : null}
                    </span>
                  </div>
                )}
              </div>

              {keypadError && (
                <div className="rounded-lg border border-red-400/50 bg-red-500/15 px-2.5 py-1 text-center font-mono-avionics text-[11px] font-bold text-red-300">
                  {keypadError}
                </div>
              )}

              {/* Fine & Fast +/- Row */}
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => triggerFastInModal(-1)}
                  className="cockpit-key min-h-[42px] rounded-lg border border-amber-400/40 bg-[#1B212B] hover:border-amber-300 text-amber-200 font-mono-avionics text-xs font-extrabold flex flex-col items-center justify-center leading-tight"
                >
                  <span>-{derivedFastLabel}</span>
                  <span className="text-[8px] font-bold text-amber-400/75 uppercase">{tr('Rapide', 'Fast')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerFineInModal(-1)}
                  className="cockpit-key min-h-[42px] rounded-lg border border-white/15 bg-[#161B24] hover:border-white/40 text-slate-100 font-mono-avionics text-xs font-extrabold flex flex-col items-center justify-center leading-tight"
                >
                  <span>-{derivedFineLabel}</span>
                  <span className="text-[8px] font-bold text-slate-400 uppercase">{tr('Fin', 'Fine')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerFineInModal(1)}
                  className="cockpit-key min-h-[42px] rounded-lg border border-white/15 bg-[#161B24] hover:border-white/40 text-slate-100 font-mono-avionics text-xs font-extrabold flex flex-col items-center justify-center leading-tight"
                >
                  <span>+{derivedFineLabel}</span>
                  <span className="text-[8px] font-bold text-slate-400 uppercase">{tr('Fin', 'Fine')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerFastInModal(1)}
                  className="cockpit-key min-h-[42px] rounded-lg border border-amber-400/40 bg-[#1B212B] hover:border-amber-300 text-amber-200 font-mono-avionics text-xs font-extrabold flex flex-col items-center justify-center leading-tight"
                >
                  <span>+{derivedFastLabel}</span>
                  <span className="text-[8px] font-bold text-amber-400/75 uppercase">{tr('Rapide', 'Fast')}</span>
                </button>
              </div>

              {/* Numeric Keypad Grid */}
              {numericEnabled && (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    {['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((digit) => (
                      <button
                        key={digit}
                        type="button"
                        onClick={() => appendDigit(digit)}
                        className="cockpit-key min-h-[44px] rounded-lg border border-white/15 bg-[#161C25] hover:border-white/35 active:bg-white/15 font-mono-avionics text-lg font-extrabold text-slate-100"
                      >
                        {digit}
                      </button>
                    ))}
                    {kAllowNegative ? (
                      <button
                        type="button"
                        onClick={toggleSignInBuffer}
                        className="cockpit-key min-h-[44px] rounded-lg border border-sky-400/40 bg-[#161C25] hover:border-sky-300 font-mono-avionics text-base font-extrabold text-sky-300"
                      >
                        +/−
                      </button>
                    ) : kDecimals > 0 ? (
                      <button
                        type="button"
                        onClick={() => appendDigit('.')}
                        className="cockpit-key min-h-[44px] rounded-lg border border-white/15 bg-[#161C25] hover:border-white/35 font-mono-avionics text-xl font-extrabold text-slate-100"
                      >
                        .
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={clearBuffer}
                        className="cockpit-key min-h-[44px] rounded-lg border border-white/15 bg-[#161C25] hover:border-white/35 font-mono-avionics text-sm font-extrabold text-slate-400"
                      >
                        C
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => appendDigit('0')}
                      className="cockpit-key min-h-[44px] rounded-lg border border-white/15 bg-[#161C25] hover:border-white/35 active:bg-white/15 font-mono-avionics text-lg font-extrabold text-slate-100"
                    >
                      0
                    </button>
                    <button
                      type="button"
                      onClick={backspaceBuffer}
                      aria-label={tr('Effacer dernier chiffre', 'Delete last digit')}
                      className="cockpit-key min-h-[44px] rounded-lg border border-white/15 bg-[#161C25] hover:border-white/35 font-mono-avionics text-base font-extrabold text-amber-300"
                    >
                      ⌫
                    </button>
                  </div>

                  {/* Bottom Confirm / Clear Row */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => (keypadBuffer ? clearBuffer() : setKeypadOpen(false))}
                      className="cockpit-key min-h-[42px] rounded-lg border border-white/15 bg-[#171D26] hover:border-white/35 font-mono-avionics text-xs font-bold text-slate-300 uppercase"
                    >
                      {keypadBuffer ? tr('Effacer', 'Clear') : tr('Fermer', 'Close')}
                    </button>
                    <button
                      type="button"
                      onClick={commitKeypad}
                      className="cockpit-key min-h-[42px] rounded-lg border border-emerald-400/75 bg-emerald-500/25 hover:bg-emerald-500/35 font-mono-avionics text-xs font-extrabold text-emerald-200 uppercase tracking-wider"
                    >
                      {tr('Valider', 'Enter')}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>,
          document.body,
        )
      : null;

  const renderKeypadTrigger = (compact = false) => (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        openKeypad();
      }}
      title={tr(`Pavé numérique & +/- (${label})`, `Numeric keypad & +/- (${label})`)}
      aria-label={tr(`Ouvrir le pavé numérique pour ${label}`, `Open numeric keypad for ${label}`)}
      className={`cockpit-key ${
        compact ? 'w-4 h-4 rounded-[4px]' : 'w-5 h-5 rounded'
      } border border-white/15 bg-white/[0.04] hover:border-amber-400/60 hover:bg-amber-400/15 text-slate-400 hover:text-amber-300 flex items-center justify-center shrink-0 transition-colors`}
    >
      <svg viewBox="0 0 12 12" className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} fill="currentColor" aria-hidden="true">
        <rect x="1" y="1" width="2.3" height="2.3" rx="0.5" />
        <rect x="4.85" y="1" width="2.3" height="2.3" rx="0.5" />
        <rect x="8.7" y="1" width="2.3" height="2.3" rx="0.5" />
        <rect x="1" y="4.85" width="2.3" height="2.3" rx="0.5" />
        <rect x="4.85" y="4.85" width="2.3" height="2.3" rx="0.5" />
        <rect x="8.7" y="4.85" width="2.3" height="2.3" rx="0.5" />
        <rect x="1" y="8.7" width="2.3" height="2.3" rx="0.5" />
        <rect x="4.85" y="8.7" width="2.3" height="2.3" rx="0.5" />
        <rect x="8.7" y="8.7" width="2.3" height="2.3" rx="0.5" />
      </svg>
    </button>
  );

  if (layout === 'compactKnob') {
    return (
      <>
        <div
          className={`relative ${showHud ? 'z-50' : 'z-10'} flex flex-col items-center justify-center shrink-0`}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            ref={knobElRef}
            role="slider"
            tabIndex={0}
            aria-label={`${ariaLabel} (maintenir et glisser gauche/droite)`}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={value}
            onPointerDown={handleKnobDown}
            onPointerMove={handleKnobMove}
            onPointerUp={(e) => endInteraction(e.clientX, e.currentTarget)}
            onPointerCancel={(e) => endInteraction(undefined, e.currentTarget)}
            onLostPointerCapture={(e) => {
              if (knobActive) endInteraction(undefined, e.currentTarget);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault();
                triggerHud(false);
                emitStep(1, e.shiftKey);
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault();
                triggerHud(false);
                emitStep(-1, e.shiftKey);
              }
            }}
            title={`${label} : maintenir et glisser gauche (-) ou droite (+)`}
            className={`tbm-knob-knurl relative w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 border-black/90 flex items-center justify-center shrink-0 touch-none select-none cursor-ew-resize transition-shadow focus:outline-none focus:ring-2 focus:ring-amber-400/70 ${ringClass}`}
          >
            {floatingHud}
            <div
              className="w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-full bg-gradient-to-b from-[#2A323D] to-[#0E1217] border border-slate-500/60 relative flex items-center justify-center shadow-inner transition-transform duration-75"
              style={{ transform: `rotate(${visualAngle}deg)` }}
            >
              <span className={`absolute top-0.5 w-1 h-1.5 rounded-full ${dotColor}`} />
            </div>
            {activeFast && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 rounded px-0.5 py-0 text-[6.5px] font-mono-avionics font-extrabold bg-amber-400 text-slate-950 shadow"
              >
                »
              </span>
            )}
          </div>
          <div className="flex items-center justify-center gap-1 mt-0.5">
            <span className="text-[7.5px] font-mono-avionics font-bold text-slate-400 tracking-wider uppercase">
              VOL
            </span>
            {renderKeypadTrigger(true)}
          </div>
        </div>
        {keypadModal}
      </>
    );
  }

  if (layout === 'cornerKnob') {
    return (
      <>
        <div
          className={`relative ${showHud ? 'z-40' : 'z-0'} h-full min-h-0 rounded-xl border border-white/15 bg-[#151A21] px-1.5 py-1 lg:p-1.5 flex flex-col justify-between min-w-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]`}
        >
          {/* Top-Left: Label & Numerical Value */}
          <div className="flex flex-col items-start min-w-0 w-full">
            <div className="flex items-center justify-between gap-1 w-full min-w-0">
              <span className="text-[9px] font-mono-avionics text-slate-400 uppercase tracking-wider leading-none truncate">
                {label}
              </span>
              {renderKeypadTrigger(true)}
            </div>
          <div className="flex items-baseline gap-1 mt-0.5 lg:mt-1 min-w-0">
            <span
              className={`font-mono-avionics text-sm sm:text-base lg:text-lg font-bold leading-none tracking-wide whitespace-nowrap truncate ${valueColor}`}
            >
              {displayValue}
            </span>
            {liveBadge && (
              <span
                className={`rounded px-1 py-0 text-[8px] font-mono-avionics font-extrabold ${
                  activeFast ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-100'
                }`}
              >
                {liveBadge}
              </span>
            )}
          </div>
        </div>

        {/* Bottom Area: Knob in bottom-left corner, Controls aligned on bottom-right */}
        <div className="flex items-end justify-between gap-1.5 mt-0.5 lg:mt-1 min-w-0">
          {/* Rotary Knob in bottom-left corner */}
          <div
            ref={knobElRef}
            role="slider"
            tabIndex={0}
            aria-label={`${ariaLabel} (${tr('maintenir et glisser gauche/droite', 'hold and slide left/right')})`}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={value}
            onPointerDown={handleKnobDown}
            onPointerMove={handleKnobMove}
            onPointerUp={(e) => endInteraction(e.clientX, e.currentTarget)}
            onPointerCancel={(e) => endInteraction(undefined, e.currentTarget)}
            onLostPointerCapture={(e) => {
              if (knobActive) endInteraction(undefined, e.currentTarget);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault();
                triggerHud(false);
                emitStep(1, e.shiftKey);
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault();
                triggerHud(false);
                emitStep(-1, e.shiftKey);
              }
            }}
            title={tr(
              'Tourner : maintenir appuyé et glisser à gauche (-) ou à droite (+)',
              'Turn: press and hold, then slide left (-) or right (+)'
            )}
            className={`tbm-knob-knurl relative w-8 h-8 md:w-9 md:h-9 lg:w-10 lg:h-10 rounded-full border-2 border-black/90 flex items-center justify-center shrink-0 touch-none select-none cursor-ew-resize transition-shadow focus:outline-none focus:ring-2 focus:ring-amber-400/70 ${ringClass}`}
          >
            {floatingHud}
            <div
              className="w-5 h-5 md:w-6 md:h-6 lg:w-6.5 lg:h-6.5 rounded-full bg-gradient-to-b from-[#2A323D] to-[#0E1217] border border-slate-500/60 relative flex items-center justify-center shadow-inner transition-transform duration-75"
              style={{ transform: `rotate(${visualAngle}deg)` }}
            >
              <span className={`absolute top-0.5 w-1 h-1.5 rounded-full ${dotColor}`} />
            </div>
            {activeFast && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 rounded px-0.5 py-0 text-[6.5px] font-mono-avionics font-extrabold bg-amber-400 text-slate-950 shadow"
              >
                »
              </span>
            )}
          </div>

          {/* Controls on bottom-right */}
          <div className="flex items-center gap-1 shrink-0">
            {extraControl}
          </div>
        </div>
        </div>
        {keypadModal}
      </>
    );
  }

  if (layout === 'dial') {
    const arcMag = Math.min(1, Math.abs(offsetNorm));
    const dirHighlight = lastActiveDir !== 0 ? lastActiveDir : offsetNorm < -0.08 ? -1 : offsetNorm > 0.08 ? 1 : 0;
    const isLarge = size === 'lg';
    const isSmall = size === 'sm';

    return (
      <>
        <div
          className={`relative ${showHud ? 'z-40' : 'z-0'} h-full rounded-xl border border-white/15 bg-[#151A21] ${
            isSmall ? 'p-1.5 gap-1' : 'p-2.5 gap-2'
          } flex flex-col items-center justify-between min-w-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]`}
        >
          {/* Header + Value Display ABOVE the Rotary Encoder */}
          <div className="w-full space-y-1">
            <div className="flex items-center justify-between gap-1.5 min-w-0">
              <span
                className={`${
                  isLarge ? 'text-[11px]' : isSmall ? 'text-[9.5px]' : 'text-[10px]'
                } font-mono-avionics font-bold tracking-[0.08em] text-slate-300 uppercase truncate`}
              >
                {label}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {extraControl ? (
                  extraControl
                ) : stepHint ? (
                  <span className="text-[9px] font-mono-avionics text-slate-500 whitespace-nowrap shrink-0">
                    {stepHint}
                  </span>
                ) : null}
                {renderKeypadTrigger(isSmall)}
              </div>
            </div>

          <div
            className={`tbm-glass relative rounded-lg border border-slate-800 flex flex-col items-center justify-center ${
              isLarge
                ? 'px-2.5 py-1.5 min-h-[44px]'
                : isSmall
                  ? 'px-2 py-0.5 min-h-[30px]'
                  : 'px-2.5 py-1.5 min-h-[38px]'
            }`}
          >
            <div className="relative w-full flex items-center justify-center gap-1.5">
              {primaryTag && (
                <span className="text-[9px] font-mono-avionics font-bold text-slate-400 uppercase tracking-wider shrink-0">
                  {primaryTag}
                </span>
              )}
              <span
                className={`font-mono-avionics ${
                  isLarge
                    ? 'text-xl sm:text-2xl'
                    : isSmall
                      ? 'text-sm sm:text-base'
                      : 'text-base sm:text-lg'
                } font-bold leading-none whitespace-nowrap ${valueColor}`}
              >
                {displayValue}
              </span>
              {liveBadge && (
                <span
                  className={`absolute right-0 top-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[9px] font-mono-avionics font-extrabold ${
                    activeFast
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/10 text-slate-100'
                  }`}
                >
                  {liveBadge}
                </span>
              )}
            </div>
            {secondaryDisplay && (
              <div className="w-full mt-1 pt-1 border-t border-white/10 flex items-center justify-center gap-1.5 min-w-0">
                {secondaryTag && (
                  <span className="text-[8.5px] font-mono-avionics font-bold text-slate-400 uppercase tracking-wider shrink-0">
                    {secondaryTag}
                  </span>
                )}
                <span
                  className={`font-mono-avionics text-[11px] sm:text-xs font-bold leading-none whitespace-nowrap truncate ${
                    secondaryTone === 'amber'
                      ? 'text-amber-300'
                      : secondaryTone === 'emerald'
                        ? 'text-emerald-300'
                        : 'text-sky-300'
                  }`}
                >
                  {secondaryDisplay}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Ergonomic Click-Hold-Slide Rotary Dial */}
        <div
          ref={knobElRef}
          role="slider"
          tabIndex={0}
          aria-label={`${ariaLabel} (${tr('maintenir et glisser à gauche pour diminuer, à droite pour augmenter', 'hold and slide left to decrease, right to increase')})`}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          onPointerDown={handleKnobDown}
          onPointerMove={handleKnobMove}
          onPointerUp={(e) => endInteraction(e.clientX, e.currentTarget)}
          onPointerCancel={(e) => endInteraction(undefined, e.currentTarget)}
          onLostPointerCapture={(e) => {
            if (knobActive) endInteraction(undefined, e.currentTarget);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
              e.preventDefault();
              emitStep(1, e.shiftKey);
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
              e.preventDefault();
              emitStep(-1, e.shiftKey);
            }
          }}
          title={tr(
            'Maintenir cliqué/touché et glisser à gauche (-) ou à droite (+)',
            'Press and hold, then slide left (-) or right (+)'
          )}
          className={`relative w-full ${
            isSmall ? 'py-0.5 px-0.5 gap-1.5 min-h-[60px]' : 'py-1 px-1 gap-2'
          } flex-1 flex items-center justify-center touch-none select-none cursor-ew-resize rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/70`}
        >
          {/* Left Decrease Cue */}
          <div
            className={`flex flex-col items-center justify-center ${
              isSmall ? 'min-w-[24px]' : 'min-w-[30px]'
            } text-center font-mono-avionics transition-colors ${
              dirHighlight === -1 ? 'text-white' : 'text-slate-400/80'
            }`}
          >
            <span className={`${isLarge ? 'text-xs' : 'text-[11px]'} font-bold leading-none`}>◀</span>
            <span className="text-[9px] font-bold mt-0.5 whitespace-nowrap">{leftHint}</span>
          </div>

          {/* Centered Rotary Dial Assembly with Arc Halo */}
          <div
            className={`relative ${
              isLarge
                ? 'w-[106px] h-[106px]'
                : isSmall
                  ? 'w-[58px] h-[58px]'
                  : 'w-[84px] h-[84px]'
            } flex items-center justify-center shrink-0`}
          >
            {floatingHud}
            <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 w-full h-full" aria-hidden="true">
              {/* Background Guide Track */}
              <path
                d={arcPath(50, 50, 46, -125, 125)}
                fill="none"
                stroke="rgba(255,255,255,0.10)"
                strokeWidth="3"
                strokeLinecap="round"
              />
              {/* Active Left/Right Hold Deflection Arc */}
              {arcMag > 0.04 && (
                <path
                  d={
                    offsetNorm < 0
                      ? arcPath(50, 50, 46, -Math.round(arcMag * 125), 0)
                      : arcPath(50, 50, 46, 0, Math.round(arcMag * 125))
                  }
                  fill="none"
                  stroke={accentStroke}
                  strokeWidth={activeFast ? '4.5' : '3.5'}
                  strokeLinecap="round"
                />
              )}
            </svg>

            {/* Knurled Outer Knob */}
            <div
              className={`tbm-knob-knurl relative ${
                isLarge
                  ? 'w-[86px] h-[86px]'
                  : isSmall
                    ? 'w-[46px] h-[46px]'
                    : 'w-[68px] h-[68px]'
              } rounded-full border-2 border-black/95 flex items-center justify-center transition-transform duration-75 ${ringClass}`}
              style={{
                transform: `translateX(${Math.round(offsetNorm * (isSmall ? 5 : 7))}px)`,
              }}
            >
              {/* Inner Anodized Cap */}
              <div
                className={`${
                  isLarge
                    ? 'w-[58px] h-[58px]'
                    : isSmall
                      ? 'w-[32px] h-[32px]'
                      : 'w-[46px] h-[46px]'
                } rounded-full bg-gradient-to-b from-[#323B48] via-[#1B212A] to-[#0D1015] border border-slate-500/65 relative flex items-center justify-center shadow-inner ${
                  knobActive ? '' : 'transition-transform duration-100'
                }`}
                style={{ transform: `rotate(${visualAngle}deg)` }}
              >
                <span
                  className={`absolute ${
                    isLarge
                      ? 'top-2 w-2 h-4'
                      : isSmall
                        ? 'top-1 w-1 h-2.5'
                        : 'top-1.5 w-1.5 h-3.5'
                  } rounded-full ${dotColor}`}
                />
                <span
                  className={`${
                    isLarge ? 'w-3.5 h-3.5' : isSmall ? 'w-2 h-2' : 'w-3 h-3'
                  } rounded-full bg-[#0C0F14] border border-white/15`}
                />
              </div>
            </div>
          </div>

          {/* Right Increase Cue */}
          <div
            className={`flex flex-col items-center justify-center ${
              isSmall ? 'min-w-[24px]' : 'min-w-[30px]'
            } text-center font-mono-avionics transition-colors ${
              dirHighlight === 1 ? 'text-white' : 'text-slate-400/80'
            }`}
          >
            <span className={`${isLarge ? 'text-xs' : 'text-[11px]'} font-bold leading-none`}>▶</span>
            <span className="text-[9px] font-bold mt-0.5 whitespace-nowrap">{rightHint}</span>
          </div>
          </div>
        </div>
        {keypadModal}
      </>
    );
  }

  return (
    <>
      <div
        className={`relative ${showHud ? 'z-40' : 'z-0'} h-full rounded-lg border border-white/15 bg-[#151A21] px-2 py-1.5 flex items-center gap-2 min-w-0 ${
          knobPosition === 'right' ? 'flex-row-reverse' : ''
        }`}
      >
      {/* Interactive Rotary Knob (hold & move left/right) */}
      <div
        ref={knobElRef}
        role="slider"
        tabIndex={0}
        aria-label={`${ariaLabel} (${tr('maintenir et glisser gauche/droite', 'hold and slide left/right')})`}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={handleKnobDown}
        onPointerMove={handleKnobMove}
        onPointerUp={(e) => endInteraction(e.clientX, e.currentTarget)}
        onPointerCancel={(e) => endInteraction(undefined, e.currentTarget)}
        onLostPointerCapture={(e) => {
          if (knobActive) endInteraction(undefined, e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            triggerHud(false);
            emitStep(1, e.shiftKey);
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            triggerHud(false);
            emitStep(-1, e.shiftKey);
          }
        }}
        title={tr(
          'Tourner : maintenir appuyé et glisser à gauche (-) ou à droite (+)',
          'Turn: press and hold, then slide left (-) or right (+)'
        )}
        className={`tbm-knob-knurl relative w-10 h-10 lg:w-11 lg:h-11 rounded-full border-2 border-black/90 flex items-center justify-center shrink-0 touch-none select-none cursor-ew-resize transition-shadow focus:outline-none focus:ring-2 focus:ring-amber-400/70 ${ringClass}`}
      >
        {floatingHud}
        <div
          className="w-6.5 h-6.5 lg:w-7 lg:h-7 rounded-full bg-gradient-to-b from-[#2A323D] to-[#0E1217] border border-slate-500/60 relative flex items-center justify-center shadow-inner transition-transform duration-75"
          style={{ transform: `rotate(${visualAngle}deg)` }}
        >
          <span className={`absolute top-1 w-1 h-2 rounded-full ${dotColor}`} />
        </div>
        {activeFast && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 rounded px-1 py-0 text-[7px] font-mono-avionics font-extrabold bg-amber-400 text-slate-950 shadow"
          >
            »
          </span>
        )}
      </div>

      {/* Label + Digital Readout */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1 min-w-0">
          <span className="text-[9px] font-mono-avionics text-slate-400 truncate uppercase">
            {label}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {extraControl ? (
              extraControl
            ) : stepHint ? (
              <span className="hidden xl:inline text-[8px] font-mono-avionics text-slate-500 shrink-0">
                {stepHint}
              </span>
            ) : null}
            {renderKeypadTrigger(true)}
          </div>
        </div>
        <div className="flex items-center justify-between gap-1.5 min-w-0 mt-0.5">
          <span className={`font-mono-avionics text-sm sm:text-base font-bold leading-tight whitespace-nowrap truncate ${valueColor}`}>
            {displayValue}
          </span>
          {liveBadge && (
            <span
              className={`rounded px-1 py-0.5 text-[8.5px] font-mono-avionics font-extrabold shrink-0 ${
                activeFast ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-100'
              }`}
            >
              {liveBadge}
            </span>
          )}
        </div>
      </div>
      </div>
      {keypadModal}
    </>
  );
};

export interface TbmSubTabItem<T extends string> {
  id: T;
  label: string;
  badge?: string;
}

interface TbmSubTabsProps<T extends string> {
  items: TbmSubTabItem<T>[];
  active: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
}

/** Compact anodized sub-tab bar to keep each cockpit page readable without scrolling */
export function TbmSubTabs<T extends string>({
  items,
  active,
  onChange,
  ariaLabel,
}: TbmSubTabsProps<T>) {
  const { tr } = useLanguage();
  return (
    <div
      role="tablist"
      aria-label={ariaLabel ?? tr('Sous-panneaux', 'Sub-panels')}
      className={`grid gap-1 p-0.5 rounded-xl border border-slate-800 bg-[#0C0F14]/95 shadow-inner`}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item) => {
        const isActive = item.id === active;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={`cockpit-key min-h-[34px] sm:min-h-[36px] px-2.5 rounded-lg font-mono-avionics text-[11px] sm:text-xs font-bold tracking-wide transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap overflow-hidden text-ellipsis ${
              isActive
                ? 'border border-amber-400/75 bg-gradient-to-b from-[#2A303B] to-[#1A1F27] led-amber shadow-[inset_0_1px_0_rgba(255,220,160,0.2)]'
                : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#141922]'
            }`}
          >
            <span className="truncate">{item.label}</span>
            {item.badge && (
              <span
                className={`text-[9px] px-1.5 py-0.5 rounded font-bold shrink-0 ${
                  isActive ? 'bg-amber-500/20 text-amber-200' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface TbmHoldButtonProps {
  onConfirm: () => void;
  requireHold?: boolean;
  holdMs?: number;
  disabled?: boolean;
  ariaPressed?: boolean;
  title?: string;
  className?: string;
  children: React.ReactNode;
}

/** Tactile safety button that requires a short hold (default 650ms) when requireHold is true */
export const TbmHoldButton: React.FC<TbmHoldButtonProps> = ({
  onConfirm,
  requireHold = true,
  holdMs = 650,
  disabled = false,
  ariaPressed,
  title,
  className = '',
  children,
}) => {
  const { tr } = useLanguage();
  const [holding, setHolding] = useState(false);
  const timerRef = React.useRef<number | null>(null);
  const confirmedRef = React.useRef(false);

  const clear = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
  };

  React.useEffect(() => clear, []);

  const handlePointerDown = () => {
    if (disabled) return;
    if (!requireHold) return;
    confirmedRef.current = false;
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      confirmedRef.current = true;
      setHolding(false);
      timerRef.current = null;
      onConfirm();
    }, holdMs);
  };

  const handlePointerUpOrCancel = () => {
    if (!requireHold) return;
    clear();
  };

  const handleClick = () => {
    if (disabled) return;
    if (!requireHold) {
      onConfirm();
    }
  };

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={ariaPressed}
      title={requireHold ? title || tr('Maintenir appuyé pour confirmer', 'Press and hold to confirm') : title}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUpOrCancel}
      onPointerLeave={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onClick={handleClick}
      className={`relative overflow-hidden select-none touch-none ${className}`}
    >
      {requireHold && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 bg-white/25"
          style={{
            width: holding ? '100%' : '0%',
            transition: holding ? `width ${holdMs}ms linear` : 'width 120ms ease-out',
          }}
        />
      )}
      <span className="relative z-10 flex flex-col items-center justify-center w-full">
        {children}
      </span>
    </button>
  );
};


