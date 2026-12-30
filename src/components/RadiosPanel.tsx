import React, { useEffect, useRef, useState } from 'react';
import { SendTbmOptions } from '../hooks/useSimConnection';
import { SimTelemetry } from '../types/sim';
import {
  TbmArcGauge,
  TbmPanelFrame,
  TbmPushAnnunciator,
  TbmRotaryEncoder,
  TbmSubTabs,
} from './TbmHardware';
import { useLanguage } from '../i18n/LanguageContext';

export type CabinSubTab = 'ecs' | 'cabin';

interface RadiosPanelProps {
  telemetry: SimTelemetry;
  sendCommand: (opts: SendTbmOptions) => void;
  initialSubTab?: CabinSubTab;
  hideSubTabs?: boolean;
}

const ISA_P0_PSI = 14.6959488;
const ISA_LAPSE_PER_FT = 6.8755856e-6;
const ISA_EXP = 5.2558797;
const ISA_TROP_FT = 36089.24;
const ISA_TROP_PSI = ISA_P0_PSI * Math.pow(1 - ISA_LAPSE_PER_FT * ISA_TROP_FT, ISA_EXP);
const ISA_STRAT_SCALE_FT = 20805.8;
const TBM_MAX_DIFF_PSI = 6.2;

function cabinToAircraftAltFt(cabinAltFt: number): number {
  const pCab = ISA_P0_PSI * Math.pow(1 - ISA_LAPSE_PER_FT * cabinAltFt, ISA_EXP);
  const pAcft = Math.max(0.5, pCab - TBM_MAX_DIFF_PSI);
  const acftFt =
    pAcft >= ISA_TROP_PSI
      ? (1 - Math.pow(pAcft / ISA_P0_PSI, 1 / ISA_EXP)) / ISA_LAPSE_PER_FT
      : ISA_TROP_FT + ISA_STRAT_SCALE_FT * Math.log(ISA_TROP_PSI / pAcft);
  return Math.round(acftFt / 100) * 100;
}

function aircraftToCabinAltFt(acftAltFt: number): number {
  const clampedAcft = Math.max(0, Math.min(50000, acftAltFt));
  const pAcft =
    clampedAcft <= ISA_TROP_FT
      ? ISA_P0_PSI * Math.pow(1 - ISA_LAPSE_PER_FT * clampedAcft, ISA_EXP)
      : ISA_TROP_PSI * Math.exp(-(clampedAcft - ISA_TROP_FT) / ISA_STRAT_SCALE_FT);
  const pCab = pAcft + TBM_MAX_DIFF_PSI;
  const cabFt = (1 - Math.pow(pCab / ISA_P0_PSI, 1 / ISA_EXP)) / ISA_LAPSE_PER_FT;
  return Math.max(-1000, Math.min(15000, Math.round(cabFt / 10) * 10));
}

const MIN_ACFT_ALT_FT = cabinToAircraftAltFt(-1000);
const MAX_ACFT_ALT_FT = cabinToAircraftAltFt(15000);

