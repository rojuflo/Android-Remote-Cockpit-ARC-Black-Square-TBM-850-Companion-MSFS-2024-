import React, { useEffect, useRef } from 'react';
import { SendTbmOptions } from '../hooks/useSimConnection';
import { SimTelemetry } from '../types/sim';
import { formatBaroDisplay } from '../utils/baro';
import { nextCdiTransition } from '../utils/cdi';
import { TbmPanelFrame, TbmPushAnnunciator, TbmRotaryEncoder } from './TbmHardware';
import { useLanguage } from '../i18n/LanguageContext';

const HPA_PER_INH = 33.8638866667;
const wrap360 = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;
const clampVal = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

interface AutopilotPanelProps {
  telemetry: SimTelemetry;
  sendCommand: (opts: SendTbmOptions) => void;
  section?: 'all' | 'ap' | 'apModule' | 'encoders' | 'efisControls';
}

const AutopilotPanelInner: React.FC<AutopilotPanelProps> = ({
  telemetry,
  sendCommand,
  section = 'all',
}) => {
  const { lang, tr } = useLanguage();
  const numLocale = lang === 'en' ? 'en-US' : 'fr-FR';
  const { autopilot: ap, efis } = telemetry;
  const baroRef = useRef(efis.baroHpa);
  const baroStdRef = useRef(efis.baroStd);
  const hdgRef = useRef(ap.targetHdg);
  const obi1Ref = useRef(ap.obi1);
  const obi2Ref = useRef(ap.obi2);
  const activeObiRef = useRef<1 | 2>(ap.activeObi);
  const altRef = useRef(ap.targetAlt);
  const vsRef = useRef(ap.targetVs);
  const altRefBugRef = useRef(efis.altRefBug);
  const dhRef = useRef(efis.decisionHeight);
  useEffect(() => {
    baroRef.current = efis.baroHpa;
    baroStdRef.current = efis.baroStd;
    altRefBugRef.current = efis.altRefBug;
    dhRef.current = efis.decisionHeight;
  }, [efis.baroHpa, efis.baroStd, efis.altRefBug, efis.decisionHeight]);
  useEffect(() => {
    hdgRef.current = ap.targetHdg;
    obi1Ref.current = ap.obi1;
    obi2Ref.current = ap.obi2;
    activeObiRef.current = ap.activeObi;
    altRef.current = ap.targetAlt;
    vsRef.current = ap.targetVs;
  }, [ap.targetHdg, ap.obi1, ap.obi2, ap.activeObi, ap.targetAlt, ap.targetVs]);

  const stepBaro = (dir: -1 | 1, mult = 1) => {
    const inHg = efis.baroUnitInHg;
    const base =
      inHg && (baroStdRef.current || Math.abs(baroRef.current - 1013) < 0.05)
        ? 1013.25
        : inHg
          ? baroRef.current
          : Math.round(baroRef.current);
    const nextBaro = inHg
      ? Math.max(940, Math.min(1055, base + dir * 0.01 * mult * HPA_PER_INH))
      : Math.max(940, Math.min(1055, base + dir * mult));
    baroRef.current = nextBaro;
    baroStdRef.current = false;
    const kohlsman = Math.round(nextBaro * 16);
    sendCommand({
      action: 'BARO_DELTA',
      value: nextBaro,
      rpn: `${kohlsman} (>K:KOHLSMAN_SET)`,
      label: inHg
        ? `BARO ${(nextBaro / HPA_PER_INH).toFixed(2)} inHg`
        : `BARO ${Math.round(nextBaro)} hPa`,
    });
  };

  const baroKeypad = {
    numeric: true,
    keypadValue: efis.baroUnitInHg
      ? Number((efis.baroHpa / HPA_PER_INH).toFixed(2))
      : Math.round(efis.baroHpa),
    keypadMin: efis.baroUnitInHg ? 27.76 : 940,
    keypadMax: efis.baroUnitInHg ? 31.15 : 1055,
    keypadUnit: efis.baroUnitInHg ? 'inHg' : 'hPa',
    decimals: efis.baroUnitInHg ? 2 : 0,
    fineStepLabel: efis.baroUnitInHg ? '0.01' : '1',
    fastStepLabel: efis.baroUnitInHg ? '0.10' : '10',
    onFineStep: (dir: -1 | 1) => stepBaro(dir, 1),
    onFastStep: (dir: -1 | 1) => stepBaro(dir, 10),
    onDirectSet: (val: number) => {
      const nextBaro = efis.baroUnitInHg
        ? clampVal(val * HPA_PER_INH, 940, 1055)
        : clampVal(Math.round(val), 940, 1055);
      baroRef.current = nextBaro;
      baroStdRef.current = false;
      const kohlsman = Math.round(nextBaro * 16);
      sendCommand({
        action: 'BARO_DELTA',
        value: nextBaro,
        rpn: `${kohlsman} (>K:KOHLSMAN_SET)`,
        label: efis.baroUnitInHg
          ? `BARO ${(nextBaro / HPA_PER_INH).toFixed(2)} inHg`
          : `BARO ${Math.round(nextBaro)} hPa`,
      });
    },
  };

  const toggleBaroStd = () => {
    const nextStd = !baroStdRef.current;
    baroStdRef.current = nextStd;
    baroRef.current = 1013.25;
    sendCommand({
      action: 'BARO_STD',
      rpn: '16212 (>K:KOHLSMAN_SET)',
      label: efis.baroUnitInHg ? 'QNH STD 29.92' : 'QNH STD 1013',
    });
  };

  const hdgText = String(Math.round(ap.targetHdg)).padStart(3, '0');
  const isVor2 = ap.activeObi === 2;
  const obiVal = isVor2 ? ap.obi2 : ap.obi1;
  const obiText = String(Math.round(obiVal)).padStart(3, '0');
  const dmeLabels = ['N1', 'HLD', 'N2'] as const;

  const showApModule = section === 'all' || section === 'ap' || section === 'apModule';
  const showEncoders = section === 'all' || section === 'ap';
  const showEfisControls = section === 'all' || section === 'efisControls';

  const renderNavEncodersGrid = (mode: 'stack' | 'row3' | 'dial') => {
    const isStack = mode === 'stack';
    const encoderLayout = isStack || mode === 'row3' ? 'cornerKnob' : 'dial';
    const containerClass = isStack
      ? 'flex-1 min-h-0 flex flex-col justify-between gap-1.5'
      : mode === 'row3'
        ? 'grid grid-cols-1 md:grid-cols-3 gap-2'
        : 'grid grid-cols-2 sm:grid-cols-3 gap-2.5';

    return (
      <div className={containerClass}>
        {/* 1. HDG */}
        <div className={isStack ? 'flex-1 min-h-0' : ''}>
          <TbmRotaryEncoder
            layout={encoderLayout}
            hudAlign="left"
            label="HDG BUG"
            value={ap.targetHdg}
            displayValue={`${hdgText}°`}
            min={0}
            max={359}
            accent="amber"
            hasFastTier
            stepHint="1° / 10°"
            leftHint="-10°"
            rightHint="+10°"
            ariaLabel={tr('Cap HDG BUG proportionnel', 'Proportional HDG BUG heading')}
            stepBadge={(d, fast) => `${d > 0 ? '+' : '-'}${fast ? 10 : 1}°`}
            extraControl={
              <button
                type="button"
                aria-label={tr('Synchroniser HDG BUG sur le cap actuel', 'Sync HDG BUG to current heading')}
                onClick={() =>
                  sendCommand({
                    action: 'HDG_SYNC',
                    rpn: '(A:HEADING INDICATOR, degrees) (>K:HEADING_BUG_SET)',
                    label: `HDG SYNC ${String(Math.round(telemetry.heading)).padStart(3, '0')}°`,
                  })
                }
                className="cockpit-key h-[23px] min-h-[23px] px-2 rounded border border-amber-400/50 bg-[#1B222C] font-mono-avionics text-[9px] font-bold text-amber-200 hover:border-amber-300 active:bg-amber-500/20 shrink-0 flex items-center justify-center leading-none"
              >
                SYNC
              </button>
            }
            onStep={(dir, fast) => {
              const delta = dir * (fast ? 10 : 1);
              const nextHdg = wrap360(hdgRef.current + delta);
              hdgRef.current = nextHdg;
              sendCommand({
                action: 'HDG_DELTA',
                value: delta,
                rpn: `${nextHdg} (>K:HEADING_BUG_SET)`,
                label: `HDG ${String(nextHdg).padStart(3, '0')}°`,
              });
            }}
            keypad={{
              numeric: true,
              keypadMin: 0,
              keypadMax: 360,
              keypadUnit: '°',
              fineStepLabel: '1°',
              fastStepLabel: '10°',
              onDirectSet: (val) => {
                const nextHdg = wrap360(val);
                hdgRef.current = nextHdg;
                sendCommand({
                  action: 'HDG_SET',
                  value: nextHdg,
                  rpn: `${nextHdg} (>K:HEADING_BUG_SET)`,
                  label: `HDG ${String(nextHdg).padStart(3, '0')}°`,
                });
              },
            }}
          />
        </div>

        {/* 2. CRS VOR1 / VOR2 (indépendant du CDI) */}
        <div className={isStack ? 'flex-1 min-h-0' : ''}>
          <TbmRotaryEncoder
            layout={encoderLayout}
            hudAlign="left"
            label={isVor2 ? 'CRS · VOR2' : 'CRS · VOR1'}
            value={obiVal}
            displayValue={`${obiText}°`}
            min={0}
            max={359}
            accent="emerald"
            hasFastTier
            stepHint="1° / 10°"
            leftHint="-10°"
            rightHint="+10°"
            ariaLabel={
              isVor2
                ? tr('Course VOR2 proportionnelle', 'Proportional VOR2 course')
                : tr('Course VOR1 proportionnelle', 'Proportional VOR1 course')
            }
            stepBadge={(d, fast) => `${d > 0 ? '+' : '-'}${fast ? 10 : 1}°`}
            extraControl={
              <div className="flex items-center gap-0.5 shrink-0" role="group" aria-label={tr('Sélecteur VOR1 / VOR2', 'VOR1 / VOR2 selector')}>
                <button
                  type="button"
                  aria-pressed={!isVor2}
                  onClick={() => {
                    activeObiRef.current = 1;
                    sendCommand({
                      action: 'ACTIVE_OBI',
                      value: 1,
                      label: 'CRS · VOR1',
                    });
                  }}
                  className={`cockpit-key h-[22px] min-h-[22px] px-1 rounded border font-mono-avionics text-[7.5px] md:text-[8px] font-bold tracking-tight shrink-0 flex items-center justify-center leading-none ${
                    !isVor2
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200 shadow-[0_0_8px_rgba(52,211,153,0.35)]'
                      : 'border-slate-700 bg-[#1B222C] text-slate-400 hover:border-slate-500'
                  }`}
                >
                  VOR1
                </button>
                <button
                  type="button"
                  aria-pressed={isVor2}
                  onClick={() => {
                    activeObiRef.current = 2;
                    sendCommand({
                      action: 'ACTIVE_OBI',
                      value: 2,
                      label: 'CRS · VOR2',
                    });
                  }}
                  className={`cockpit-key h-[22px] min-h-[22px] px-1 rounded border font-mono-avionics text-[7.5px] md:text-[8px] font-bold tracking-tight shrink-0 flex items-center justify-center leading-none ${
                    isVor2
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200 shadow-[0_0_8px_rgba(52,211,153,0.35)]'
                      : 'border-slate-700 bg-[#1B222C] text-slate-400 hover:border-slate-500'
                  }`}
                >
                  VOR2
                </button>
              </div>
            }
            onStep={(dir, fast) => {
              const delta = dir * (fast ? 10 : 1);
              const useVor2 = activeObiRef.current === 2;
              const nextObi = wrap360((useVor2 ? obi2Ref.current : obi1Ref.current) + delta);
              if (useVor2) {
                obi2Ref.current = nextObi;
              } else {
                obi1Ref.current = nextObi;
              }
              sendCommand({
                action: 'OBI_DELTA',
                value: delta,
                rpn: useVor2 ? `${nextObi} (>K:VOR2_SET)` : `${nextObi} (>K:VOR1_SET)`,
                label: `${useVor2 ? 'VOR2' : 'VOR1'} ${String(nextObi).padStart(3, '0')}°`,
              });
            }}
            keypad={{
              numeric: true,
              keypadMin: 0,
              keypadMax: 360,
              keypadUnit: '°',
              fineStepLabel: '1°',
              fastStepLabel: '10°',
              onDirectSet: (val) => {
                const useVor2 = activeObiRef.current === 2;
                const nextObi = wrap360(val);
                if (useVor2) {
                  obi2Ref.current = nextObi;
                } else {
                  obi1Ref.current = nextObi;
                }
                sendCommand({
                  action: 'OBI_SET',
                  value: nextObi,
                  rpn: useVor2 ? `${nextObi} (>K:VOR2_SET)` : `${nextObi} (>K:VOR1_SET)`,
                  label: `${useVor2 ? 'VOR2' : 'VOR1'} ${String(nextObi).padStart(3, '0')}°`,
                });
              },
            }}
          />
        </div>

        {/* 3. BARO */}
        <div className={isStack ? 'flex-1 min-h-0' : mode === 'row3' ? '' : 'col-span-2 sm:col-span-1'}>
          <TbmRotaryEncoder
            layout={encoderLayout}
            hudAlign="left"
            label="BARO QNH"
            value={efis.baroHpa}
            displayValue={formatBaroDisplay(efis.baroHpa, efis.baroStd, efis.baroUnitInHg)}
            min={940}
            max={1055}
            accent="amber"
            leftHint={efis.baroUnitInHg ? '-.01' : '-hPa'}
            rightHint={efis.baroUnitInHg ? '+.01' : '+hPa'}
            ariaLabel={tr('Calage altimétrique QNH proportionnel', 'Proportional QNH altimeter setting')}
            stepBadge={(d) => (efis.baroUnitInHg ? (d > 0 ? '+.01' : '-.01') : `${d > 0 ? '+' : '-'}1`)}
            extraControl={
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  aria-label={tr("Changer l'unité de pression atmosphérique (hPa / inHg)", 'Switch barometric pressure unit (hPa / inHg)')}
                  onClick={() =>
                    sendCommand({
                      action: 'BARO_UNIT_TOGGLE',
                      label: efis.baroUnitInHg
                        ? tr('Unité Baro hPa', 'Baro unit hPa')
                        : tr('Unité Baro inHg', 'Baro unit inHg'),
                    })
                  }
                  className="cockpit-key h-[22px] min-h-[22px] px-1.5 rounded border border-amber-400/50 bg-[#1B222C] font-mono-avionics text-[8.5px] font-bold text-amber-200 hover:border-amber-300 active:bg-amber-500/20 shrink-0 flex items-center justify-center leading-none"
                >
                  {efis.baroUnitInHg ? 'inHg' : 'hPa'}
                </button>
                <button
                  type="button"
                  onClick={toggleBaroStd}
                  className={`cockpit-key h-[22px] min-h-[22px] px-1.5 rounded border font-mono-avionics text-[8.5px] font-bold shrink-0 flex items-center justify-center leading-none ${
                    efis.baroStd
                      ? 'border-sky-400 bg-sky-500/25 text-sky-200 shadow-[0_0_8px_rgba(56,189,248,0.4)]'
                      : 'border-slate-700 bg-[#1B222C] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  STD
                </button>
              </div>
            }
            onStep={(dir) => stepBaro(dir, 1)}
            keypad={baroKeypad}
          />
        </div>
      </div>
    );
  };

  const kasRowMode = section === 'apModule' || section === 'ap' || section === 'all';

  const kasEncodersGrid = (
    <div className={kasRowMode ? 'grid grid-cols-2 gap-1.5' : 'grid grid-cols-2 gap-2'}>
      {/* ALT SEL */}
      <TbmRotaryEncoder
        layout={kasRowMode ? 'row' : 'dial'}
        size="sm"
        label="ALT SEL"
        hudAlign="right"
        knobPosition="right"
        value={ap.targetAlt}
        displayValue={`${ap.targetAlt.toLocaleString(numLocale)} ft`}
        min={0}
        max={31000}
        accent="amber"
        hasFastTier
        stepHint="100 / 1000"
        leftHint="-1k"
        rightHint="+1k"
        ariaLabel={tr('Sélecteur ALT SEL proportionnel', 'Proportional ALT SEL selector')}
        stepBadge={(d, fast) => `${d > 0 ? '+' : '-'}${fast ? 1000 : 100}`}
        onStep={(dir, fast) => {
          const delta = dir * (fast ? 1000 : 100);
          const nextAlt = clampVal(Math.round(altRef.current / 100) * 100 + delta, 0, 31000);
          altRef.current = nextAlt;
          sendCommand({
            action: 'ALT_SET',
            value: nextAlt,
            rpn: `${nextAlt} (>K:AP_ALT_VAR_SET_ENGLISH)`,
            label: `ALT ${nextAlt.toLocaleString(numLocale)} ft`,
          });
        }}
        keypad={{
          numeric: true,
          keypadMin: 0,
          keypadMax: 31000,
          keypadUnit: 'ft',
          fineStepLabel: '100',
          fastStepLabel: '1000',
          onDirectSet: (val) => {
            const nextAlt = clampVal(Math.round(val / 100) * 100, 0, 31000);
            altRef.current = nextAlt;
            sendCommand({
              action: 'ALT_SET',
              value: nextAlt,
              rpn: `${nextAlt} (>K:AP_ALT_VAR_SET_ENGLISH)`,
              label: `ALT ${nextAlt.toLocaleString(numLocale)} ft`,
            });
          },
        }}
      />

      {/* VS */}
      <TbmRotaryEncoder
        layout={kasRowMode ? 'row' : 'dial'}
        size="sm"
        label="VS"
        hudAlign="right"
        knobPosition="right"
        value={ap.targetVs}
        displayValue={`${ap.targetVs > 0 ? '+' : ''}${ap.targetVs} fpm`}
        min={-4000}
        max={4000}
        accent="sky"
        stepHint="100 fpm"
        leftHint="VS-"
        rightHint="VS+"
        ariaLabel={tr('Vitesse verticale VS proportionnelle', 'Proportional vertical speed VS')}
        stepBadge={(d) => `${d > 0 ? '+' : '-'}100`}
        onStep={(dir) => {
          const nextVs = clampVal(Math.round(vsRef.current / 100) * 100 + dir * 100, -4000, 4000);
          vsRef.current = nextVs;
          sendCommand({
            action: 'VS_DELTA',
            value: dir * 100,
            rpn: `${nextVs} (>K:AP_VS_VAR_SET_ENGLISH)`,
            label: `VS ${nextVs > 0 ? `+${nextVs}` : nextVs} fpm`,
          });
        }}
        keypad={{
          numeric: true,
          keypadMin: -4000,
          keypadMax: 4000,
          keypadUnit: 'fpm',
          allowNegative: true,
          fineStepLabel: '100',
          fastStepLabel: '500',
          onFastStep: (dir) => {
            const nextVs = clampVal(Math.round(vsRef.current / 100) * 100 + dir * 500, -4000, 4000);
            vsRef.current = nextVs;
            sendCommand({
              action: 'VS_SET',
              value: nextVs,
              rpn: `${nextVs} (>K:AP_VS_VAR_SET_ENGLISH)`,
              label: `VS ${nextVs > 0 ? `+${nextVs}` : nextVs} fpm`,
            });
          },
          onDirectSet: (val) => {
            const nextVs = clampVal(Math.round(val / 100) * 100, -4000, 4000);
            vsRef.current = nextVs;
            sendCommand({
              action: 'VS_SET',
              value: nextVs,
              rpn: `${nextVs} (>K:AP_VS_VAR_SET_ENGLISH)`,
              label: `VS ${nextVs > 0 ? `+${nextVs}` : nextVs} fpm`,
            });
          },
        }}
      />
    </div>
  );

  const kfcPanel = (
    <TbmPanelFrame
      title="Bendix/King KFC 325 · Mode Controller"
      subtitle="KMC 321"
      className={kasRowMode ? 'flex-1 h-full justify-between' : ''}
      headerRight={
        <button
          type="button"
          onClick={() =>
            sendCommand({
              action: 'AP_DISENGAGE',
              rpn: '(>K:AUTOPILOT_DISENGAGE_TOGGLE)',
              label: 'AP / YD Disengage',
            })
          }
          className="cockpit-key min-h-[20px] px-2 py-0.5 rounded border border-red-500/80 bg-red-600/30 font-mono-avionics text-[8.5px] font-bold led-red leading-none"
        >
          AP / DISC
        </button>
      }
    >
      <div
        className={`rounded-lg border-2 border-black bg-[#0D1014] p-2 shadow-inner ${
          kasRowMode ? 'flex-1 flex flex-col justify-center' : 'space-y-1.5'
        }`}
      >
        {/* Real Korry Mode Matrix */}
        <div className="grid grid-cols-3 md:grid-cols-6 gap-1.5">
          <TbmPushAnnunciator
            label="AP"
            active={ap.master}
            accent="emerald"
            onClick={() =>
              sendCommand({
                action: 'AP_MASTER',
                rpn: '(>K:AP_MASTER)',
                label: ap.master ? 'AP OFF' : 'AP ON',
              })
            }
          />
          <TbmPushAnnunciator
            label="FD"
            active={ap.fd}
            accent="emerald"
            onClick={() =>
              sendCommand({
                action: 'FD_TOGGLE',
                rpn: '(>K:TOGGLE_FLIGHT_DIRECTOR)',
                label: ap.fd ? 'FD OFF' : 'FD ON',
              })
            }
          />
          <TbmPushAnnunciator
            label="YD"
            active={ap.yawDamper}
            accent="emerald"
            onClick={() =>
              sendCommand({
                action: 'YD_TOGGLE',
                rpn: '(>K:YAW_DAMPER_TOGGLE)',
                label: ap.yawDamper ? 'YD OFF' : 'YD ON',
              })
            }
          />
          <TbmPushAnnunciator
            label="SR"
            active={ap.softRide}
            accent="sky"
            onClick={() =>
              sendCommand({
                action: 'SR_TOGGLE',
                rpn: `${ap.softRide ? 0 : 1} (>L:var_autopilotSoftRideMode)`,
                label: ap.softRide ? 'Soft Ride OFF' : 'Soft Ride ON',
              })
            }
          />
          <TbmPushAnnunciator
            label="1/2 BNK"
            active={ap.halfBank}
            accent="amber"
            onClick={() =>
              sendCommand({
                action: 'HALF_BANK',
                rpn: `${ap.halfBank ? 0 : 1} (>K:AP_MAX_BANK_SET)`,
                label: ap.halfBank ? 'Full Bank 25°' : 'Half Bank 12°',
              })
            }
          />
          <TbmPushAnnunciator
            label="TO / GA"
            active={false}
            accent="sky"
            onClick={() =>
              sendCommand({
                action: 'TOGA',
                rpn: '(>K:AUTO_THROTTLE_TO_GA)',
                label: 'TO/GA Engaged',
              })
            }
          />
          <TbmPushAnnunciator
            label="HDG"
            active={ap.hdgHold}
            accent="amber"
            onClick={() =>
              sendCommand({
                action: 'AP_HDG',
                rpn: '(>K:AP_HDG_HOLD)',
                label: 'Mode HDG',
              })
            }
          />
          <TbmPushAnnunciator
            label="NAV"
            active={ap.navMode}
            accent="amber"
            onClick={() =>
              sendCommand({
                action: 'AP_NAV',
                rpn: '(>K:AP_NAV1_HOLD)',
                label: 'Mode NAV',
              })
            }
          />
          <TbmPushAnnunciator
            label="APR"
            active={ap.aprMode}
            accent="amber"
            onClick={() =>
              sendCommand({
                action: 'AP_APR',
                rpn: '(>K:AP_APR_HOLD)',
                label: 'Mode APR',
              })
            }
          />
          <TbmPushAnnunciator
            label="BC"
            active={ap.bcMode}
            accent="amber"
            onClick={() =>
              sendCommand({
                action: 'AP_BC',
                rpn: '(>K:AP_BC_HOLD)',
                label: 'Back Course',
              })
            }
          />
          <TbmPushAnnunciator
            label="ALT"
            active={ap.altHold}
            accent="sky"
            onClick={() =>
              sendCommand({
                action: 'AP_ALT',
                rpn: '(>K:AP_ALT_HOLD)',
                label: 'Mode ALT',
              })
            }
          />
          <TbmPushAnnunciator
            label="IAS"
            active={ap.flcMode}
            accent="sky"
            onClick={() =>
              sendCommand({
                action: 'AP_FLC',
                rpn: '(>K:FLIGHT_LEVEL_CHANGE)',
                label: 'Mode IAS',
              })
            }
          />
        </div>
      </div>
    </TbmPanelFrame>
  );

  const kasPanel = (
    <TbmPanelFrame
      title="KAS 297B · ALT / VS"
      subtitle="BENDIX"
      className={kasRowMode ? 'flex-1 h-full justify-between' : 'flex-1 justify-between'}
    >
      <div className="space-y-1.5 flex-1 flex flex-col justify-between">
        <div className="rounded-lg border-2 border-black bg-[#0D1014] p-1 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 shadow-inner">
          <div className="tbm-glass rounded-md border border-slate-800 px-2 py-1 flex items-center gap-2">
            <div className="flex flex-col gap-0.5 text-[8.5px] font-mono-avionics font-bold leading-none">
              <span className={ap.altArmed ? 'led-gas-orange' : 'text-[#242933]'}>ARM</span>
              <span className={ap.altAlert ? 'led-gas-orange animate-pulse' : 'text-[#242933]'}>ALERT</span>
              <span className={ap.altCapture ? 'led-emerald' : 'text-[#242933]'}>CAPT</span>
            </div>
            <div className="min-w-[80px]">
              <div className="text-[8px] font-mono-avionics text-slate-400 leading-none">
                {ap.vsAdjustPull ? 'VS FPM' : 'SEL ALT'}
              </div>
              <div className="font-mono-avionics text-xl font-bold led-gas-orange tracking-wider leading-tight">
                {ap.vsAdjustPull
                  ? `${ap.targetVs > 0 ? `+${ap.targetVs}` : ap.targetVs}`
                  : ap.targetAlt.toLocaleString('fr-FR')}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1 sm:min-w-[132px]">
            <TbmPushAnnunciator
              label="ARM"
              active={ap.altArmed}
              accent="amber"
              onClick={() =>
                sendCommand({
                  action: 'KAS_ARM',
                  rpn: '1 (>H:kas297b_ArmButton)',
                  label: 'KAS 297B ARM',
                })
              }
            />
            <TbmPushAnnunciator
              label="VS"
              active={ap.vsHold}
              accent="sky"
              onClick={() =>
                sendCommand({
                  action: 'AP_VS',
                  rpn: '1 (>H:kas297b_VsButton)',
                  label: 'KAS 297B VS Mode',
                })
              }
            />
            <TbmPushAnnunciator
              label="PULL"
              active={ap.vsAdjustPull}
              accent="amber"
              onClick={() =>
                sendCommand({
                  action: 'KAS_PULL_VS',
                  rpn: `${ap.vsAdjustPull ? 0 : 1} (>L:var_VsAdjustMode)`,
                  label: ap.vsAdjustPull ? 'KAS 297B Mode ALT' : 'KAS 297B Mode VS',
                })
              }
            />
          </div>
        </div>

        {kasEncodersGrid}
      </div>
    </TbmPanelFrame>
  );

  return (
    <div className="space-y-2 flex-1 min-h-0 h-full flex flex-col">
      {/* Narrower KAS 297B (left) & Wider KFC 325 Autopilot (right) with identical height */}
      {showApModule && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-stretch">
          <div className="md:col-span-5 lg:col-span-4 flex flex-col">{kasPanel}</div>
          <div className="md:col-span-7 lg:col-span-8 flex flex-col">{kfcPanel}</div>
        </div>
      )}

      {/* Horizontal Nav & Baro Encoders Row inside CockpitOverview Zoom Modal ('ap' / 'all') */}
      {showEncoders && (
        <TbmPanelFrame title={tr('Cap · Course · Baro', 'Heading · Course · Baro')}>
          {renderNavEncodersGrid('row3')}
        </TbmPanelFrame>
      )}

      {/* Right-Column Vertical Nav & Baro Rotary Encoders Panel beside PFD (Page Vol) */}
      {section === 'encoders' && (
        <TbmPanelFrame
          title={tr('Cap · Course · Baro', 'Heading · Course · Baro')}
          className="flex-1 h-full min-h-0 justify-between overflow-hidden"
        >
          {renderNavEncodersGrid('stack')}
        </TbmPanelFrame>
      )}

      {/* EFIS EFS 40 Control Panel + KA 51B + AM-250 */}
      {showEfisControls && (
      <TbmPanelFrame title="EFIS EFS 40 · KA 51B & AM-250" subtitle={tr('PILOTE', 'PILOT')}>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 mb-2">
          <TbmPushAnnunciator
            label="EFIS PWR"
            active={efis.efisMaster}
            accent="emerald"
            onClick={() =>
              sendCommand({
                action: 'EFIS_MASTER',
                rpn: `${efis.efisMaster ? 0 : 1} (>L:var_EFIS_PowerSwitch)`,
                label: efis.efisMaster ? 'EFIS OFF' : 'EFIS ON',
              })
            }
          />
          <TbmPushAnnunciator
            label="CMPST"
            active={efis.compositeMode}
            accent="amber"
            onClick={() =>
              sendCommand({
                action: 'EFIS_CMPST',
                rpn: `${efis.compositeMode ? 0 : 1} (>L:var_EfisCompositeMode)`,
                label: 'EFIS Composite',
              })
            }
          />
          <TbmPushAnnunciator
            label={`DME ${dmeLabels[efis.dmeSource]}`}
            active={true}
            accent="sky"
            onClick={() => {
              const nextEfis = (efis.dmeSource + 1) % 3;
              const nextDmeMode = nextEfis + 1;
              const extraK =
                nextEfis === 0
                  ? '1 (>K:DME_SELECT)\n(>K:DME1_HOLD_OFF)'
                  : nextEfis === 1
                    ? efis.dmeSource === 2
                      ? '(>K:DME2_HOLD_ON)'
                      : '(>K:DME1_HOLD_ON)'
                    : '2 (>K:DME_SELECT)\n(>K:DME2_HOLD_OFF)';
              sendCommand({
                action: 'EFIS_DME_SRC',
                rpn: `${nextEfis} (>L:var_efisDmeMode, Number)\n${nextDmeMode} (>L:var_dmeMode, Number)\n1 (>H:dmeMode${nextDmeMode})\n${extraK}`,
                label: `EFIS DME ${dmeLabels[nextEfis]}`,
              });
            }}
          />
          <TbmPushAnnunciator
            label={efis.ehsiArcMode ? 'ARC' : 'HSI 360'}
            active={efis.ehsiArcMode}
            accent="sky"
            onClick={() =>
              sendCommand({
                action: 'EHSI_ARC',
                rpn: '1 (>H:EHSI_ArcMode)',
                label: 'EHSI Arc / HSI',
              })
            }
          />
          <TbmPushAnnunciator
            label={efis.ehsiSource}
            active={true}
            accent="amber"
            onClick={() => {
              const t = nextCdiTransition(efis.ehsiSource);
              sendCommand({
                action: 'EHSI_SOURCE',
                rpn: t.rpn,
                label: `CDI · ${t.next}`,
              });
            }}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mb-2">
          {[
            { label: '1 / 2', rpn: '1 (>H:EHSI_SystemSource)', lbl: 'EHSI System 1/2', action: 'NOOP' },
            (() => {
              const t = nextCdiTransition(efis.ehsiSource);
              return { label: 'NAV', rpn: t.rpn, lbl: `CDI · ${t.next}`, action: 'EHSI_SOURCE' };
            })(),
            { label: 'HSI', rpn: '1 (>H:EHSI_HsiMode)', lbl: 'EHSI HSI Mode', action: 'NOOP' },
            { label: 'REF/TST', rpn: '1 (>H:EHSI_TestReference)', lbl: 'EHSI Ref/Test', action: 'NOOP' },
            { label: 'BRG ●', rpn: '1 (>H:EHSI_SolidBearing)', lbl: 'EHSI Solid Bearing', action: 'NOOP' },
            { label: 'BRG ○', rpn: '1 (>H:EHSI_HollowBearing)', lbl: 'EHSI Hollow Bearing', action: 'NOOP' },
          ].map((b) => (
            <button
              key={b.label}
              type="button"
              onClick={() => sendCommand({ action: b.action, rpn: b.rpn, label: b.lbl })}
              className="cockpit-key min-h-[40px] rounded border border-black/80 bg-[#181E26] font-mono-avionics text-[10px] font-bold text-slate-200"
            >
              {b.label}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={efis.rnavDrivesHsi}
            onClick={() =>
              sendCommand({
                action: 'RNAV_DRIVES_HSI',
                rpn: `${efis.rnavDrivesHsi ? 0 : 1} (>L:var_rnavDrivesHsi)`,
                label: efis.rnavDrivesHsi ? 'RNAV → HSI OFF' : 'RNAV → HSI ON',
              })
            }
            className={`cockpit-key min-h-[40px] rounded border font-mono-avionics text-[10px] font-bold ${
              efis.rnavDrivesHsi
                ? 'border-amber-400 bg-amber-500/20 led-amber'
                : 'border-black/80 bg-[#181E26] text-slate-200'
            }`}
          >
            RNAV → HSI
          </button>
          <button
            type="button"
            onClick={() =>
              sendCommand({
                action: 'NOOP',
                rpn: '2 (>L:var_gpsMessageButton1Latching)',
                label: 'GPS 1 MSG Cancel',
              })
            }
            className="cockpit-key min-h-[40px] rounded border border-black/80 bg-[#181E26] font-mono-avionics text-[10px] font-bold text-amber-300"
          >
            GPS 1 MSG
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-stretch">
          <div className="rounded-xl border border-white/15 bg-[#151A21] p-2 space-y-2 flex flex-col justify-between">
            <div className="grid grid-cols-3 gap-1">
              {(['TEST', 'NORM', 'DH_SET'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    sendCommand({
                      action: 'RALT_MODE',
                      value: m,
                      rpn:
                        m === 'TEST'
                          ? '1 (>L:var_efisDecisionHeightTest)'
                          : m === 'DH_SET'
                            ? '1 (>L:var_efisDecisionHeightSet)'
                            : '0 (>L:var_efisDecisionHeightTest)\n0 (>L:var_efisDecisionHeightSet)',
                      label: `RALT ${m}`,
                    })
                  }
                  className={`cockpit-key min-h-[40px] rounded border font-mono-avionics text-[10px] font-bold ${
                    efis.raltMode === m
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-black/80 bg-[#0D1116] text-slate-400'
                  }`}
                >
                  {m === 'DH_SET' ? 'SET' : m}
                </button>
              ))}
            </div>
            <TbmRotaryEncoder
              label="RALT / DH"
              value={efis.decisionHeight}
              displayValue={`${efis.decisionHeight} ft`}
              min={0}
              max={2500}
              accent="amber"
              stepHint="10 ft"
              leftHint="-10"
              rightHint="+10"
              ariaLabel={tr('Hauteur de décision DH proportionnelle', 'Proportional decision height DH')}
              stepBadge={(d) => `${d > 0 ? '+' : '-'}10`}
              onStep={(dir) => {
                dhRef.current = clampVal(dhRef.current + dir * 10, 0, 2500);
                sendCommand({
                  action: 'DH_DELTA',
                  value: dir * 10,
                  rpn: dir > 0 ? '1 (>B:NAVCOM_Decision_Height_Inc)' : '1 (>B:NAVCOM_Decision_Height_Dec)',
                  label: `DH ${dir > 0 ? '+10' : '-10'} ft`,
                });
              }}
              keypad={{
                numeric: true,
                keypadMin: 0,
                keypadMax: 2500,
                keypadUnit: 'ft',
                fineStepLabel: '10',
                fastStepLabel: '100',
                onFastStep: (dir) => {
                  const prev = dhRef.current;
                  const next = clampVal(prev + dir * 100, 0, 2500);
                  const count = Math.round(Math.abs(next - prev) / 10);
                  if (count <= 0) return;
                  dhRef.current = next;
                  const ev = dir > 0 ? '1 (>B:NAVCOM_Decision_Height_Inc)' : '1 (>B:NAVCOM_Decision_Height_Dec)';
                  sendCommand({
                    action: 'DH_DELTA',
                    value: next - prev,
                    rpn: Array.from({ length: count }, () => ev).join('\n'),
                    label: `DH ${next} ft`,
                  });
                },
                onDirectSet: (val) => {
                  const prev = dhRef.current;
                  const next = clampVal(Math.round(val / 10) * 10, 0, 2500);
                  const diff = next - prev;
                  const steps = Math.round(Math.abs(diff) / 10);
                  if (steps <= 0) return;
                  dhRef.current = next;
                  const ev = diff > 0 ? '1 (>B:NAVCOM_Decision_Height_Inc)' : '1 (>B:NAVCOM_Decision_Height_Dec)';
                  const capped = Math.min(40, steps);
                  sendCommand({
                    action: 'DH_DELTA',
                    value: diff,
                    rpn: Array.from({ length: capped }, () => ev).join('\n'),
                    label: `DH ${next} ft`,
                  });
                  let remaining = steps - capped;
                  let delay = 70;
                  while (remaining > 0) {
                    const chunk = Math.min(40, remaining);
                    remaining -= chunk;
                    window.setTimeout(() => {
                      sendCommand({
                        action: 'DH_DELTA',
                        value: 0,
                        rpn: Array.from({ length: chunk }, () => ev).join('\n'),
                      });
                    }, delay);
                    delay += 70;
                  }
                },
              }}
            />
          </div>

          <div className="rounded-xl border border-white/15 bg-[#151A21] p-2 space-y-2 flex flex-col justify-between">
            <button
              type="button"
              onClick={() =>
                sendCommand({
                  action: 'GYRO_SLAVE',
                  rpn: `${efis.gyroSlave ? 0 : 1} (>L:var_GyroSlaveModeSwitch)`,
                  label: efis.gyroSlave ? tr('Compas FREE', 'Compass FREE') : tr('Compas SLAVE', 'Compass SLAVE'),
                })
              }
              className={`cockpit-key w-full min-h-[40px] rounded border font-mono-avionics text-[10px] font-bold ${
                efis.gyroSlave
                  ? 'border-emerald-400/70 bg-emerald-500/20 led-emerald'
                  : 'border-amber-400/70 bg-amber-500/20 led-amber'
              }`}
            >
              {efis.gyroSlave ? 'MODE : SLAVE' : 'MODE : FREE'}
            </button>
            <TbmRotaryEncoder
              label={tr('KA 51B · COMPAS', 'KA 51B · COMPASS')}
              value={0}
              displayValue={efis.gyroSlave ? 'SLAVE' : 'FREE'}
              min={0}
              max={0}
              accent="emerald"
              stepHint="DRIFT"
              leftHint="CCW"
              rightHint="CW"
              ariaLabel={tr('Correction compas KA 51B proportionnelle', 'Proportional KA 51B compass correction')}
              stepBadge={(d) => (d > 0 ? 'CW' : 'CCW')}
              onStep={(dir) =>
                sendCommand({
                  action: 'GYRO_DRIFT',
                  value: dir,
                  rpn: dir > 0 ? '(>K:GYRO_DRIFT_INC)' : '(>K:GYRO_DRIFT_DEC)',
                  label: dir > 0 ? tr('Compas CW', 'Compass CW') : tr('Compas CCW', 'Compass CCW'),
                })
              }
              keypad={{
                numeric: false,
                fineStepLabel: '1°',
                fastStepLabel: '5°',
                onFastStep: (dir) => {
                  const ev = dir > 0 ? '(>K:GYRO_DRIFT_INC)' : '(>K:GYRO_DRIFT_DEC)';
                  sendCommand({
                    action: 'GYRO_DRIFT',
                    value: dir * 5,
                    rpn: Array.from({ length: 5 }, () => ev).join('\n'),
                    label: dir > 0 ? tr('Compas CW ×5', 'Compass CW ×5') : tr('Compas CCW ×5', 'Compass CCW ×5'),
                  });
                },
              }}
            />
          </div>

          <TbmRotaryEncoder
            label="AM-250 BARO"
            value={efis.baroHpa}
            displayValue={formatBaroDisplay(efis.baroHpa, efis.baroStd, efis.baroUnitInHg)}
            min={940}
            max={1055}
            accent="amber"
            leftHint={efis.baroUnitInHg ? '-.01' : '-hPa'}
            rightHint={efis.baroUnitInHg ? '+.01' : '+hPa'}
            ariaLabel={tr('Calage altimétrique QNH proportionnel', 'Proportional QNH altimeter setting')}
            stepBadge={(d) => (efis.baroUnitInHg ? (d > 0 ? '+.01' : '-.01') : `${d > 0 ? '+' : '-'}1`)}
            extraControl={
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label={tr("Changer l'unité de pression atmosphérique (hPa / inHg)", 'Switch barometric pressure unit (hPa / inHg)')}
                  onClick={() =>
                    sendCommand({
                      action: 'BARO_UNIT_TOGGLE',
                      label: efis.baroUnitInHg
                        ? tr('Unité Baro hPa', 'Baro unit hPa')
                        : tr('Unité Baro inHg', 'Baro unit inHg'),
                    })
                  }
                  className="cockpit-key min-h-[28px] px-1.5 rounded border border-amber-400/50 bg-[#1B222C] font-mono-avionics text-[10px] font-bold text-amber-200 hover:border-amber-300 shrink-0"
                >
                  {efis.baroUnitInHg ? 'inHg' : 'hPa'}
                </button>
                <button
                  type="button"
                  onClick={toggleBaroStd}
                  className={`cockpit-key min-h-[28px] px-2 rounded border font-mono-avionics text-[10px] font-bold shrink-0 ${
                    efis.baroStd
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-black/80 bg-[#1D232C] text-slate-300'
                  }`}
                >
                  STD
                </button>
              </div>
            }
            onStep={(dir) => stepBaro(dir, 1)}
            keypad={baroKeypad}
          />

          <TbmRotaryEncoder
            label="ALT REF BUG"
            value={efis.altRefBug}
            displayValue={`${efis.altRefBug.toLocaleString(numLocale)} ft`}
            min={0}
            max={35000}
            accent="sky"
            stepHint="500 ft"
            leftHint="-500"
            rightHint="+500"
            ariaLabel={tr("Bug d'altitude de référence proportionnel", 'Proportional altitude reference bug')}
            stepBadge={(d) => `${d > 0 ? '+' : '-'}500`}
            onStep={(dir) => {
              const next = clampVal(altRefBugRef.current + dir * 500, 0, 35000);
              altRefBugRef.current = next;
              sendCommand({
                action: 'ALT_REF_BUG',
                value: dir * 500,
                rpn: `${next} (>L:var_AltitudeReferenceBug)`,
                label: `ALT BUG ${next.toLocaleString(numLocale)} ft`,
              });
            }}
            keypad={{
              numeric: true,
              keypadMin: 0,
              keypadMax: 35000,
              keypadUnit: 'ft',
              fineStepLabel: '500',
              fastStepLabel: '2000',
              onFastStep: (dir) => {
                const next = clampVal(altRefBugRef.current + dir * 2000, 0, 35000);
                altRefBugRef.current = next;
                sendCommand({
                  action: 'ALT_REF_BUG_SET',
                  value: next,
                  rpn: `${next} (>L:var_AltitudeReferenceBug)`,
                  label: `ALT BUG ${next.toLocaleString(numLocale)} ft`,
                });
              },
              onDirectSet: (val) => {
                const next = clampVal(Math.round(val / 100) * 100, 0, 35000);
                altRefBugRef.current = next;
                sendCommand({
                  action: 'ALT_REF_BUG_SET',
                  value: next,
                  rpn: `${next} (>L:var_AltitudeReferenceBug)`,
                  label: `ALT BUG ${next.toLocaleString(numLocale)} ft`,
                });
              },
            }}
          />
        </div>
      </TbmPanelFrame>
      )}
    </div>
  );
};

export const AutopilotPanel = React.memo(AutopilotPanelInner, (prev, next) => {
  if (prev.section !== next.section || prev.sendCommand !== next.sendCommand) return false;
  if (prev.telemetry.autopilot !== next.telemetry.autopilot) return false;
  if (prev.telemetry.efis !== next.telemetry.efis) return false;
  if (Math.round(prev.telemetry.heading) !== Math.round(next.telemetry.heading)) return false;
  return true;
});
