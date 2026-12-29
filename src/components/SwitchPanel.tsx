import React from 'react';
import { SendTbmOptions } from '../hooks/useSimConnection';
import { useLanguage } from '../i18n/LanguageContext';
import { SimTelemetry } from '../types/sim';
import {
  TbmPanelFrame,
  TbmToggleSwitch,
} from './TbmHardware';

interface SwitchPanelProps {
  telemetry: SimTelemetry;
  sendCommand: (opts: SendTbmOptions) => void;
  sectionOnly?: 'deice' | 'lights';
}

const SwitchPanelInner: React.FC<SwitchPanelProps> = ({
  telemetry,
  sendCommand,
  sectionOnly,
}) => {
  const { tr } = useLanguage();
  const { lights, deice } = telemetry;

  return (
    <div className="space-y-2.5">
      {/* 1. Éclairage Extérieur */}
      {sectionOnly !== 'deice' && (
        <TbmPanelFrame
          title={tr('EXT LIGHTS · Éclairage Extérieur', 'EXT LIGHTS · Exterior Lighting')}
          subtitle="OVERHEAD"
        >
            <div className="rounded-xl border border-white/45 bg-[#20242B] p-2">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                <TbmToggleSwitch
                  label="NAV"
                  active={lights.nav}
                  accent="emerald"
                  onToggle={() =>
                    sendCommand({
                      action: 'LIGHT_TOGGLE',
                      value: 'nav',
                      rpn: `${lights.nav ? 0 : 1} (>K:NAV_LIGHTS_SET)`,
                      label: 'Nav Lights',
                    })
                  }
                />
                <TbmToggleSwitch
                  label="STROBE"
                  active={lights.strobe}
                  accent="sky"
                  onToggle={() =>
                    sendCommand({
                      action: 'LIGHT_TOGGLE',
                      value: 'strobe',
                      rpn: lights.strobe ? '(>K:STROBES_OFF)' : '(>K:STROBES_ON)',
                      label: 'Strobe',
                    })
                  }
                />
                <TbmToggleSwitch
                  label="PULSE"
                  sublabel="RECOG"
                  active={lights.pulse}
                  accent="amber"
                  onToggle={() =>
                    sendCommand({
                      action: 'LIGHT_TOGGLE',
                      value: 'pulse',
                      rpn: '(>K:TOGGLE_RECOGNITION_LIGHTS)',
                      label: 'Pulse Lights',
                    })
                  }
                />
                <TbmToggleSwitch
                  label="TAXI"
                  active={lights.taxi}
                  accent="amber"
                  onToggle={() =>
                    sendCommand({
                      action: 'LIGHT_TOGGLE',
                      value: 'taxi',
                      rpn: `${lights.taxi ? 0 : 1} (>K:TAXI_LIGHTS_SET)`,
                      label: 'Taxi Light',
                    })
                  }
                />
                <TbmToggleSwitch
                  label="L LDG"
                  active={lights.landingL}
                  accent="amber"
                  onToggle={() =>
                    sendCommand({
                      action: 'LIGHT_TOGGLE',
                      value: 'landingL',
                      rpn: `1 ${lights.landingL ? 0 : 1} (>K:2:LANDING_LIGHTS_SET)`,
                      label: 'Landing Left',
                    })
                  }
                />
                <TbmToggleSwitch
                  label="R LDG"
                  active={lights.landingR}
                  accent="amber"
                  onToggle={() =>
                    sendCommand({
                      action: 'LIGHT_TOGGLE',
                      value: 'landingR',
                      rpn: `2 ${lights.landingR ? 0 : 1} (>K:2:LANDING_LIGHTS_SET)`,
                      label: 'Landing Right',
                    })
                  }
                />
              </div>
            </div>
        </TbmPanelFrame>
      )}

      {/* 2. DE-ICE / DEFROST & INERT SEP */}
      {sectionOnly !== 'lights' && (
        <TbmPanelFrame
          title="DE-ICE / DEFROST & INERT SEP"
          subtitle={tr('BAS GAUCHE PILOTE · 200 KT MAX', 'PILOT LOWER LEFT · 200 KT MAX')}
        >
          <div className="rounded-xl border border-white/50 bg-[#20242B] p-2 flex flex-col md:flex-row gap-2 items-stretch">
            <div className="flex-1 grid grid-cols-4 sm:grid-cols-7 gap-2">
              <TbmToggleSwitch
                label="AIRFRAME"
                sublabel="BOOTS"
                active={deice.airframeDeice}
                accent="sky"
                onToggle={() =>
                  sendCommand({
                    action: 'DEICE_AIRFRAME',
                    rpn: `${deice.airframeDeice ? 0 : 1} (>L:var_airframeDeice)`,
                    label: deice.airframeDeice ? 'Airframe De-Ice OFF' : 'Airframe De-Ice ON',
                  })
                }
              />
              <TbmToggleSwitch
                label="ICE LIGHT"
                sublabel="WING"
                active={deice.iceLight}
                accent="sky"
                onToggle={() =>
                  sendCommand({
                    action: 'DEICE_ICE_LIGHT',
                    rpn: '(>K:TOGGLE_WING_LIGHTS)',
                    label: deice.iceLight ? 'Ice Light OFF' : 'Ice Light ON',
                  })
                }
              />
              <TbmToggleSwitch
                label="PROP"
                sublabel="DE-ICE"
                active={deice.propDeice}
                accent="amber"
                onToggle={() =>
                  sendCommand({
                    action: 'DEICE_PROP',
                    rpn: `${deice.propDeice ? 0 : 1} (>B:DEICE_Propeller_1_Toggle)`,
                    label: deice.propDeice ? 'Prop De-Ice OFF' : 'Prop De-Ice ON',
                  })
                }
              />
              <TbmToggleSwitch
                label="L WSHLD"
                sublabel="DEFROST"
                active={deice.windshieldL}
                accent="amber"
                onToggle={() =>
                  sendCommand({
                    action: 'DEICE_WINDSHIELD_L',
                    rpn: `${deice.windshieldL ? 0 : 1} (>L:var_windshieldHeatSwitch_L)`,
                    label: deice.windshieldL ? tr('Pare-brise G OFF', 'L Windshield OFF') : tr('Pare-brise G ON', 'L Windshield ON'),
                  })
                }
              />
              <TbmToggleSwitch
                label="R WSHLD"
                sublabel="DEFROST"
                active={deice.windshieldR}
                accent="amber"
                onToggle={() =>
                  sendCommand({
                    action: 'DEICE_WINDSHIELD_R',
                    rpn: `${deice.windshieldR ? 0 : 1} (>L:var_windshieldHeatSwitch_R)`,
                    label: deice.windshieldR ? tr('Pare-brise D OFF', 'R Windshield OFF') : tr('Pare-brise D ON', 'R Windshield ON'),
                  })
                }
              />
              <TbmToggleSwitch
                label="PITOT 1"
                sublabel="HTR"
                active={deice.pitot1}
                accent="emerald"
                onToggle={() => {
                  const next1 = !deice.pitot1;
                  const anyOn = next1 || deice.pitot2Stall;
                  sendCommand({
                    action: 'DEICE_PITOT1',
                    rpn: `${anyOn ? '(>K:PITOT_HEAT_ON)' : '(>K:PITOT_HEAT_OFF)'}\n${next1 ? 1 : 0} (>L:var_PitotHeat_L)`,
                    label: next1 ? 'Pitot 1 Heat ON' : 'Pitot 1 Heat OFF',
                  });
                }}
              />
              <TbmToggleSwitch
                label="PITOT 2"
                sublabel="STALL"
                active={deice.pitot2Stall}
                accent="emerald"
                onToggle={() => {
                  const next2 = !deice.pitot2Stall;
                  const anyOn = deice.pitot1 || next2;
                  sendCommand({
                    action: 'DEICE_PITOT2_STALL',
                    rpn: `${anyOn ? '(>K:PITOT_HEAT_ON)' : '(>K:PITOT_HEAT_OFF)'}\n${next2 ? 1 : 0} (>L:var_PitotHeat_R)`,
                    label: next2 ? 'Pitot 2/Stall ON' : 'Pitot 2/Stall OFF',
                  });
                }}
              />
            </div>

            {/* Isolated highlighted INERT SEP bay */}
            <div className="md:w-36 shrink-0 rounded-lg border-2 border-amber-400/75 bg-amber-500/10 p-1.5 flex flex-col justify-center">
              <TbmToggleSwitch
                label="INERT SEP"
                sublabel="OPEN / 200 KT"
                active={deice.inertialSep}
                accent="amber"
                onToggle={() =>
                  sendCommand({
                    action: 'INERTIAL_SEP',
                    rpn: `${deice.inertialSep ? 0 : 1} (>L:var_InertialSeparatorSwitch)`,
                    label: deice.inertialSep ? 'Inertial Sep CLOSED' : 'Inertial Sep OPEN',
                  })
                }
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              sendCommand({
                action: 'ANNUN_TEST',
                rpn: '1 (>L:SwitchesLightTest)',
                label: 'Switches Light Test',
              })
            }
            className="cockpit-key w-full min-h-[38px] mt-2 rounded-lg border border-white/15 bg-[#151A21] font-mono-avionics text-[10px] font-bold text-slate-200"
          >
            LTS TEST (SWITCHES DE-ICE)
          </button>
        </TbmPanelFrame>
      )}
    </div>
  );
};

export const SwitchPanel = React.memo(
  SwitchPanelInner,
  (prev, next) =>
    prev.sendCommand === next.sendCommand &&
    prev.sectionOnly === next.sectionOnly &&
    prev.telemetry.lights === next.telemetry.lights &&
    prev.telemetry.deice === next.telemetry.deice,
);