const RadiosPanelInner: React.FC<RadiosPanelProps> = ({
  telemetry,
  sendCommand,
  initialSubTab = 'ecs',
  hideSubTabs = false,
}) => {
  const { lang, tr } = useLanguage();
  const numLocale = lang === 'en' ? 'en-US' : 'fr-FR';
  const { cabin, utility } = telemetry;
  const [subTab, setSubTab] = useState<CabinSubTab>(initialSubTab);
  const cabinRef = useRef(cabin);

  useEffect(() => {
    cabinRef.current = cabin;
  }, [cabin]);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const clampVal = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const equivAcftAltFt = cabinToAircraftAltFt(cabin.pressurizationGoal);
  const equivFl = Math.round(equivAcftAltFt / 100);
  const cabAboveWarning = cabin.pressurizationGoal > 10000;
  const acftAboveCeiling = equivAcftAltFt > 31000;

  return (
    <div className="space-y-3">
      {!hideSubTabs && (
        <TbmSubTabs
          ariaLabel={tr('Sections cabine', 'Cabin sections')}
          active={subTab}
          onChange={setSubTab}
          items={[
            { id: 'ecs', label: tr('ECS & Oxygène', 'ECS & Oxygen') },
            { id: 'cabin', label: tr('Cabine, Portes & LC-2', 'Cabin, Doors & LC-2') },
          ]}
        />
      )}

      {subTab === 'ecs' && (
        <div className="space-y-2.5">
          {/* TOP ROW — Oxygène compact en haut + Télémétrie & Commutateurs ECS */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-stretch">
            {/* 1. Oxygène (compact vers le haut) */}
            <TbmPanelFrame
              title={tr('Oxygène', 'Oxygen')}
              subtitle={`${cabin.oxygenPressurePsi} PSI`}
              className="md:col-span-4 justify-between"
            >
              <div className="flex-1 flex items-center gap-2.5">
                <div className="w-[88px] shrink-0">
                  <TbmArcGauge
                    label="OXY PSI"
                    value={cabin.oxygenPressurePsi}
                    displayValue={String(cabin.oxygenPressurePsi)}
                    min={0}
                    max={2000}
                    greenMin={1100}
                    greenMax={2000}
                    amberMin={500}
                    amberMax={1100}
                    warn={cabin.oxygenPressurePsi < 600}
                  />
                </div>
                <div className="flex-1 grid grid-cols-3 md:grid-cols-1 lg:grid-cols-3 gap-1.5">
                  <TbmPushAnnunciator
                    label="OXY MSTR"
                    active={cabin.oxygenMaster}
                    accent="emerald"
                    onClick={() =>
                      sendCommand({
                        action: 'OXY_MASTER',
                        rpn: `${cabin.oxygenMaster ? 0 : 1} (>L:var_oxygenMaster)`,
                        label: cabin.oxygenMaster ? 'Oxygen Master OFF' : 'Oxygen Master ON',
                      })
                    }
                  />
                  <TbmPushAnnunciator
                    label="PAX OXY"
                    active={cabin.passengerOxygen}
                    accent="amber"
                    onClick={() =>
                      sendCommand({
                        action: 'OXY_PAX',
                        rpn: `${cabin.passengerOxygen ? 0 : 1} (>L:var_passengerOxygen)`,
                        label: cabin.passengerOxygen ? 'Passagers O2 OFF' : 'Passagers O2 ON',
                      })
                    }
                  />
                  <TbmPushAnnunciator
                    label="MASK"
                    active={cabin.pilotOxygenMask}
                    accent="sky"
                    onClick={() =>
                      sendCommand({
                        action: 'OXY_PILOT_MASK',
                        rpn: `${cabin.pilotOxygenMask ? 0 : 1} (>L:var_pilotOxygen)`,
                        label: cabin.pilotOxygenMask ? 'Masque Pilote OFF' : 'Masque Pilote ON',
                      })
                    }
                  />
                </div>
              </div>
            </TbmPanelFrame>

            {/* 2. ECS Indicateurs & Sélecteurs */}
            <TbmPanelFrame
              title="ECS · Pressurisation & Climatisation"
              subtitle="MAX 6.2 PSI"
              className="md:col-span-8 justify-between"
            >
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                {/* 3 Jauges ECS compactes */}
                <div className="sm:col-span-5 grid grid-cols-3 gap-1.5">
                  <TbmArcGauge
                    label="CAB ALT"
                    value={cabin.pressurizationAlt}
                    displayValue={Math.round(cabin.pressurizationAlt / 100) / 10 + 'k'}
                    unit="ft"
                    min={0}
                    max={15000}
                    greenMin={0}
                    greenMax={10000}
                    redMin={10000}
                    warn={cabin.pressurizationAlt > 10000}
                  />
                  <TbmArcGauge
                    label="DIFF PSI"
                    value={cabin.pressurizationDiffPsi}
                    displayValue={cabin.pressurizationDiffPsi.toFixed(1)}
                    min={0}
                    max={7.5}
                    greenMin={0}
                    greenMax={6.0}
                    amberMin={6.0}
                    amberMax={6.2}
                    redMin={6.2}
                    warn={cabin.pressurizationDiffPsi > 6.1}
                  />
                  <TbmArcGauge
                    label="CAB FPM"
                    value={cabin.cabinClimbRate}
                    displayValue={cabin.cabinClimbRate > 0 ? `+${cabin.cabinClimbRate}` : String(cabin.cabinClimbRate)}
                    min={-2000}
                    max={2000}
                    greenMin={-600}
                    greenMax={600}
                  />
                </div>

                {/* Bleed / Air Cond + Boutons secondaires */}
                <div className="sm:col-span-7 space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="rounded-lg border border-white/15 bg-[#151A21] p-1.5">
                      <div className="text-[9px] font-mono-avionics tracking-[0.1em] text-white/75 mb-1">
                        BLEED AIR
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {([
                          { label: 'OFF', val: 0 },
                          { label: 'AUTO', val: 1 },
                          { label: 'HI', val: 2 },
                        ] as const).map((b) => (
                          <button
                            key={b.label}
                            type="button"
                            onClick={() =>
                              sendCommand({
                                action: 'BLEED_AIR',
                                value: b.val,
                                rpn: `${b.val} (>L:var_bleedState)`,
                                label: `Bleed ${b.label}`,
                              })
                            }
                            className={`cockpit-key min-h-[38px] rounded border-2 font-mono-avionics text-[9.5px] font-bold ${
                              cabin.bleedAir === b.val
                                ? b.val === 0
                                  ? 'border-amber-400 bg-amber-500/25 led-amber'
                                  : 'border-emerald-400 bg-emerald-500/25 led-emerald'
                                : 'border-black/80 bg-[#0D1116] text-slate-500'
                            }`}
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-lg border border-white/15 bg-[#151A21] p-1.5">
                      <div className="text-[9px] font-mono-avionics tracking-[0.1em] text-white/75 mb-1">
                        AIR COND
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {([
                          { label: 'OFF', val: 0 },
                          { label: 'FAN', val: 1 },
                          { label: 'ON', val: 2 },
                        ] as const).map((c) => (
                          <button
                            key={c.label}
                            type="button"
                            onClick={() =>
                              sendCommand({
                                action: 'AIR_COND',
                                value: c.val,
                                rpn: `${c.val} (>L:var_airconState)`,
                                label: `Air Cond ${c.label}`,
                              })
                            }
                            className={`cockpit-key min-h-[38px] rounded border-2 font-mono-avionics text-[9.5px] font-bold ${
                              cabin.airCond === c.val
                                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                                : 'border-black/80 bg-[#0D1116] text-slate-500'
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    <TbmPushAnnunciator
                      label={cabin.fanFlowAuto ? 'FAN AUTO' : 'FAN LO'}
                      active={cabin.fanFlowAuto}
                      accent="sky"
                      onClick={() =>
                        sendCommand({
                          action: 'FAN_FLOW',
                          rpn: `${cabin.fanFlowAuto ? 0 : 1} (>L:var_FanSwitch)`,
                          label: cabin.fanFlowAuto ? 'Fan Flow LO' : 'Fan Flow AUTO',
                        })
                      }
                    />
                    <TbmPushAnnunciator
                      label="ALT STAT"
                      active={cabin.altStaticPull}
                      accent="amber"
                      onClick={() =>
                        sendCommand({
                          action: 'ALT_STATIC',
                          rpn: `${cabin.altStaticPull ? 0 : 100} (>L:XMLVAR_Cabin_Air_2_Position)`,
                          label: 'Alternate Static Air',
                        })
                      }
                    />
                    <TbmPushAnnunciator
                      label="RAM AIR"
                      active={cabin.emergRamAirPull}
                      accent="amber"
                      onClick={() =>
                        sendCommand({
                          action: 'EMERG_RAM_AIR',
                          rpn: `${cabin.emergRamAirPull ? 0 : 100} (>L:XMLVAR_Cabin_Air_3_Position)`,
                          label: 'Emergency Ram Air',
                        })
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        sendCommand({
                          action: 'ANNUN_TEST',
                          rpn: '1 (>L:var_EnvironmentalLightTestButton)',
                          label: 'Env Light Test',
                        })
                      }
                      className="cockpit-key min-h-[44px] rounded-md border-2 border-black/80 bg-gradient-to-b from-[#232933] to-[#151A21] font-mono-avionics text-[9.5px] font-bold text-slate-200"
                    >
                      ENV TST
                    </button>
                  </div>
                </div>
              </div>
            </TbmPanelFrame>
          </div>

          {/* BOTTOM ROW — Encodeurs Rotatifs Cabine (CABIN ALT GOAL agrandi) */}
          <TbmPanelFrame
            title={tr('Régulation Pressurisation & Climatisation', 'Pressurization & Climate Control')}
            subtitle={tr('ROTATIFS', 'ROTARY')}
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-stretch">
              <div className="md:col-span-4">
                <TbmRotaryEncoder
                  size="lg"
                  label="ACFT / CABIN ALT"
                  value={equivAcftAltFt}
                  primaryTag={tr(`AVION · FL${equivFl}`, `ACFT · FL${equivFl}`)}
                  displayValue={`${equivAcftAltFt.toLocaleString(numLocale)} ft`}
                  secondaryTag="CAB"
                  secondaryDisplay={`${cabin.pressurizationGoal.toLocaleString(numLocale)} ft`}
                  secondaryTone={cabAboveWarning ? 'amber' : 'sky'}
                  min={MIN_ACFT_ALT_FT}
                  max={MAX_ACFT_ALT_FT}
                  accent={acftAboveCeiling ? 'amber' : 'sky'}
                  hasFastTier
                  stepHint="500 / 1000"
                  leftHint="-1k"
                  rightHint="+1k"
                  ariaLabel={tr('Altitude avion cible proportionnelle', 'Proportional target aircraft altitude')}
                  stepBadge={(d, fast) => `${d > 0 ? '+' : '-'}${fast ? 1000 : 500} ft`}
                  onStep={(dir, fast) => {
                    const delta = dir * (fast ? 1000 : 500);
                    const curAcft = cabinToAircraftAltFt(cabinRef.current.pressurizationGoal);
                    const snappedAcft =
                      dir > 0
                        ? Math.floor(curAcft / 500) * 500 + delta
                        : Math.ceil(curAcft / 500) * 500 + delta;
                    const targetAcft = clampVal(snappedAcft, MIN_ACFT_ALT_FT, MAX_ACFT_ALT_FT);
                    const nextCab = aircraftToCabinAltFt(targetAcft);
                    if (nextCab === cabinRef.current.pressurizationGoal) return;
                    cabinRef.current = { ...cabinRef.current, pressurizationGoal: nextCab };
                    const shownAcft = cabinToAircraftAltFt(nextCab);
                    sendCommand({
                      action: 'PRESS_GOAL',
                      value: nextCab,
                      rpn: `${nextCab} (>L:var_pressurizationGoal, feet)`,
                      label: `Acft ${shownAcft.toLocaleString(numLocale)} ft (Cab ${nextCab.toLocaleString(numLocale)} ft)`,
                    });
                  }}
                  keypad={{
                    numeric: true,
                    keypadValue: equivAcftAltFt,
                    keypadMin: MIN_ACFT_ALT_FT,
                    keypadMax: MAX_ACFT_ALT_FT,
                    keypadUnit: 'ft',
                    allowNegative: false,
                    fineStepLabel: '500',
                    fastStepLabel: '1000',
                    onDirectSet: (val) => {
                      const targetAcft = clampVal(Math.round(val / 100) * 100, MIN_ACFT_ALT_FT, MAX_ACFT_ALT_FT);
                      const nextCab = aircraftToCabinAltFt(targetAcft);
                      cabinRef.current = { ...cabinRef.current, pressurizationGoal: nextCab };
                      const shownAcft = cabinToAircraftAltFt(nextCab);
                      sendCommand({
                        action: 'PRESS_GOAL',
                        value: nextCab,
                        rpn: `${nextCab} (>L:var_pressurizationGoal, feet)`,
                        label: `Acft ${shownAcft.toLocaleString(numLocale)} ft (Cab ${nextCab.toLocaleString(numLocale)} ft)`,
                      });
                    },
                  }}
                />
              </div>

              <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-stretch">
                <TbmRotaryEncoder
                  label="RATE (FPM)"
                  value={cabin.pressurizationRate}
                  displayValue={`${cabin.pressurizationRate} fpm`}
                  min={150}
                  max={2000}
                  accent="sky"
                  hasFastTier
                  stepHint="50 / 100"
                  leftHint="-100"
                  rightHint="+100"
                  ariaLabel={tr('Vitesse de pressurisation proportionnelle', 'Proportional pressurization rate')}
                  stepBadge={(d, fast) => `${d > 0 ? '+' : '-'}${fast ? 100 : 50}`}
                  onStep={(dir, fast) => {
                    const delta = dir * (fast ? 100 : 50);
                    const next = clampVal(cabinRef.current.pressurizationRate + delta, 150, 2000);
                    if (next === cabinRef.current.pressurizationRate) return;
                    cabinRef.current = { ...cabinRef.current, pressurizationRate: next };
                    sendCommand({
                      action: 'PRESS_RATE',
                      value: next,
                      rpn: `${next} (>L:var_pressurizationClimbRate)`,
                      label: `Rate ${next} fpm`,
                    });
                  }}
                  keypad={{
                    numeric: true,
                    keypadMin: 150,
                    keypadMax: 2000,
                    keypadUnit: 'fpm',
                    fineStepLabel: '50',
                    fastStepLabel: '250',
                    onFastStep: (dir) => {
                      const next = clampVal(cabinRef.current.pressurizationRate + dir * 250, 150, 2000);
                      cabinRef.current = { ...cabinRef.current, pressurizationRate: next };
                      sendCommand({
                        action: 'PRESS_RATE',
                        value: next,
                        rpn: `${next} (>L:var_pressurizationClimbRate)`,
                        label: `Rate ${next} fpm`,
                      });
                    },
                    onDirectSet: (val) => {
                      const next = clampVal(Math.round(val / 50) * 50, 150, 2000);
                      cabinRef.current = { ...cabinRef.current, pressurizationRate: next };
                      sendCommand({
                        action: 'PRESS_RATE',
                        value: next,
                        rpn: `${next} (>L:var_pressurizationClimbRate)`,
                        label: `Rate ${next} fpm`,
                      });
                    },
                  }}
                />

                <TbmRotaryEncoder
                  label="CABIN TEMP"
                  value={cabin.cabinTempKnob}
                  displayValue={
                    cabin.cabinTempFahrenheit
                      ? `${(cabin.cabinTempC * 1.8 + 32).toFixed(0)} °F`
                      : `${cabin.cabinTempC.toFixed(1)} °C`
                  }
                  min={0}
                  max={20}
                  accent="emerald"
                  stepHint="1°F"
                  leftHint="-"
                  rightHint="+"
                  ariaLabel={tr('Température cabine proportionnelle', 'Proportional cabin temperature')}
                  stepBadge={(d) => `${d > 0 ? '+' : '-'}1°F`}
                  extraControl={
                    <button
                      type="button"
                      onClick={() =>
                        sendCommand({
                          action: 'CABIN_TEMP_UNIT',
                          rpn: `${cabin.cabinTempFahrenheit ? 0 : 1} (>L:var_CabinTempUnitMode)`,
                          label: cabin.cabinTempFahrenheit
                            ? tr('Température °C', 'Temperature °C')
                            : tr('Température °F', 'Temperature °F'),
                        })
                      }
                      className="cockpit-key min-h-[30px] px-2 rounded border border-white/15 bg-[#1E242E] text-[10px] font-mono-avionics font-bold text-slate-200 shrink-0"
                    >
                      {cabin.cabinTempFahrenheit ? '°F' : '°C'}
                    </button>
                  }
                  onStep={(dir) => {
                    const next = clampVal(cabinRef.current.cabinTempKnob + dir, 0, 20);
                    if (next === cabinRef.current.cabinTempKnob) return;
                    const targetF = 60 + next;
                    const targetC = ((targetF - 32) * 5) / 9;
                    cabinRef.current = { ...cabinRef.current, cabinTempKnob: next };
                    sendCommand({
                      action: 'CABIN_TEMP',
                      value: next,
                      rpn: `${targetF} (>L:var_CabinTemperatureKnob)`,
                      label: `Temp Cabine ${cabin.cabinTempFahrenheit ? `${targetF}°F` : `${targetC.toFixed(1)}°C`}`,
                    });
                  }}
                  keypad={{
                    numeric: true,
                    keypadValue: cabin.cabinTempFahrenheit
                      ? Math.round(cabin.cabinTempC * 1.8 + 32)
                      : Number(cabin.cabinTempC.toFixed(1)),
                    keypadMin: cabin.cabinTempFahrenheit ? 60 : 15.6,
                    keypadMax: cabin.cabinTempFahrenheit ? 80 : 26.7,
                    keypadUnit: cabin.cabinTempFahrenheit ? '°F' : '°C',
                    decimals: cabin.cabinTempFahrenheit ? 0 : 1,
                    fineStepLabel: cabin.cabinTempFahrenheit ? '1°F' : '0.5°',
                    fastStepLabel: cabin.cabinTempFahrenheit ? '4°F' : '2.2°',
                    onFastStep: (dir) => {
                      const next = clampVal(cabinRef.current.cabinTempKnob + dir * 4, 0, 20);
                      const targetF = 60 + next;
                      const targetC = ((targetF - 32) * 5) / 9;
                      cabinRef.current = { ...cabinRef.current, cabinTempKnob: next };
                      sendCommand({
                        action: 'CABIN_TEMP',
                        value: next,
                        rpn: `${targetF} (>L:var_CabinTemperatureKnob)`,
                        label: `Temp Cabine ${cabin.cabinTempFahrenheit ? `${targetF}°F` : `${targetC.toFixed(1)}°C`}`,
                      });
                    },
                    onDirectSet: (val) => {
                      const tempF = cabin.cabinTempFahrenheit ? val : val * 1.8 + 32;
                      const next = clampVal(Math.round(tempF - 60), 0, 20);
                      const targetF = 60 + next;
                      const targetC = ((targetF - 32) * 5) / 9;
                      cabinRef.current = { ...cabinRef.current, cabinTempKnob: next };
                      sendCommand({
                        action: 'CABIN_TEMP',
                        value: next,
                        rpn: `${targetF} (>L:var_CabinTemperatureKnob)`,
                        label: `Temp Cabine ${cabin.cabinTempFahrenheit ? `${targetF}°F` : `${targetC.toFixed(1)}°C`}`,
                      });
                    },
                  }}
                />

                <TbmRotaryEncoder
                  label="DEFOG / NORMAL"
                  value={cabin.airFlowSelector}
                  displayValue={`${cabin.airFlowSelector}%`}
                  min={0}
                  max={100}
                  accent="sky"
                  hasFastTier
                  stepHint="2% / 10%"
                  leftHint="-10%"
                  rightHint="+10%"
                  ariaLabel="Flux d'air defog proportionnel"
                  stepBadge={(d, fast) => `${d > 0 ? '+' : '-'}${fast ? 10 : 2}%`}
                  onStep={(dir, fast) => {
                    const delta = dir * (fast ? 10 : 2);
                    const next = clampVal(cabinRef.current.airFlowSelector + delta, 0, 100);
                    if (next === cabinRef.current.airFlowSelector) return;
                    cabinRef.current = { ...cabinRef.current, airFlowSelector: next };
                    sendCommand({
                      action: 'AIR_FLOW_SEL',
                      value: next,
                      rpn: `${next} (>L:var_AirFlowSelectorKnob)`,
                      label: `Air Flow ${next}%`,
                    });
                  }}
                  keypad={{
                    numeric: true,
                    keypadMin: 0,
                    keypadMax: 100,
                    keypadUnit: '%',
                    fineStepLabel: '2%',
                    fastStepLabel: '10%',
                    onDirectSet: (val) => {
                      const next = clampVal(Math.round(val), 0, 100);
                      cabinRef.current = { ...cabinRef.current, airFlowSelector: next };
                      sendCommand({
                        action: 'AIR_FLOW_SEL',
                        value: next,
                        rpn: `${next} (>L:var_AirFlowSelectorKnob)`,
                        label: `Air Flow ${next}%`,
                      });
                    },
                  }}
                />
              </div>
            </div>
          </TbmPanelFrame>
        </div>
      )}

      {subTab === 'cabin' && (
        <div className="space-y-2.5">
      {/* Utilitaires Pilote, Portes, Prévol & Chronomètre LC-2 */}
      <TbmPanelFrame title={tr('Utilitaires Pilote, Portes & Prévol', 'Pilot Utilities, Doors & Preflight')} subtitle="LC-2 · BKSQ">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
          <TbmPushAnnunciator label={tr('TABLETTE', 'TABLET')} active={utility.tabletVisible} accent="sky" onClick={() => sendCommand({ action: 'UTILITY_TOGGLE', value: 'tabletVisible', rpn: `${utility.tabletVisible ? 0 : 1} (>L:bksq_TabletVisible)`, label: tr('Tablette Black Square', 'Black Square Tablet') })} />
          <TbmPushAnnunciator label="HIDE YOKE L" active={utility.pilotYokeHidden} accent="amber" onClick={() => sendCommand({ action: 'UTILITY_TOGGLE', value: 'pilotYokeHidden', rpn: `${utility.pilotYokeHidden ? 0 : 1} (>L:XMLVAR_YokeHidden1)`, label: tr('Manche Pilote', 'Pilot Yoke') })} />
          <TbmPushAnnunciator label="PILOT DOOR" active={utility.pilotDoorOpen} accent="amber" onClick={() => sendCommand({ action: 'UTILITY_TOGGLE', value: 'pilotDoorOpen', rpn: '0 (>K:TOGGLE_AIRCRAFT_EXIT_FAST)', label: tr('Porte Pilote', 'Pilot Door') })} />
          <TbmPushAnnunciator label="AFT DOOR" active={utility.aftDoorOpen} accent="amber" onClick={() => sendCommand({ action: 'UTILITY_TOGGLE', value: 'aftDoorOpen', rpn: '2 (>K:TOGGLE_AIRCRAFT_EXIT_FAST)', label: tr('Porte Passagers', 'Passenger Door') })} />
          <TbmPushAnnunciator label="BAGGAGE" active={utility.baggageDoorOpen} accent="amber" onClick={() => sendCommand({ action: 'UTILITY_TOGGLE', value: 'baggageDoorOpen', rpn: `${utility.baggageDoorOpen ? 0 : 1} (>L:bksq_BaggageDoor)`, label: tr('Soute Nez', 'Nose Baggage') })} />
          <TbmPushAnnunciator label="LADDER" active={utility.pilotLadder} accent="sky" onClick={() => sendCommand({ action: 'UTILITY_TOGGLE', value: 'pilotLadder', rpn: `${utility.pilotLadder ? 0 : 1} (>L:var_PilotLadder)`, label: tr('Échelle Pilote', 'Pilot Ladder') })} />
          <TbmPushAnnunciator label="PITOT COV" active={utility.pitotCovers} accent="amber" onClick={() => sendCommand({ action: 'UTILITY_TOGGLE', value: 'pitotCovers', rpn: `${utility.pitotCovers ? 0 : 1} (>L:bksq_PitotCovers)`, label: tr('Caches Pitot', 'Pitot Covers') })} />
          <TbmPushAnnunciator label="ENG COV" active={utility.engineCovers} accent="amber" onClick={() => sendCommand({ action: 'UTILITY_TOGGLE', value: 'engineCovers', rpn: `${utility.engineCovers ? 0 : 1} (>L:bksq_EngineCovers)`, label: tr('Caches Moteur', 'Engine Covers') })} />
          <TbmPushAnnunciator label="PILOT LOCK" active={utility.pilotDoorLocked} accent="emerald" onClick={() => sendCommand({ action: 'UTILITY_TOGGLE', value: 'pilotDoorLocked', rpn: `${utility.pilotDoorLocked ? 0 : 2} (>L:var_PilotDoorLockedLatching)`, label: utility.pilotDoorLocked ? tr('Porte Pilote Déverr.', 'Pilot Door Unlocked') : tr('Porte Pilote Verr.', 'Pilot Door Locked') })} />
          <TbmPushAnnunciator label="AFT LOCK" active={utility.aftDoorLocked} accent="emerald" onClick={() => sendCommand({ action: 'UTILITY_TOGGLE', value: 'aftDoorLocked', rpn: `${utility.aftDoorLocked ? 0 : 2} (>L:var_AftDoorLockedLatching)`, label: utility.aftDoorLocked ? tr('Porte PAX Déverr.', 'PAX Door Unlocked') : tr('Porte PAX Verr.', 'PAX Door Locked') })} />
          <TbmPushAnnunciator label="AFT LADDER" active={utility.aftLadder} accent="sky" onClick={() => sendCommand({ action: 'UTILITY_TOGGLE', value: 'aftLadder', rpn: `${utility.aftLadder ? 0 : 1} (>L:var_AftLadder)`, label: tr('Échelle Passagers', 'Passenger Ladder') })} />
        </div>

        {/* LC-2 Chronometer Bezel */}
        <div className="rounded-lg border-2 border-black bg-[#0B0E12] p-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="tbm-glass rounded border border-slate-800 px-3 py-1.5 font-mono-avionics text-sm font-bold led-emerald">
            {(() => {
              const sec = Math.max(0, Math.floor(utility.chronoSec || 0));
              const h = Math.floor(sec / 3600);
              const m = Math.floor((sec % 3600) / 60);
              const s = sec % 60;
              const t = h > 0
                ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
                : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
              return `LC-2 · ${utility.chronoShowDate ? 'DATE' : utility.chronoMode} · ${t} · ${utility.chronoRunning ? 'RUN' : 'HOLD'}`;
            })()}
          </div>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => sendCommand({ action: 'CHRONO_DATE', rpn: '0 (>L:var_ChronoDateTimer)', label: 'LC-2 Date' })} className={`cockpit-key min-h-[40px] px-3 rounded border font-mono-avionics text-[10px] font-bold ${utility.chronoShowDate ? 'border-sky-400 bg-sky-500/20 text-sky-200' : 'border-black/80 bg-[#1B212A] text-slate-200'}`}>
              DATE
            </button>
            <button type="button" onClick={() => sendCommand({ action: 'CHRONO_MODE', rpn: '1 (>L:var_yokeChronoMode_L)', label: `Chrono ${utility.chronoMode === 'CLOCK' ? 'TIMER' : 'CLOCK'}` })} className="cockpit-key min-h-[40px] px-3 rounded border border-black/80 bg-[#1B212A] font-mono-avionics text-[10px] font-bold text-slate-200">
              MODE
            </button>
            <button type="button" onClick={() => sendCommand({ action: 'CHRONO_START_STOP', rpn: '1 (>L:var_yokeTimerMode_L)', label: utility.chronoRunning ? 'Chrono Stop' : 'Chrono Start' })} className={`cockpit-key min-h-[40px] px-3 rounded border font-mono-avionics text-[10px] font-bold ${utility.chronoRunning ? 'border-emerald-400 bg-emerald-500/20 led-emerald' : 'border-black/80 bg-[#1B212A] text-slate-200'}`}>
              ST/SP
            </button>
            <button type="button" onClick={() => sendCommand({ action: 'CHRONO_RESET', rpn: '2 (>L:var_yokeTimerMode_L)', label: 'Chrono Reset' })} className="cockpit-key min-h-[40px] px-3 rounded border border-black/80 bg-[#1B212A] font-mono-avionics text-[10px] font-bold text-slate-200">
              RST
            </button>
          </div>
        </div>
      </TbmPanelFrame>
        </div>
      )}
    </div>
  );
};

export const RadiosPanel = React.memo(
  RadiosPanelInner,
  (prev, next) =>
    prev.sendCommand === next.sendCommand &&
    prev.initialSubTab === next.initialSubTab &&
    prev.hideSubTabs === next.hideSubTabs &&
    prev.telemetry.cabin === next.telemetry.cabin &&
    prev.telemetry.utility === next.telemetry.utility,
);
