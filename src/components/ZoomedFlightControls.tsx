import React, { useEffect, useRef, useState } from 'react';
import { SendTbmOptions } from '../hooks/useSimConnection';
import { useLanguage } from '../i18n/LanguageContext';

interface ZoomedFlightControlsProps {
  simThrottlePct: number;
  sendCommand: (opts: SendTbmOptions) => void;
}

/**
 * Aerospace deadzone + exponential curve:
 * - Rescales seamlessly from [deadzone..1] -> [0..1] so exiting deadzone has zero step jump.
 * - Power curve (1.65) gives fine micro-precision near center while keeping 100% authority at full deflection.
 */
function shapeAxis(raw: number, deadzone: number, expoPower = 1.65): number {
  const clamped = Math.max(-1, Math.min(1, raw));
  const abs = Math.abs(clamped);
  if (abs <= deadzone) return 0;
  const norm = (abs - deadzone) / (1 - deadzone);
  const shaped = Math.pow(norm, expoPower);
  return clamped < 0 ? -shaped : shaped;
}

const ZoomedFlightControlsInner: React.FC<ZoomedFlightControlsProps> = ({
  simThrottlePct,
  sendCommand,
}) => {
  const { tr } = useLanguage();
  const [invertStickY] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tbm850_stick_invert_y') === '1';
    } catch {
      return false;
    }
  });

  const [thrDragPct, setThrDragPct] = useState<number | null>(null);
  const [rudDragVal, setRudDragVal] = useState<number | null>(null);
  const [yokeDragPos, setYokeDragPos] = useState<{ x: number; y: number } | null>(null);

  const lastCommittedThrRef = useRef<{ pct: number; until: number }>({ pct: 0, until: 0 });

  const thrDragRef = useRef<{
    pointerId: number;
    startY: number;
    startPct: number;
    trackHeight: number;
    currentPct: number;
    lastThrSentAt: number;
    lastSentPct: number;
  } | null>(null);

  const rudDragRef = useRef<{
    pointerId: number;
    startX: number;
    rangeX: number;
    currentRud: number;
    lastRudSentAt: number;
    lastSentRud: number;
  } | null>(null);

  const yokeDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    travelRadius: number;
    currentX: number;
    currentY: number;
    lastSentAt: number;
    lastSentX: number;
    lastSentY: number;
  } | null>(null);

  useEffect(() => {
    return () => {
      thrDragRef.current = null;
      rudDragRef.current = null;
      yokeDragRef.current = null;
    };
  }, []);

  const nowMs = Date.now();
  const baseSimThr =
    nowMs < lastCommittedThrRef.current.until
      ? lastCommittedThrRef.current.pct
      : Math.max(0, Math.min(100, simThrottlePct));
  const activeThr = thrDragPct !== null ? thrDragPct : baseSimThr;
  const thrRounded = Math.round(activeThr);

  const activeRud = rudDragVal !== null ? rudDragVal : 0;
  const shapedRudVis = shapeAxis(activeRud, 0.04, 1.6);
  const rudRounded = Math.round(shapedRudVis * 100);
  const activeYoke = yokeDragPos ?? { x: 0, y: 0 };

  const puckRadius = 34;
  const puckCx = 50 + activeYoke.x * puckRadius;
  const puckCy = 50 + activeYoke.y * puckRadius;
  const thrKnobY = 90 - (activeThr / 100) * 80;
  const rudKnobX = 60 + activeRud * 44;

  const dispatchThrottle = (pct: number, force: boolean) => {
    const now = performance.now();
    const drag = thrDragRef.current;
    if (!force && drag) {
      if (now - drag.lastThrSentAt < 16 || Math.abs(pct - drag.lastSentPct) < 0.12) {
        return;
      }
    }
    if (drag) {
      drag.lastThrSentAt = now;
      drag.lastSentPct = pct;
    }
    const clampedPct = Math.max(0, Math.min(100, pct));
    const rawThr = Math.round((clampedPct / 100) * 16383);
    if (force) {
      lastCommittedThrRef.current = { pct: clampedPct, until: Date.now() + 600 };
    }
    sendCommand({
      action: 'FLIGHT_THROTTLE_SET',
      value: Math.round(clampedPct * 10) / 10,
      rpn: `${rawThr} (>K:THROTTLE1_SET)`,
      skipOptimistic: !force,
    });
  };

  const dispatchRudder = (val: number, force: boolean) => {
    const now = performance.now();
    const drag = rudDragRef.current;
    const shaped = shapeAxis(val, 0.04, 1.6);
    if (!force && drag) {
      const changedEnough =
        Math.abs(shaped - drag.lastSentRud) >= 0.004 ||
        (shaped === 0 && drag.lastSentRud !== 0);
      if (!changedEnough || now - drag.lastRudSentAt < 16) return;
    }
    if (drag) {
      drag.lastRudSentAt = now;
      drag.lastSentRud = shaped;
    }
    // MSFS 2024 SimConnect AXIS_RUDDER_SET uses -16383 for right yaw and +16383 for left yaw
    const rawRud = shaped === 0 ? 0 : Math.round(-shaped * 16383);
    sendCommand({
      action: 'FLIGHT_RUDDER_SET',
      value: Number(shaped.toFixed(3)),
      rpn: `${rawRud} (>K:AXIS_RUDDER_SET)`,
      skipOptimistic: !force,
    });
  };

  const dispatchYoke = (x: number, y: number, force: boolean) => {
    const now = performance.now();
    const drag = yokeDragRef.current;
    const shapedX = shapeAxis(x, 0.035, 1.65);
    const shapedY = shapeAxis(y, 0.035, 1.65);
    const pitchAxis = invertStickY ? -shapedY : shapedY;

    if (!force && drag) {
      const changedEnough =
        Math.abs(shapedX - drag.lastSentX) >= 0.003 ||
        Math.abs(pitchAxis - drag.lastSentY) >= 0.003 ||
        (shapedX === 0 && drag.lastSentX !== 0) ||
        (pitchAxis === 0 && drag.lastSentY !== 0);
      if (!changedEnough || now - drag.lastSentAt < 16) return;
    }
    if (drag) {
      drag.lastSentAt = now;
      drag.lastSentX = shapedX;
      drag.lastSentY = pitchAxis;
    }

    // MSFS 2024 SimConnect AXIS_AILERONS_SET / AXIS_ELEVATOR_SET use -16383 for right roll / nose-up pitch
    const rawAil = shapedX === 0 ? 0 : Math.round(-shapedX * 16383);
    const rawElev = pitchAxis === 0 ? 0 : Math.round(-pitchAxis * 16383);
    sendCommand({
      action: 'FLIGHT_YOKE_SET',
      value: `${shapedX.toFixed(3)},${pitchAxis.toFixed(3)}`,
      rpn: `${rawAil} (>K:AXIS_AILERONS_SET)\n${rawElev} (>K:AXIS_ELEVATOR_SET)`,
      skipOptimistic: !force,
    });
  };

  return (
    <>
      {/* LEFT THUMB ZONE: Speed Tape at mid-HSI height — Frameless GeoFS 2D Yoke (Relative Zero-Bump Anchor) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute top-[57.5%] h-[29.5%] left-[0.8%] w-[96px] sm:w-[112px] md:w-[128px] lg:w-[142px] xl:w-[154px] z-20 flex items-center justify-center pointer-events-auto select-none"
      >
        <div
          role="application"
          aria-label={tr('Manche 2D roulis et tangage', '2D roll and pitch yoke')}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            const travelRadius = Math.max(36, Math.min(rect.width, rect.height) * 0.44);
            yokeDragRef.current = {
              pointerId: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
              travelRadius,
              currentX: 0,
              currentY: 0,
              lastSentAt: 0,
              lastSentX: 0,
              lastSentY: 0,
            };
            setYokeDragPos({ x: 0, y: 0 });
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              navigator.vibrate(5);
            }
          }}
          onPointerMove={(e) => {
            const drag = yokeDragRef.current;
            if (!drag || drag.pointerId !== e.pointerId) return;
            e.stopPropagation();
            const coalesced = e.nativeEvent.getCoalescedEvents?.();
            const ev = coalesced && coalesced.length > 0 ? coalesced[coalesced.length - 1] : e;
            const nx = (ev.clientX - drag.startX) / drag.travelRadius;
            const ny = (ev.clientY - drag.startY) / drag.travelRadius;
            const mag = Math.hypot(nx, ny);
            const cx = mag > 1 ? nx / mag : nx;
            const cy = mag > 1 ? ny / mag : ny;
            drag.currentX = cx;
            drag.currentY = cy;
            setYokeDragPos({ x: cx, y: cy });
            dispatchYoke(cx, cy, false);
          }}
          onPointerUp={(e) => {
            const drag = yokeDragRef.current;
            if (!drag || drag.pointerId !== e.pointerId) return;
            e.stopPropagation();
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            yokeDragRef.current = null;
            setYokeDragPos(null);
            dispatchYoke(0, 0, true);
          }}
          onPointerCancel={(e) => {
            const drag = yokeDragRef.current;
            if (!drag || drag.pointerId !== e.pointerId) return;
            yokeDragRef.current = null;
            setYokeDragPos(null);
            dispatchYoke(0, 0, true);
          }}
          className="relative w-full h-full touch-none cursor-grab active:cursor-grabbing flex items-center justify-center"
        >
          <svg viewBox="0 0 100 100" className="w-full h-full pointer-events-none" aria-hidden="true">
            <circle
              cx="50"
              cy="50"
              r="43"
              fill="rgba(5,9,15,0.2)"
              stroke={yokeDragPos !== null ? 'rgba(56,189,248,0.68)' : 'rgba(226,232,240,0.3)'}
              strokeWidth="1.2"
            />
            <circle
              cx="50"
              cy="50"
              r="21"
              fill="none"
              stroke="rgba(226,232,240,0.16)"
              strokeWidth="0.9"
              strokeDasharray="2.5 2.5"
            />
            <line x1="10" y1="50" x2="90" y2="50" stroke="rgba(226,232,240,0.24)" strokeWidth="0.9" />
            <line x1="50" y1="10" x2="50" y2="90" stroke="rgba(226,232,240,0.24)" strokeWidth="0.9" />
            <line
              x1="50"
              y1="50"
              x2={puckCx}
              y2={puckCy}
              stroke={yokeDragPos !== null ? '#38BDF8' : 'rgba(148,163,184,0.65)'}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <circle
              cx={puckCx}
              cy={puckCy}
              r="12"
              fill={yokeDragPos !== null ? 'rgba(56,189,248,0.32)' : 'rgba(226,232,240,0.16)'}
              stroke={yokeDragPos !== null ? '#38BDF8' : 'rgba(226,232,240,0.78)'}
              strokeWidth="1.8"
            />
            <circle
              cx={puckCx}
              cy={puckCy}
              r="3.8"
              fill={yokeDragPos !== null ? '#7DD3FC' : '#E2E8F0'}
            />
          </svg>
        </div>
      </div>

      {/* RIGHT THUMB ZONE: Altitude Tape at exact mid-HSI Yoke height — Pure 1D Frameless Vertical Throttle */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute top-[57.5%] h-[29.5%] right-[0.8%] w-[104px] sm:w-[118px] md:w-[132px] lg:w-[146px] xl:w-[158px] z-20 flex items-center justify-center pointer-events-auto select-none"
      >
        <div
          role="slider"
          tabIndex={0}
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={thrRounded}
          aria-label={tr('Manette des gaz', 'Throttle lever')}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            const startPct = Math.max(0, Math.min(100, activeThr));
            thrDragRef.current = {
              pointerId: e.pointerId,
              startY: e.clientY,
              startPct,
              trackHeight: Math.max(52, rect.height * 0.8),
              currentPct: startPct,
              lastThrSentAt: 0,
              lastSentPct: startPct,
            };
            setThrDragPct(startPct);
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              navigator.vibrate(5);
            }
          }}
          onPointerMove={(e) => {
            const drag = thrDragRef.current;
            if (!drag || drag.pointerId !== e.pointerId) return;
            e.stopPropagation();
            const coalesced = e.nativeEvent.getCoalescedEvents?.();
            const ev = coalesced && coalesced.length > 0 ? coalesced[coalesced.length - 1] : e;
            const dy = ev.clientY - drag.startY;
            const nextPct = Math.max(0, Math.min(100, drag.startPct - (dy / drag.trackHeight) * 100));
            drag.currentPct = nextPct;
            setThrDragPct(nextPct);
            dispatchThrottle(nextPct, false);
          }}
          onPointerUp={(e) => {
            const drag = thrDragRef.current;
            if (!drag || drag.pointerId !== e.pointerId) return;
            e.stopPropagation();
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            const finalPct = drag.currentPct;
            dispatchThrottle(finalPct, true);
            thrDragRef.current = null;
            setThrDragPct(null);
          }}
          onPointerCancel={(e) => {
            const drag = thrDragRef.current;
            if (!drag || drag.pointerId !== e.pointerId) return;
            thrDragRef.current = null;
            setThrDragPct(null);
          }}
          className="relative w-full h-full touch-none cursor-ns-resize flex items-center justify-center"
        >
          <svg viewBox="0 0 100 100" className="w-full h-full pointer-events-none" aria-hidden="true">
            <line
              x1="50"
              y1="10"
              x2="50"
              y2="90"
              stroke="rgba(226,232,240,0.28)"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            {[10, 30, 50, 70, 90].map((ty) => (
              <line
                key={ty}
                x1="44"
                y1={ty}
                x2="56"
                y2={ty}
                stroke="rgba(226,232,240,0.3)"
                strokeWidth="1.2"
              />
            ))}
            <line
              x1="50"
              y1="90"
              x2="50"
              y2={thrKnobY}
              stroke={thrDragPct !== null ? 'rgba(56,189,248,0.88)' : 'rgba(56,189,248,0.48)'}
              strokeWidth="3.8"
              strokeLinecap="round"
            />
            <circle
              cx="50"
              cy={thrKnobY}
              r="11.5"
              fill={thrDragPct !== null ? 'rgba(56,189,248,0.32)' : 'rgba(226,232,240,0.16)'}
              stroke={thrDragPct !== null ? '#38BDF8' : 'rgba(226,232,240,0.78)'}
              strokeWidth="1.8"
            />
            <circle
              cx="50"
              cy={thrKnobY}
              r="3.8"
              fill={thrDragPct !== null ? '#7DD3FC' : '#E2E8F0'}
            />
          </svg>
        </div>
      </div>

      {/* RIGHT BOTTOM THUMB ZONE: Dedicated Frameless Horizontal Spring-Return Rudder (Palonnier) aligned on Throttle axis */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute bottom-[1%] h-[10.5%] min-h-[38px] right-[0.8%] w-[104px] sm:w-[118px] md:w-[132px] lg:w-[146px] xl:w-[158px] z-20 flex items-center justify-center pointer-events-auto select-none"
      >
        <div
          role="slider"
          tabIndex={0}
          aria-orientation="horizontal"
          aria-valuemin={-100}
          aria-valuemax={100}
          aria-valuenow={rudRounded}
          aria-label={tr('Palonnier directionnel', 'Directional rudder')}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            rudDragRef.current = {
              pointerId: e.pointerId,
              startX: e.clientX,
              rangeX: Math.max(34, rect.width * 0.38),
              currentRud: 0,
              lastRudSentAt: 0,
              lastSentRud: 0,
            };
            setRudDragVal(0);
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              navigator.vibrate(5);
            }
          }}
          onPointerMove={(e) => {
            const drag = rudDragRef.current;
            if (!drag || drag.pointerId !== e.pointerId) return;
            e.stopPropagation();
            const coalesced = e.nativeEvent.getCoalescedEvents?.();
            const ev = coalesced && coalesced.length > 0 ? coalesced[coalesced.length - 1] : e;
            const dx = ev.clientX - drag.startX;
            const nextRud = Math.max(-1, Math.min(1, dx / drag.rangeX));
            drag.currentRud = nextRud;
            setRudDragVal(nextRud);
            dispatchRudder(nextRud, false);
          }}
          onPointerUp={(e) => {
            const drag = rudDragRef.current;
            if (!drag || drag.pointerId !== e.pointerId) return;
            e.stopPropagation();
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            rudDragRef.current = null;
            setRudDragVal(null);
            dispatchRudder(0, true);
          }}
          onPointerCancel={(e) => {
            const drag = rudDragRef.current;
            if (!drag || drag.pointerId !== e.pointerId) return;
            rudDragRef.current = null;
            setRudDragVal(null);
            dispatchRudder(0, true);
          }}
          className="relative w-full h-full touch-none cursor-ew-resize flex items-center justify-center"
        >
          <svg viewBox="0 0 120 44" className="w-full h-full pointer-events-none" aria-hidden="true">
            <line
              x1="12"
              y1="22"
              x2="108"
              y2="22"
              stroke="rgba(226,232,240,0.28)"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            {[12, 36, 60, 84, 108].map((tx) => (
              <line
                key={tx}
                x1={tx}
                y1={tx === 60 ? 15 : 18}
                x2={tx}
                y2={tx === 60 ? 29 : 26}
                stroke={tx === 60 ? 'rgba(226,232,240,0.45)' : 'rgba(226,232,240,0.26)'}
                strokeWidth={tx === 60 ? '1.4' : '1.1'}
              />
            ))}
            {shapedRudVis !== 0 && (
              <line
                x1="60"
                y1="22"
                x2={rudKnobX}
                y2="22"
                stroke="#38BDF8"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
            )}
            <circle
              cx={rudKnobX}
              cy="22"
              r="10.5"
              fill={rudDragVal !== null ? 'rgba(56,189,248,0.32)' : 'rgba(226,232,240,0.16)'}
              stroke={rudDragVal !== null ? '#38BDF8' : 'rgba(226,232,240,0.78)'}
              strokeWidth="1.8"
            />
            <circle
              cx={rudKnobX}
              cy="22"
              r="3.4"
              fill={rudDragVal !== null ? '#7DD3FC' : '#E2E8F0'}
            />
          </svg>
        </div>
      </div>
    </>
  );
};

export const ZoomedFlightControls = React.memo(ZoomedFlightControlsInner);
