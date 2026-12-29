import React from 'react';
import { SendTbmOptions } from '../hooks/useSimConnection';
import { useLanguage } from '../i18n/LanguageContext';
import { SimTelemetry } from '../types/sim';
import {
  TbmArcGauge,
  TbmPanelFrame,
} from './TbmHardware';

interface EngineEtmPanelProps {
  telemetry: SimTelemetry;
  sendCommand: (opts: SendTbmOptions) => void;
}

const EngineEtmPanelInner: React.FC<EngineEtmPanelProps> = ({
  telemetry,
  sendCommand,
}) => {
  const { tr } = useLanguage();
  const { engine, autopilot: ap } = telemetry;
  const etmFiles = ['ETM', 'NAV', 'FUEL', 'AIRDATA'] as const;
  const etmShp = Math.round((engine.torqueFtLbs * engine.propRpm) / 5252);
  const etmTotalSec = Math.max(0, Math.floor(engine.etmClockSec));
  const etmHours = String(Math.floor(etmTotalSec / 3600)).padStart(2, '0');
  const etmMins = String(Math.floor((etmTotalSec % 3600) / 60)).padStart(2, '0');
  const etmSecs = String(etmTotalSec % 60).padStart(2, '0');
  const tqLimit = engine.mode850 ? 121.4 : 100;

  const etmDisplay = (() => {
    const p = engine.etmPage % 3;
    if (engine.etmMode === 0) {
      if (p === 0) return { title: 'NG & ITT', left: `NG ${engine.ngPercent.toFixed(1)}%`, right: `ITT ${engine.ittCelsius}°C` };
      if (p === 1) return { title: 'TQ & SHP', left: `TQ ${engine.torqueFtLbs} LB`, right: `SHP ${etmShp}` };
      return { title: 'PROP / NG', left: `NP ${engine.propRpm}`, right: `SFC ${(engine.fuelFlowGph * 6.7 / Math.max(1, etmShp)).toFixed(3)}` };
    }
    if (engine.etmMode === 1) {
      if (p === 0) return { title: 'GS / TRK', left: `GS ${telemetry.gs} KT`, right: `HDG ${String(Math.round(telemetry.heading)).padStart(3, '0')}°` };
      if (p === 1) return { title: 'ALT / VS', left: `ALT ${Math.round(telemetry.altitude)}`, right: `VS ${telemetry.vs}` };
      const navSrc = telemetry.efis.ehsiSource;
      const etmCrsVal =
        navSrc === 'GPS' || navSrc === 'RNAV'
          ? (ap.gpsDesiredTrack ?? 274)
          : navSrc === 'NAV2' || navSrc === 'VOR2'
            ? ap.obi2
            : ap.obi1;
      return { title: 'AGL / CRS', left: `AGL ${Math.round(telemetry.agl)}`, right: `${navSrc === 'ADF' ? 'BRG' : 'CRS'} ${String(Math.round(etmCrsVal)).padStart(3, '0')}°` };
    }
    if (engine.etmMode === 2) {
      const totalGal = engine.fuelLeftGal + engine.fuelRightGal;
      const endurH = engine.fuelFlowGph > 0.5 ? totalGal / engine.fuelFlowGph : 0;
      if (p === 0) return { title: 'FUEL FLOW', left: `FF ${engine.fuelFlowGph.toFixed(1)} GPH`, right: `TOT ${totalGal.toFixed(0)} GAL` };
      if (p === 1) return { title: 'TANKS', left: `L ${engine.fuelLeftGal.toFixed(1)}`, right: `R ${engine.fuelRightGal.toFixed(1)}` };
      return { title: 'ENDUR', left: `${Math.floor(endurH)}H${String(Math.round((endurH % 1) * 60)).padStart(2, '0')}`, right: `RNG ${Math.round(endurH * telemetry.gs)} NM` };
    }
    if (p === 0) return { title: 'P.ALT / IAS', left: `${Math.round(telemetry.altitude)} FT`, right: `IAS ${telemetry.ias} KT` };
    if (p === 1) return { title: 'TAS / MACH', left: `TAS ${telemetry.tas} KT`, right: `M ${(telemetry.tas / 600).toFixed(2)}` };
    return { title: 'CAB / OXY', left: `DIFF ${telemetry.cabin.pressurizationDiffPsi.toFixed(1)}PSI`, right: `OXY ${telemetry.cabin.oxygenPressurePsi}` };
  })();

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-stretch md:flex-1 md:min-h-0 h-full">
      {/* Left: EIS PT6A-66D */}
      <div className="md:col-span-7 flex flex-col md:min-h-0 h-full">
        <TbmPanelFrame title={tr('EIS PT6A-66D · Paramètres Moteur', 'EIS PT6A-66D · Engine Parameters')} subtitle={engine.mode850 ? '850 SHP' : '700 SHP'} className="flex-1 min-h-0 justify-between">
          <div className="grid grid-cols-2 sm:grid-cols-5 sm:grid-rows-2 gap-1.5 sm:gap-2 flex-1 min-h-0 items-stretch">
            <TbmArcGauge
              label="TRQ %"
              value={engine.torquePercent}
              displayValue={engine.torquePercent.toFixed(0)}
              unit="%"
              min={0}
              max={135}
              greenMin={0}
              greenMax={100}
              amberMin={100}
              amberMax={121.4}
              redMin={121.4}
              warn={engine.torquePercent > tqLimit}
            />
            <TbmArcGauge
              label="ITT °C"
              value={engine.ittCelsius}
              displayValue={String(engine.ittCelsius)}
              unit="°"
              min={0}
              max={1100}
              greenMin={400}
              greenMax={840}
              amberMin={840}
              amberMax={850}
              redMin={850}
              warn={engine.ittCelsius > 840}
            />
            <TbmArcGauge
              label="NG %"
              value={engine.ngPercent}
              displayValue={engine.ngPercent.toFixed(1)}
              unit="%"
              min={0}
              max={110}
              greenMin={52}
              greenMax={104.1}
              redMin={104.1}
              warn={engine.ngPercent > 104.1}
            />
            <TbmArcGauge
              label="PROP RPM"
              value={engine.propRpm}
              displayValue={String(engine.propRpm)}
              min={0}
              max={2200}
              greenMin={1100}
              greenMax={2000}
              redMin={2050}
            />
            <TbmArcGauge
              label="FF GPH"
              value={engine.fuelFlowGph}
              displayValue={engine.fuelFlowGph.toFixed(1)}
              min={0}
              max={90}
              greenMin={15}
              greenMax={70}
              amberMin={70}
              amberMax={85}
            />
            <TbmArcGauge
              label="OIL °C"
              value={engine.oilTempCelsius}
              displayValue={String(engine.oilTempCelsius)}
              unit="°"
              min={-40}
              max={130}
              greenMin={10}
              greenMax={99}
              amberMin={99}
              amberMax={110}
              redMin={110}
              warn={engine.oilTempCelsius > 110}
            />
            <TbmArcGauge
              label="OIL PSI"
              value={engine.oilPressurePsi}
              displayValue={String(engine.oilPressurePsi)}
              min={0}
              max={160}
              greenMin={60}
              greenMax={135}
              redMin={135}
              warn={engine.oilPressurePsi < 60 && engine.ngPercent > 40}
            />
            <TbmArcGauge
              label="FUEL PSI"
              value={engine.fuelPressurePsi}
              displayValue={String(engine.fuelPressurePsi)}
              min={0}
              max={60}
              greenMin={10}
              greenMax={50}
              redMin={50}
              warn={engine.fuelPressurePsi < 10}
            />
            <TbmArcGauge
              label="FUEL L"
              value={engine.fuelLeftGal}
              displayValue={engine.fuelLeftGal.toFixed(0)}
              unit="GAL"
              min={0}
              max={141}
              greenMin={20}
              greenMax={141}
              amberMin={0}
              amberMax={20}
              warn={engine.fuelLeftGal < 18}
            />
            <TbmArcGauge
              label="FUEL R"
              value={engine.fuelRightGal}
              displayValue={engine.fuelRightGal.toFixed(0)}
              unit="GAL"
              min={0}
              max={141}
              greenMin={20}
              greenMax={141}
              amberMin={0}
              amberMax={20}
              warn={engine.fuelRightGal < 18}
            />
          </div>
        </TbmPanelFrame>
      </div>

      {/* Right: Shadin / BKSQ ETM Engine Trend Monitor */}
      <div className="md:col-span-5 flex flex-col md:min-h-0 h-full">
        <TbmPanelFrame title="ETM · Engine Trend Monitor" subtitle={`FILE: ${etmFiles[engine.etmMode]}`} className="flex-1 min-h-0 justify-between">
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 sm:gap-2">
            <div className="rounded-lg border-4 border-[#0C0F14] bg-[#060908] px-2.5 py-2 md:px-3.5 md:py-2.5 shadow-inner flex flex-nowrap items-center justify-between gap-2 flex-[1.15] min-h-0 overflow-hidden">
              <div className="min-w-0 flex-1">
                <div className="text-[9.5px] md:text-[10.5px] font-mono-avionics tracking-[0.14em] text-emerald-500/85 truncate">
                  {etmFiles[engine.etmMode]} · {etmDisplay.title}
                </div>
                <div className="font-mono-avionics text-sm sm:text-base md:text-lg lg:text-2xl font-bold led-emerald tracking-wider mt-0.5 flex flex-col xl:flex-row xl:flex-wrap xl:gap-x-4 leading-tight">
                  <span className="truncate">{etmDisplay.left}</span>
                  <span className="truncate">{etmDisplay.right}</span>
                </div>
              </div>
              <div className="tbm-glass rounded border border-emerald-900/60 px-2.5 py-1.5 text-right font-mono-avionics shrink-0">
                <div className="text-[8.5px] text-emerald-500/75 whitespace-nowrap">
                  {engine.etmClockRunning ? 'STOPWATCH RUN' : 'STOPWATCH'}
                </div>
                <div className="text-sm sm:text-base md:text-lg lg:text-xl font-bold led-emerald leading-tight whitespace-nowrap">
                  {etmHours}:{etmMins}:{etmSecs}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 flex-[0.8] min-h-[42px]">
              {etmFiles.map((f, idx) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={engine.etmMode === idx}
                  onClick={() =>
                    sendCommand({
                      action: 'ETM_MODE',
                      value: idx,
                      rpn: `${idx} (>L:var_EtmMode)`,
                      label: `ETM Mode ${f}`,
                    })
                  }
                  className={`cockpit-key h-full min-h-[40px] rounded border-2 font-mono-avionics text-[10px] md:text-xs font-bold ${
                    engine.etmMode === idx
                      ? 'border-emerald-400 bg-emerald-500/20 led-emerald'
                      : 'border-black/80 bg-[#14181F] text-slate-400'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 flex-[0.8] min-h-[40px]">
              <button type="button" onClick={() => sendCommand({ action: 'ETM_PAGE', value: -1, rpn: '(>H:Etm_PageDown)', label: 'ETM Page -' })} className="cockpit-key h-full min-h-[38px] rounded border border-black/80 bg-[#1B212A] font-mono-avionics text-[10px] md:text-[11px] font-bold text-slate-200">PG DN</button>
              <button type="button" onClick={() => sendCommand({ action: 'ETM_PAGE', value: 1, rpn: '(>H:Etm_PageUp)', label: 'ETM Page +' })} className="cockpit-key h-full min-h-[38px] rounded border border-black/80 bg-[#1B212A] font-mono-avionics text-[10px] md:text-[11px] font-bold text-slate-200">PG UP</button>
              <button type="button" onClick={() => sendCommand({ action: 'ETM_PAGE', value: -1, rpn: '(>H:Etm_Dec)', label: 'ETM Dec' })} className="cockpit-key h-full min-h-[38px] rounded border border-black/80 bg-[#1B212A] font-mono-avionics text-[10px] md:text-[11px] font-bold text-slate-200">DEC</button>
              <button type="button" onClick={() => sendCommand({ action: 'ETM_PAGE', value: 1, rpn: '(>H:Etm_Inc)', label: 'ETM Inc' })} className="cockpit-key h-full min-h-[38px] rounded border border-black/80 bg-[#1B212A] font-mono-avionics text-[10px] md:text-[11px] font-bold text-slate-200">INC</button>
              <button type="button" onClick={() => sendCommand({ action: 'NOOP', rpn: '(>H:Etm_EnterTest)', label: 'ETM Enter / Test' })} className="cockpit-key h-full min-h-[38px] rounded border border-emerald-500/60 bg-emerald-600/20 font-mono-avionics text-[10px] md:text-[11px] font-bold led-emerald">ENT/TST</button>
              <button type="button" onClick={() => sendCommand({ action: 'NOOP', rpn: '(>H:Etm_Record)', label: 'ETM Record Trend' })} className="cockpit-key h-full min-h-[38px] rounded border border-amber-500/60 bg-amber-600/20 font-mono-avionics text-[10px] md:text-[11px] font-bold led-amber">REC</button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 flex-[0.8] min-h-[40px]">
              <button type="button" onClick={() => sendCommand({ action: 'ETM_CLOCK_START', rpn: '(>H:Etm_ClockStart)', label: 'ETM Chrono Start' })} className="cockpit-key h-full min-h-[38px] rounded border border-black/80 bg-[#151A21] font-mono-avionics text-[10px] md:text-xs font-bold text-emerald-300">CLK START</button>
              <button type="button" onClick={() => sendCommand({ action: 'ETM_CLOCK_STOP', rpn: '(>H:Etm_ClockStop)', label: 'ETM Chrono Stop' })} className="cockpit-key h-full min-h-[38px] rounded border border-black/80 bg-[#151A21] font-mono-avionics text-[10px] md:text-xs font-bold text-amber-300">CLK STOP</button>
              <button type="button" onClick={() => sendCommand({ action: 'ETM_CLOCK_RESET', rpn: '(>H:Etm_ClockReset)', label: 'ETM Chrono Reset' })} className="cockpit-key h-full min-h-[38px] rounded border border-black/80 bg-[#151A21] font-mono-avionics text-[10px] md:text-xs font-bold text-slate-300">CLK RST</button>
            </div>
          </div>
        </TbmPanelFrame>
      </div>
    </div>
  );
};

export const EngineEtmPanel = React.memo(EngineEtmPanelInner, (prev, next) => {
  if (prev.sendCommand !== next.sendCommand) return false;
  const pt = prev.telemetry;
  const nt = next.telemetry;
  if (pt.engine !== nt.engine || pt.autopilot !== nt.autopilot) return false;
  if (pt.efis.ehsiSource !== nt.efis.ehsiSource) return false;
  if (
    pt.cabin.pressurizationDiffPsi !== nt.cabin.pressurizationDiffPsi ||
    pt.cabin.oxygenPressurePsi !== nt.cabin.oxygenPressurePsi
  ) {
    return false;
  }
  return (
    Math.round(pt.gs) === Math.round(nt.gs) &&
    Math.round(pt.heading) === Math.round(nt.heading) &&
    Math.round(pt.altitude) === Math.round(nt.altitude) &&
    Math.round(pt.vs) === Math.round(nt.vs) &&
    Math.round(pt.agl) === Math.round(nt.agl) &&
    Math.round(pt.ias) === Math.round(nt.ias) &&
    Math.round(pt.tas) === Math.round(nt.tas)
  );
});
