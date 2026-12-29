import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Delete, X } from 'lucide-react';
import { SendTbmOptions } from '../hooks/useSimConnection';
import { SimTelemetry } from '../types/sim';
import {
  TbmPanelFrame,
  TbmPushAnnunciator,
  TbmRotaryEncoder,
} from './TbmHardware';
import { useLanguage } from '../i18n/LanguageContext';

interface RadioStackPanelProps {
  telemetry: SimTelemetry;
  sendCommand: (opts: SendTbmOptions) => void;
}

type RadioUnitId = 'com1' | 'com2' | 'nav1' | 'nav2' | 'adf' | 'xpdr';

interface UnitMeta {
  id: RadioUnitId;
  label: string;
  model: string;
  unit: string;
  rangeLabel: string;
  swapEvent?: string;
  swapAction?: string;
  allowDecimal: boolean;
  octalOnly?: boolean;
  maxLen: number;
}

const RADIO_UNITS: UnitMeta[] = [
  {
    id: 'com1',
    label: 'COM 1',
    model: 'GNS / KX 165A',
    unit: 'MHz',
    rangeLabel: '118.000 – 136.995',
    swapEvent: '(>K:COM_STBY_RADIO_SWAP)',
    swapAction: 'COM1_SWAP',
    allowDecimal: true,
    maxLen: 7,
  },
  {
    id: 'com2',
    label: 'COM 2',
    model: 'KX 165A',
    unit: 'MHz',
    rangeLabel: '118.000 – 136.995',
    swapEvent: '(>K:COM2_RADIO_SWAP)',
    swapAction: 'COM2_SWAP',
    allowDecimal: true,
    maxLen: 7,
  },
  {
    id: 'nav1',
    label: 'NAV 1',
    model: 'GNS / KX 165A',
    unit: 'MHz',
    rangeLabel: '108.000 – 117.950',
    swapEvent: '(>K:NAV1_RADIO_SWAP)',
    swapAction: 'NAV1_SWAP',
    allowDecimal: true,
    maxLen: 7,
  },
  {
    id: 'nav2',
    label: 'NAV 2',
    model: 'KX 165A',
    unit: 'MHz',
    rangeLabel: '108.000 – 117.950',
    swapEvent: '(>K:NAV2_RADIO_SWAP)',
    swapAction: 'NAV2_SWAP',
    allowDecimal: true,
    maxLen: 7,
  },
  {
    id: 'adf',
    label: 'ADF',
    model: 'KR 87',
    unit: 'kHz',
    rangeLabel: '190.0 – 1750.0',
    swapEvent: '(>H:adf_frqTransfert)',
    swapAction: 'ADF_SWAP',
    allowDecimal: true,
    maxLen: 6,
  },
];

const XPDR_UNIT: UnitMeta = {
  id: 'xpdr',
  label: 'XPDR',
  model: 'KT 76C',
  unit: 'OCTAL',
  rangeLabel: '0000 – 7777',
  allowDecimal: false,
  octalOnly: true,
  maxLen: 4,
};

const ALL_UNITS: UnitMeta[] = [...RADIO_UNITS, XPDR_UNIT];

function toBcd32(digits: string): number {
  let result = 0;
  for (const ch of digits) {
    const n = parseInt(ch, 10);
    if (!Number.isNaN(n)) {
      result = (result << 4) | (n & 0xf);
    }
  }
  return result >>> 0;
}

function adfToBcd(khz: number): number {
  const tenths = Math.round(khz * 10);
  const str = String(tenths).padStart(5, '0') + '000';
  return toBcd32(str);
}

const DME_MODES = ['OFF', 'N1', 'HLD', 'N2'] as const;

const RadioStackPanelInner: React.FC<RadioStackPanelProps> = ({
  telemetry,
  sendCommand,
}) => {
  const { tr } = useLanguage();
  const { radioStack } = telemetry;
  const { audio } = radioStack;
  const [selected, setSelected] = useState<RadioUnitId>('com1');
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef(audio);

  useEffect(() => {
    audioRef.current = audio;
  }, [audio]);

  useEffect(() => {
    if (!keypadOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setKeypadOpen(false);
        setInput('');
        setError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keypadOpen]);

  const clampPct = (v: number) => Math.max(0, Math.min(100, v));

  const meta = useMemo(() => ALL_UNITS.find((u) => u.id === selected) || ALL_UNITS[0], [selected]);

  const currentValues = useMemo(() => {
    if (selected === 'xpdr') {
      return { active: radioStack.xpdrCode, standby: '' };
    }
    return radioStack[selected];
  }, [radioStack, selected]);

  const selectUnit = (id: RadioUnitId) => {
    setSelected(id);
    setInput('');
    setError(null);
  };

  const openUnitModal = (id: RadioUnitId) => {
    selectUnit(id);
    setKeypadOpen(true);
  };

  const closeKeypadModal = () => {
    setKeypadOpen(false);
    setInput('');
    setError(null);
  };

  const handleDigit = (key: string) => {
    setError(null);
    if (meta.octalOnly) {
      if (key === '.' || key === '8' || key === '9') return;
      if (input.length >= 4) return;
      setInput((prev) => prev + key);
      return;
    }

    if (key === '.') {
      if (!meta.allowDecimal || input.includes('.') || input.length === 0) return;
      setInput((prev) => prev + '.');
      return;
    }

    setInput((prev) => {
      if (prev.length >= meta.maxLen) return prev;
      if (
        (selected === 'com1' || selected === 'com2' || selected === 'nav1' || selected === 'nav2') &&
        prev.length === 3 &&
        !prev.includes('.')
      ) {
        return `${prev}.${key}`;
      }
      return prev + key;
    });
  };

  const handleBackspace = () => {
    setError(null);
    setInput((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setError(null);
    setInput('');
  };

  const commitValue = (rawValue: string) => {
    setError(null);
    if (!rawValue) return;

    if (selected === 'xpdr') {
      const padded = rawValue.padStart(4, '0').slice(-4);
      if (!/^[0-7]{4}$/.test(padded)) {
        setError(tr('Code XPDR invalide : chiffres 0 à 7 uniquement.', 'Invalid XPDR code: digits 0 to 7 only.'));
        return;
      }
      const bcd = toBcd32(padded);
      sendCommand({
        action: 'XPDR_SET',
        value: padded,
        rpn: `${bcd} (>K:XPNDR_SET)`,
        label: `XPDR ${padded}`,
      });
      setInput('');
      setKeypadOpen(false);
      return;
    }

    const parsed = parseFloat(rawValue);
    if (Number.isNaN(parsed)) {
      setError(tr('Fréquence invalide.', 'Invalid frequency.'));
      return;
    }

    if (selected === 'com1' || selected === 'com2') {
      if (parsed < 118 || parsed > 136.995) {
        setError(tr('Plage COM : 118.000 à 136.995 MHz.', 'COM range: 118.000 to 136.995 MHz.'));
        return;
      }
      const formatted = parsed.toFixed(3);
      const hz = Math.round(parsed * 1_000_000);
      sendCommand({
        action: selected === 'com1' ? 'COM1_SET' : 'COM2_SET',
        value: formatted,
        rpn:
          selected === 'com1'
            ? `${hz} (>K:COM_STBY_RADIO_SET_HZ)`
            : `${hz} (>K:COM2_STBY_RADIO_SET_HZ)`,
        label: `${meta.label} STBY ${formatted}`,
      });
      setInput('');
      setKeypadOpen(false);
      return;
    }

    if (selected === 'nav1' || selected === 'nav2') {
      if (parsed < 108 || parsed > 117.95) {
        setError(tr('Plage NAV : 108.000 à 117.950 MHz.', 'NAV range: 108.000 to 117.950 MHz.'));
        return;
      }
      const formatted = parsed.toFixed(3);
      const hz = Math.round(parsed * 1_000_000);
      sendCommand({
        action: selected === 'nav1' ? 'NAV1_SET' : 'NAV2_SET',
        value: formatted,
        rpn:
          selected === 'nav1'
            ? `${hz} (>K:NAV1_STBY_SET_HZ)`
            : `${hz} (>K:NAV2_STBY_SET_HZ)`,
        label: `${meta.label} STBY ${formatted}`,
      });
      setInput('');
      setKeypadOpen(false);
      return;
    }

    if (selected === 'adf') {
      if (parsed < 190 || parsed > 1750) {
        setError(tr('Plage ADF : 190.0 à 1750.0 kHz.', 'ADF range: 190.0 to 1750.0 kHz.'));
        return;
      }
      const formatted = parsed.toFixed(1);
      const bcd = adfToBcd(parsed);
      sendCommand({
        action: 'ADF_SET',
        value: formatted,
        rpn: `${bcd} (>K:ADF_COMPLETE_SET)`,
        label: `ADF STBY ${formatted} kHz`,
      });
      setInput('');
      setKeypadOpen(false);
    }
  };

  const handleSwap = (id: RadioUnitId) => {
    const unitMeta = RADIO_UNITS.find((u) => u.id === id);
    if (!unitMeta?.swapAction || !unitMeta.swapEvent) return;
    sendCommand({
      action: unitMeta.swapAction,
      rpn: unitMeta.swapEvent,
      label: `Swap ${unitMeta.label}`,
    });
  };

  const displayReadout =
    input || (selected === 'xpdr' ? currentValues.active : currentValues.standby);

  const handleDmeMode = (idx: number) => {
    const lbl = DME_MODES[idx];
    const rpnLines = [
      `${idx} (>L:var_dmeMode, Number)`,
      `1 (>H:dmeMode${idx})`,
    ];
    if (idx === 1) {
      rpnLines.push('0 (>L:var_efisDmeMode, Number)');
      rpnLines.push('1 (>K:DME_SELECT)');
      rpnLines.push('(>K:DME1_HOLD_OFF)');
    } else if (idx === 2) {
      rpnLines.push('1 (>L:var_efisDmeMode, Number)');
      rpnLines.push(radioStack.dmeMode === 3 ? '(>K:DME2_HOLD_ON)' : '(>K:DME1_HOLD_ON)');
    } else if (idx === 3) {
      rpnLines.push('2 (>L:var_efisDmeMode, Number)');
      rpnLines.push('2 (>K:DME_SELECT)');
      rpnLines.push('(>K:DME2_HOLD_OFF)');
    }
    sendCommand({
      action: 'DME_MODE',
      value: idx,
      rpn: rpnLines.join('\n'),
      label: `DME ${lbl}`,
    });
  };

  const renderVolumeKnob = (id: 'com1' | 'com2' | 'nav1' | 'nav2') => {
    if (id === 'com1') {
      return (
        <TbmRotaryEncoder
          layout="compactKnob"
          label="COM 1 VOL"
          value={audio.com1Volume}
          displayValue={`${audio.com1Volume}%`}
          min={0}
          max={100}
          accent="emerald"
          hasFastTier
          stepHint="2% / 10%"
          ariaLabel="Volume COM 1"
          onStep={(dir, fast) => {
            const next = clampPct(audioRef.current.com1Volume + dir * (fast ? 10 : 2));
            if (next === audioRef.current.com1Volume) return;
            audioRef.current = { ...audioRef.current, com1Volume: next };
            sendCommand({
              action: 'AUDIO_VOL',
              value: `com1Volume:${next}`,
              rpn: `${Math.round(next)} (>K:COM1_VOLUME_SET)`,
              label: `COM1 VOL ${next}%`,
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
              const next = clampPct(Math.round(val));
              audioRef.current = { ...audioRef.current, com1Volume: next };
              sendCommand({
                action: 'AUDIO_VOL',
                value: `com1Volume:${next}`,
                rpn: `${next} (>K:COM1_VOLUME_SET)`,
                label: `COM1 VOL ${next}%`,
              });
            },
          }}
        />
      );
    }
    if (id === 'com2') {
      return (
        <TbmRotaryEncoder
          layout="compactKnob"
          label="COM 2 VOL"
          value={audio.com2Volume}
          displayValue={`${audio.com2Volume}%`}
          min={0}
          max={100}
          accent="emerald"
          hasFastTier
          stepHint="2% / 10%"
          ariaLabel="Volume COM 2"
          onStep={(dir, fast) => {
            const next = clampPct(audioRef.current.com2Volume + dir * (fast ? 10 : 2));
            if (next === audioRef.current.com2Volume) return;
            audioRef.current = { ...audioRef.current, com2Volume: next };
            sendCommand({
              action: 'AUDIO_VOL',
              value: `com2Volume:${next}`,
              rpn: `${Math.round(next)} (>K:COM2_VOLUME_SET)`,
              label: `COM2 VOL ${next}%`,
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
              const next = clampPct(Math.round(val));
              audioRef.current = { ...audioRef.current, com2Volume: next };
              sendCommand({
                action: 'AUDIO_VOL',
                value: `com2Volume:${next}`,
                rpn: `${next} (>K:COM2_VOLUME_SET)`,
                label: `COM2 VOL ${next}%`,
              });
            },
          }}
        />
      );
    }
    if (id === 'nav1') {
      return (
        <TbmRotaryEncoder
          layout="compactKnob"
          label="NAV 1 VOL"
          value={audio.nav1Volume}
          displayValue={`${audio.nav1Volume}%`}
          min={0}
          max={100}
          accent="amber"
          hasFastTier
          stepHint="2% / 10%"
          ariaLabel="Volume NAV 1"
          onStep={(dir, fast) => {
            const next = clampPct(audioRef.current.nav1Volume + dir * (fast ? 10 : 2));
            if (next === audioRef.current.nav1Volume) return;
            audioRef.current = { ...audioRef.current, nav1Volume: next };
            sendCommand({
              action: 'AUDIO_VOL',
              value: `nav1Volume:${next}`,
              rpn: `${Math.round(next)} (>K:NAV1_VOLUME_SET)`,
              label: `NAV1 VOL ${next}%`,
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
              const next = clampPct(Math.round(val));
              audioRef.current = { ...audioRef.current, nav1Volume: next };
              sendCommand({
                action: 'AUDIO_VOL',
                value: `nav1Volume:${next}`,
                rpn: `${next} (>K:NAV1_VOLUME_SET)`,
                label: `NAV1 VOL ${next}%`,
              });
            },
          }}
        />
      );
    }
    if (id === 'nav2') {
      return (
        <TbmRotaryEncoder
          layout="compactKnob"
          label="NAV 2 VOL"
          value={audio.nav2Volume}
          displayValue={`${audio.nav2Volume}%`}
          min={0}
          max={100}
          accent="amber"
          hasFastTier
          stepHint="2% / 10%"
          ariaLabel="Volume NAV 2"
          onStep={(dir, fast) => {
            const next = clampPct(audioRef.current.nav2Volume + dir * (fast ? 10 : 2));
            if (next === audioRef.current.nav2Volume) return;
            audioRef.current = { ...audioRef.current, nav2Volume: next };
            sendCommand({
              action: 'AUDIO_VOL',
              value: `nav2Volume:${next}`,
              rpn: `${Math.round(next)} (>K:NAV2_VOLUME_SET)`,
              label: `NAV2 VOL ${next}%`,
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
              const next = clampPct(Math.round(val));
              audioRef.current = { ...audioRef.current, nav2Volume: next };
              sendCommand({
                action: 'AUDIO_VOL',
                value: `nav2Volume:${next}`,
                rpn: `${next} (>K:NAV2_VOLUME_SET)`,
                label: `NAV2 VOL ${next}%`,
              });
            },
          }}
        />
      );
    }
    return null;
  };

  return (
    <div className="flex flex-col md:flex-1 md:min-h-0 h-full">
      <>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-stretch md:flex-1 md:min-h-0">
          {/* LEFT COLUMN: GMA 340 Audio Panel + Dedicated Transponder (KT 76C) + Dedicated DME Master (KDI 572R) */}
          <div className="md:col-span-5 flex flex-col gap-2 md:min-h-0 md:h-full">
            {/* 1. Panneau Audio GMA 340 (Compact, poussoirs d'écoute & CDI) */}
            <TbmPanelFrame
              title={tr('Panneau Audio · GMA 340', 'Audio Panel · GMA 340')}
              subtitle={tr('SÉLECTEURS ÉCOUTE & CDI', 'MONITORING & CDI SELECTORS')}
              className="md:flex-[1.25] md:min-h-0"
            >
              <div className="rounded-lg border-2 border-black bg-[#0D1014] p-2 shadow-inner flex-1 min-h-0 flex flex-col">
                <div className="grid grid-cols-4 md:grid-rows-3 gap-1.5 flex-1 min-h-0 items-stretch">
                  <TbmPushAnnunciator className="h-full min-h-[34px] sm:min-h-[34px]" label="COM 1" active={audio.com1Rx} accent="emerald" onClick={() => sendCommand({ action: 'AUDIO_TOGGLE', value: 'com1Rx', rpn: `${audio.com1Rx ? 0 : 1} (>K:COM1_RECEIVE_SELECT)`, label: 'Audio COM1 RX' })} />
                  <TbmPushAnnunciator className="h-full min-h-[34px] sm:min-h-[34px]" label="COM 2" active={audio.com2Rx} accent="emerald" onClick={() => sendCommand({ action: 'AUDIO_TOGGLE', value: 'com2Rx', rpn: `${audio.com2Rx ? 0 : 1} (>K:COM2_RECEIVE_SELECT)`, label: 'Audio COM2 RX' })} />
                  <TbmPushAnnunciator className="h-full min-h-[34px] sm:min-h-[34px]" label="COM 3" active={audio.com3Rx} accent="emerald" onClick={() => sendCommand({ action: 'AUDIO_TOGGLE', value: 'com3Rx', rpn: `${audio.com3Rx ? 0 : 1} (>K:COM3_RECEIVE_SELECT)`, label: 'Audio COM3 RX' })} />
                  <TbmPushAnnunciator className="h-full min-h-[34px] sm:min-h-[34px]" label={`CDI ${audio.gpsCdiMode}`} active={audio.gpsCdiMode === 'GPS'} accent="sky" onClick={() => sendCommand({ action: 'AUDIO_CDI', rpn: '(>K:TOGGLE_GPS_DRIVES_NAV1)', label: 'CDI GPS / VLOC' })} />
                  <TbmPushAnnunciator className="h-full min-h-[34px] sm:min-h-[34px]" label="NAV 1" active={audio.nav1Id} accent="amber" onClick={() => sendCommand({ action: 'AUDIO_TOGGLE', value: 'nav1Id', rpn: '(>K:RADIO_VOR1_IDENT_TOGGLE)', label: 'Audio NAV1 ID' })} />
                  <TbmPushAnnunciator className="h-full min-h-[34px] sm:min-h-[34px]" label="NAV 2" active={audio.nav2Id} accent="amber" onClick={() => sendCommand({ action: 'AUDIO_TOGGLE', value: 'nav2Id', rpn: '(>K:RADIO_VOR2_IDENT_TOGGLE)', label: 'Audio NAV2 ID' })} />
                  <TbmPushAnnunciator className="h-full min-h-[34px] sm:min-h-[34px]" label="ADF ID" active={audio.adfId} accent="amber" onClick={() => sendCommand({ action: 'AUDIO_TOGGLE', value: 'adfId', rpn: '(>K:RADIO_ADF_IDENT_TOGGLE)', label: 'Audio ADF ID' })} />
                  <TbmPushAnnunciator className="h-full min-h-[34px] sm:min-h-[34px]" label="DME ID" active={audio.dmeId} accent="amber" onClick={() => sendCommand({ action: 'AUDIO_TOGGLE', value: 'dmeId', rpn: '(>K:RADIO_DME1_IDENT_TOGGLE)', label: 'Audio DME ID' })} />
                  <TbmPushAnnunciator className="h-full min-h-[34px] sm:min-h-[34px]" label="RNAV ID" active={audio.rnavId} accent="amber" onClick={() => sendCommand({ action: 'AUDIO_TOGGLE', value: 'rnavId', rpn: '(>K:RADIO_VOR3_IDENT_TOGGLE)', label: 'Audio RNAV ID' })} />
                  <TbmPushAnnunciator className="h-full min-h-[34px] sm:min-h-[34px]" label="MKR MUTE" active={audio.mkrMute} accent="sky" onClick={() => sendCommand({ action: 'AUDIO_TOGGLE', value: 'mkrMute', rpn: '(>K:MARKER_SOUND_TOGGLE)', label: 'Marker Mute' })} />
                  <TbmPushAnnunciator className="h-full min-h-[34px] sm:min-h-[34px]" label={audio.mkrHighSens ? 'MKR HI' : 'MKR LO'} active={audio.mkrHighSens} accent="sky" onClick={() => sendCommand({ action: 'AUDIO_TOGGLE', value: 'mkrHighSens', rpn: `${audio.mkrHighSens ? 0 : 1} (>K:MARKER_BEACON_SENSITIVITY_HIGH)`, label: 'Marker Sensitivity' })} />
                </div>
              </div>
            </TbmPanelFrame>

            {/* 2. Transpondeur · KT 76C (Séparé) */}
            <TbmPanelFrame
              title={tr('Transpondeur · KT 76C', 'Transponder · KT 76C')}
              subtitle="SQUAWK · MODE C / ALT"
              className="md:flex-[0.75] md:min-h-0"
            >
              <div
                onClick={() => openUnitModal('xpdr')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') openUnitModal('xpdr');
                }}
                className={`rounded-lg border-2 p-2.5 md:p-3 flex-1 min-h-0 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  keypadOpen && selected === 'xpdr'
                    ? 'border-amber-400 bg-[#171D26]'
                    : 'border-slate-800 bg-[#0A0D12] hover:border-slate-600'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[11px] md:text-sm font-mono-avionics font-bold tracking-wider text-white uppercase truncate">
                    {tr('CODE SQUAWK', 'SQUAWK CODE')}
                  </div>
                  <div className="text-[8.5px] md:text-[10px] font-mono-avionics text-slate-400 mt-0.5">
                    {tr(`MODE ${radioStack.xpdrMode} · TOUCHER POUR RÉGLER`, `MODE ${radioStack.xpdrMode} · TAP TO SET`)}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sendCommand({
                        action: 'XPDR_IDENT',
                        rpn: '(>K:XPNDR_IDENT_ON)',
                        label: tr('XPDR IDENT émis', 'XPDR IDENT sent'),
                      });
                    }}
                    className={`cockpit-key min-h-[38px] md:min-h-[46px] px-3 md:px-4 rounded border font-mono-avionics text-[10px] md:text-xs font-bold tracking-wider uppercase transition-all ${
                      radioStack.xpdrIdent
                        ? 'border-sky-300 bg-sky-500/40 text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.6)] animate-pulse'
                        : 'border-slate-700 bg-[#161D26] text-sky-300 hover:border-sky-400'
                    }`}
                  >
                    {radioStack.xpdrIdent ? 'IDENT...' : 'IDENT'}
                  </button>

                  <div className="tbm-glass rounded-md border-2 border-slate-700/80 px-3.5 py-1.5 font-mono-avionics text-2xl md:text-3xl lg:text-4xl font-bold tracking-[0.22em] led-amber">
                    {radioStack.xpdrCode}
                  </div>
                </div>
              </div>
            </TbmPanelFrame>

            {/* 3. DME Master · KDI 572R (Séparé) */}
            <TbmPanelFrame
              title="DME Master · KDI 572R"
              subtitle="KN 63 REMOTE RECEIVER"
              className="md:flex-[1.05] md:min-h-0"
            >
              <div className="rounded-lg border-2 border-slate-800 bg-[#0A0D12] p-2.5 flex-1 min-h-0 flex flex-col justify-between gap-2">
                {/* Digital 3-window KDI 572 Readout: DIST, SPD, MIN */}
                <div className="grid grid-cols-3 gap-2 flex-1 min-h-0 items-stretch">
                  <div className="tbm-glass rounded border border-slate-800 p-2 flex flex-col items-center justify-center text-center">
                    <div className="text-[8.5px] md:text-[10px] font-mono-avionics text-slate-400 font-bold tracking-wider">
                      DIST (NM)
                    </div>
                    <div className="font-mono-avionics text-base sm:text-lg md:text-2xl lg:text-3xl font-bold led-amber truncate mt-0.5">
                      {radioStack.dmeMode === 0
                        ? '---'
                        : radioStack.dmeDistanceNm != null
                          ? radioStack.dmeDistanceNm.toFixed(1)
                          : '---'}
                    </div>
                  </div>

                  <div className="tbm-glass rounded border border-slate-800 p-2 flex flex-col items-center justify-center text-center">
                    <div className="text-[8.5px] md:text-[10px] font-mono-avionics text-slate-400 font-bold tracking-wider">
                      SPD (KTS)
                    </div>
                    <div className="font-mono-avionics text-base sm:text-lg md:text-2xl lg:text-3xl font-bold led-amber truncate mt-0.5">
                      {radioStack.dmeMode === 0
                        ? '---'
                        : radioStack.dmeSpeedKts != null
                          ? String(Math.round(radioStack.dmeSpeedKts))
                          : '---'}
                    </div>
                  </div>

                  <div className="tbm-glass rounded border border-slate-800 p-2 flex flex-col items-center justify-center text-center">
                    <div className="text-[8.5px] md:text-[10px] font-mono-avionics text-slate-400 font-bold tracking-wider">
                      TTS (MIN)
                    </div>
                    <div className="font-mono-avionics text-base sm:text-lg md:text-2xl lg:text-3xl font-bold led-amber truncate mt-0.5">
                      {radioStack.dmeMode === 0
                        ? '---'
                        : radioStack.dmeTimeMin != null
                          ? String(Math.round(radioStack.dmeTimeMin))
                          : '---'}
                    </div>
                  </div>
                </div>

                {/* Mode Source Label & 4-button selector (OFF, N1, HLD, N2) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 pt-2 border-t border-white/10 shrink-0">
                  <div className="text-[9.5px] md:text-[11px] font-mono-avionics font-bold text-sky-300 truncate">
                    {radioStack.dmeMode === 0
                      ? tr('OFF · DÉSACTIVÉ', 'OFF · DISABLED')
                      : radioStack.dmeMode === 1
                        ? `NAV 1 · ${radioStack.nav1.active} MHz`
                        : radioStack.dmeMode === 2
                          ? tr('HOLD · FRÉQ. FIGÉE', 'HOLD · FREQ. LOCKED')
                          : `NAV 2 · ${radioStack.nav2.active} MHz`}
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 sm:min-w-[210px] shrink-0">
                    {DME_MODES.map((lbl, idx) => {
                      const active = radioStack.dmeMode === idx;
                      return (
                        <button
                          key={lbl}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleDmeMode(idx)}
                          className={`cockpit-key min-h-[34px] md:min-h-[42px] rounded border font-mono-avionics text-[10px] md:text-xs font-bold transition-all ${
                            active
                              ? idx === 0
                                ? 'border-slate-500 bg-slate-700/70 text-slate-100'
                                : 'border-sky-400 bg-sky-500/30 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.5)]'
                              : 'border-black/80 bg-[#161C24] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </TbmPanelFrame>
          </div>

          {/* RIGHT COLUMN: Main Radio Stack (COM 1, COM 2, NAV 1, NAV 2, ADF with Inline Volume Encoders) */}
          <div className="md:col-span-7 flex flex-col md:min-h-0 md:h-full">
            <TbmPanelFrame
              title={tr('Pile Radios · Bendix/King & Garmin', 'Radio Stack · Bendix/King & Garmin')}
              subtitle={tr('TOUCHER STBY POUR RÉGLER', 'TAP STBY TO TUNE')}
              className="flex-1 min-h-0 justify-between"
            >
              <div className="flex flex-col gap-2 rounded-lg border-2 border-black bg-[#090C10] p-2 shadow-inner flex-1 min-h-0">
                {RADIO_UNITS.map((u) => {
                  const isActiveUnit = keypadOpen && u.id === selected;
                  const ch = radioStack[u.id as 'com1' | 'com2' | 'nav1' | 'nav2' | 'adf'];

                  return (
                    <div
                      key={u.id}
                      onClick={() => openUnitModal(u.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') openUnitModal(u.id);
                      }}
                      className={`flex-1 min-h-0 rounded-md border-2 px-2.5 md:px-3.5 py-2 flex items-center justify-between gap-2 sm:gap-3 cursor-pointer transition-colors ${
                        isActiveUnit
                          ? 'border-amber-400 bg-[#171D26]'
                          : 'border-slate-800 bg-[#0F131A] hover:border-slate-600'
                      }`}
                    >
                      {/* Left: Unit Identity */}
                      <div className="w-[62px] sm:w-[76px] shrink-0 min-w-0">
                        <div className="text-[11px] md:text-sm font-mono-avionics font-bold text-white uppercase truncate">
                          {u.label}
                        </div>
                        <div className="text-[8px] md:text-[9.5px] font-mono-avionics text-slate-400 uppercase truncate">
                          {u.model}
                        </div>
                      </div>

                      {/* Volume knob for COM / NAV, or ADF mode toggles */}
                      {(u.id === 'com1' || u.id === 'com2' || u.id === 'nav1' || u.id === 'nav2') && (
                        <div className="shrink-0">
                          {renderVolumeKnob(u.id)}
                        </div>
                      )}

                      {u.id === 'adf' && (
                        <div className="shrink-0 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => {
                              const next = !radioStack.adfAntMode;
                              sendCommand({
                                action: 'ADF_ANT',
                                value: next,
                                rpn: `${next ? 1 : 0} (>L:var_adfAntMode)`,
                                label: next ? 'ADF ANT' : 'ADF Mode',
                              });
                            }}
                            className={`cockpit-key min-h-[34px] md:min-h-[42px] px-2 rounded border font-mono-avionics text-[9px] md:text-[10px] font-bold ${
                              radioStack.adfAntMode
                                ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                                : 'border-slate-800 bg-[#161C24] text-slate-400'
                            }`}
                          >
                            {radioStack.adfAntMode ? 'ANT' : 'ADF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              sendCommand({
                                action: 'ADF_BFO',
                                rpn: '(>K:TOGGLE_RADIO_ADF_BFO)',
                                label: 'ADF BFO',
                              });
                            }}
                            className={`cockpit-key min-h-[34px] md:min-h-[42px] px-2 rounded border font-mono-avionics text-[9px] md:text-[10px] font-bold ${
                              radioStack.adfBfo
                                ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                                : 'border-slate-800 bg-[#161C24] text-slate-400'
                            }`}
                          >
                            BFO
                          </button>
                        </div>
                      )}

                      {/* Active Frequency (USE) */}
                      <div className="flex-1 min-w-0 flex flex-col justify-center">
                        <div className="text-[7.5px] md:text-[9px] font-mono-avionics text-emerald-400/90 uppercase mb-0.5">USE</div>
                        <div className="tbm-glass rounded border border-slate-800 px-2.5 py-1 md:py-2 font-mono-avionics text-sm sm:text-lg md:text-2xl lg:text-[28px] xl:text-[32px] font-bold led-emerald truncate leading-none">
                          {ch.active}
                        </div>
                      </div>

                      {/* Swap Button */}
                      <div className="shrink-0 flex items-center pt-3">
                        <button
                          type="button"
                          aria-label={`Swap ${u.label}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSwap(u.id);
                          }}
                          className="cockpit-key min-h-[36px] min-w-[36px] md:min-h-[46px] md:min-w-[46px] rounded border border-amber-500/70 bg-amber-500/15 flex items-center justify-center led-amber hover:bg-amber-500/25 transition-colors"
                        >
                          <ArrowLeftRight className="w-4 h-4 md:w-5 md:h-5" />
                        </button>
                      </div>

                      {/* Standby Frequency (STBY) */}
                      <div className="flex-1 min-w-0 text-right flex flex-col justify-center">
                        <div className="text-[7.5px] md:text-[9px] font-mono-avionics text-amber-400/90 uppercase mb-0.5">
                          STBY · {u.unit}
                        </div>
                        <div className="tbm-glass rounded border border-slate-800 px-2.5 py-1 md:py-2 font-mono-avionics text-sm sm:text-lg md:text-2xl lg:text-[28px] xl:text-[32px] font-bold led-amber truncate leading-none">
                          {ch.standby}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </TbmPanelFrame>
          </div>
        </div>

        {/* Contextual Modal Keypad Window (opens on clicked unit tab & auto-hides on confirm) */}
        {keypadOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tr(`Pavé de saisie ${meta.label}`, `${meta.label} entry keypad`)}
            onClick={closeKeypadModal}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-xl shadow-[0_24px_64px_rgba(0,0,0,0.9)]"
            >
              <TbmPanelFrame
                title={tr(`Pavé · ${meta.label}`, `Keypad · ${meta.label}`)}
                subtitle={`${meta.model} · ${meta.rangeLabel}`}
                headerRight={
                  <button
                    type="button"
                    aria-label={tr('Fermer le pavé', 'Close keypad')}
                    onClick={closeKeypadModal}
                    className="cockpit-key min-h-[28px] px-2 rounded border border-slate-700 bg-[#1B212A] text-slate-200 hover:border-slate-500 inline-flex items-center gap-1 font-mono-avionics text-[9.5px] font-bold"
                  >
                    <X className="w-3 h-3" />
                    <span>{tr('FERMER', 'CLOSE')}</span>
                  </button>
                }
              >
                {/* Unit Tab Strip */}
                <div className="grid grid-cols-6 gap-1 mb-2 p-1 rounded-lg border border-black bg-[#090C10]">
                  {ALL_UNITS.map((u) => {
                    const active = u.id === selected;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => selectUnit(u.id)}
                        className={`cockpit-key min-h-[40px] rounded text-[10px] sm:text-[11px] font-mono-avionics font-bold transition-colors ${
                          active
                            ? 'bg-amber-500/20 border border-amber-400/80 led-amber'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                      >
                        {u.label.replace(' ', '')}
                      </button>
                    );
                  })}
                </div>

                {/* Readout Screen */}
                <div className="tbm-glass rounded-lg border-2 border-slate-800 p-2.5 mb-2">
                  <div className="flex items-center justify-between gap-2">
                    {selected !== 'xpdr' ? (
                      <>
                        <div>
                          <div className="text-[9px] font-mono-avionics text-emerald-400">
                            {meta.label} USE
                          </div>
                          <div className="font-mono-avionics text-xl font-bold led-emerald tracking-wider">
                            {currentValues.active}
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={tr(`Basculer ${meta.label}`, `Swap ${meta.label}`)}
                          onClick={() => handleSwap(selected)}
                          className="cockpit-key min-h-[44px] min-w-[48px] rounded border-2 border-amber-500/70 bg-amber-500/15 flex items-center justify-center led-amber"
                        >
                          <ArrowLeftRight className="w-4 h-4" />
                        </button>
                        <div className="text-right">
                          <div className="text-[9px] font-mono-avionics text-amber-400">
                            {input ? 'ENTRY' : 'STBY'}
                          </div>
                          <div
                            className={`font-mono-avionics text-2xl font-bold tracking-wider ${
                              input ? 'text-sky-300' : 'led-amber'
                            }`}
                          >
                            {displayReadout}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <div className="text-[9px] font-mono-avionics text-amber-400">
                            {input ? tr('NOUVEAU SQUAWK', 'NEW SQUAWK') : 'GTX 327'} · {radioStack.xpdrMode}
                          </div>
                          <div
                            className={`font-mono-avionics text-3xl font-bold tracking-[0.22em] ${
                              input ? 'text-sky-300' : 'led-amber'
                            }`}
                          >
                            {displayReadout}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            sendCommand({
                              action: 'XPDR_IDENT',
                              rpn: '(>K:XPNDR_IDENT_ON)',
                              label: tr('XPDR IDENT émis', 'XPDR IDENT sent'),
                            })
                          }
                          className={`cockpit-key min-h-[48px] px-3.5 rounded border-2 text-xs font-mono-avionics font-bold ${
                            radioStack.xpdrIdent
                              ? 'border-sky-300 bg-sky-500/35 text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.7)]'
                              : 'border-black/80 bg-[#1B212A] text-sky-300'
                          }`}
                        >
                          {radioStack.xpdrIdent ? 'IDENT...' : 'IDENT'}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {selected === 'xpdr' && (
                  <>
                    <div className="grid grid-cols-5 gap-1.5 mb-2">
                      {(['OFF', 'STBY', 'ON', 'ALT', 'TST'] as const).map((m) => (
                        <TbmPushAnnunciator
                          key={m}
                          label={m}
                          active={radioStack.xpdrMode === m}
                          accent={m === 'ALT' ? 'emerald' : m === 'ON' ? 'amber' : 'sky'}
                          onClick={() =>
                            sendCommand({
                              action: 'XPDR_MODE',
                              value: m,
                              rpn: `(>H:TRANSPONDER_Push_${m})`,
                              label: `GTX 327 ${m}`,
                            })
                          }
                        />
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 mb-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          sendCommand({
                            action: 'XPDR_SET',
                            value: '1200',
                            rpn: '(>H:TRANSPONDER_Push_VFR)',
                            label: 'GTX 327 VFR',
                          });
                          closeKeypadModal();
                        }}
                        className="cockpit-key min-h-[40px] rounded border border-black/80 bg-[#151A22] font-mono-avionics text-[11px] font-bold led-amber"
                      >
                        VFR
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          sendCommand({
                            action: 'NOOP',
                            rpn: '(>H:TRANSPONDER_Push_FUNC)',
                            label: 'GTX 327 FUNC',
                          })
                        }
                        className="cockpit-key min-h-[40px] rounded border border-black/80 bg-[#151A22] font-mono-avionics text-[11px] font-bold text-slate-200"
                      >
                        FUNC
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          sendCommand({
                            action: 'NOOP',
                            rpn: '(>H:TRANSPONDER_Push_CRSR)',
                            label: 'GTX 327 CRSR',
                          })
                        }
                        className="cockpit-key min-h-[40px] rounded border border-black/80 bg-[#151A22] font-mono-avionics text-[11px] font-bold text-slate-200"
                      >
                        CRSR
                      </button>
                      <button
                        type="button"
                        onClick={() => commitValue('7700')}
                        className="cockpit-key min-h-[40px] rounded border border-red-500/70 bg-red-600/25 font-mono-avionics text-[11px] font-bold led-red"
                      >
                        7700
                      </button>
                    </div>
                  </>
                )}

                {selected === 'adf' && (
                  <div className="grid grid-cols-4 gap-1.5 mb-2.5">
                    <TbmPushAnnunciator
                      label={radioStack.adfAntMode ? 'ANT' : 'ADF'}
                      active={radioStack.adfAntMode}
                      accent="sky"
                      onClick={() =>
                        sendCommand({
                          action: 'ADF_ANT_MODE',
                          rpn: '(>H:adf_AntAdf)',
                          label: 'KR 87 ADF/ANT',
                        })
                      }
                    />
                    <TbmPushAnnunciator
                      label="BFO"
                      active={radioStack.adfBfo}
                      accent="amber"
                      onClick={() =>
                        sendCommand({
                          action: 'ADF_BFO',
                          rpn: '(>H:adf_bfo)',
                          label: 'KR 87 BFO',
                        })
                      }
                    />
                    <TbmPushAnnunciator
                      label={radioStack.adfTimerMode}
                      active={radioStack.adfTimerMode === 'ET'}
                      accent="emerald"
                      onClick={() =>
                        sendCommand({
                          action: 'ADF_TIMER_MODE',
                          rpn: '(>H:adf_FltEt)',
                          label: 'KR 87 FLT/ET',
                        })
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        sendCommand({
                          action: 'NOOP',
                          rpn: '(>H:adf_SetRst)',
                          label: 'KR 87 SET/RST',
                        })
                      }
                      className="cockpit-key min-h-[44px] rounded border border-black/80 bg-[#151A22] font-mono-avionics text-[10px] font-bold text-slate-200"
                    >
                      SET/RST
                    </button>
                  </div>
                )}

                {(selected === 'com1' || selected === 'com2') && (
                  <div className="grid grid-cols-4 gap-1.5 mb-2.5">
                    {[
                      { label: '121.5 EMER', val: '121.500' },
                      { label: '122.8 UNIC', val: '122.800' },
                      { label: '118.0 TWR', val: '118.000' },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => commitValue(preset.val)}
                        className="cockpit-key min-h-[40px] rounded border border-black/80 bg-[#151A22] font-mono-avionics text-[9px] font-bold text-slate-200"
                      >
                        {preset.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        sendCommand({
                          action: 'AUDIO_TOGGLE',
                          value: 'comSpacing833',
                          rpn: '(>H:RADIO1_COM_Freq_Spacing_PUSH)',
                          label: audio.comSpacing833 ? 'COM 25 kHz' : 'COM 8.33 kHz',
                        })
                      }
                      className={`cockpit-key min-h-[40px] rounded border font-mono-avionics text-[9px] font-bold ${
                        audio.comSpacing833
                          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                          : 'border-black/80 bg-[#151A22] text-slate-300'
                      }`}
                    >
                      {audio.comSpacing833 ? '8.33 kHz' : '25 kHz'}
                    </button>
                  </div>
                )}

                {error && (
                  <div className="mb-2.5 rounded border border-red-500/60 bg-red-600/20 px-3 py-2 text-xs text-red-100">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1.5">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => {
                    const disabled = Boolean(meta.octalOnly && (digit === '8' || digit === '9'));
                    return (
                      <button
                        key={digit}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleDigit(digit)}
                        className={`cockpit-key min-h-[40px] sm:min-h-[44px] rounded-lg border-2 font-mono-avionics text-lg font-bold ${
                          disabled
                            ? 'border-black/60 bg-[#0A0D12] text-slate-700 cursor-not-allowed'
                            : 'border-black bg-gradient-to-b from-[#252C36] to-[#161B22] text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                        }`}
                      >
                        {digit}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={!meta.allowDecimal}
                    onClick={() => handleDigit('.')}
                    className={`cockpit-key min-h-[40px] sm:min-h-[44px] rounded-lg border-2 font-mono-avionics text-xl font-bold ${
                      !meta.allowDecimal
                        ? 'border-black/60 bg-[#0A0D12] text-slate-700 cursor-not-allowed'
                        : 'border-black bg-gradient-to-b from-[#252C36] to-[#161B22] text-slate-100'
                    }`}
                  >
                    .
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDigit('0')}
                    className="cockpit-key min-h-[40px] sm:min-h-[44px] rounded-lg border-2 border-black bg-gradient-to-b from-[#252C36] to-[#161B22] font-mono-avionics text-lg font-bold text-slate-100"
                  >
                    0
                  </button>

                  <button
                    type="button"
                    aria-label={tr('Effacer dernier chiffre', 'Backspace')}
                    onClick={handleBackspace}
                    className="cockpit-key min-h-[40px] sm:min-h-[44px] rounded-lg border-2 border-black bg-gradient-to-b from-[#252C36] to-[#161B22] flex items-center justify-center text-slate-200"
                  >
                    <Delete className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleClear();
                      if (selected === 'xpdr') {
                        sendCommand({
                          action: 'NOOP',
                          rpn: '(>H:TRANSPONDER_Push_CLR)',
                          label: 'GTX 327 CLR',
                        });
                      }
                    }}
                    className="cockpit-key min-h-[42px] sm:min-h-[46px] rounded-lg border-2 border-black bg-[#14181F] font-mono-avionics text-xs font-bold tracking-wider text-slate-300"
                  >
                    CLR
                  </button>

                  <button
                    type="button"
                    onClick={() => commitValue(input)}
                    disabled={!input}
                    className={`cockpit-key col-span-2 min-h-[42px] sm:min-h-[46px] rounded-lg border-2 font-mono-avionics text-sm font-bold tracking-wider ${
                      input
                        ? 'border-amber-300 bg-amber-500 text-slate-950'
                        : 'border-black/80 bg-[#12161C] text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    {selected === 'xpdr' ? 'ENT · SQUAWK' : 'ENT · STBY'}
                  </button>
                </div>
              </TbmPanelFrame>
            </div>
          </div>
        )}
      </>
    </div>
  );
};

export const RadioStackPanel = React.memo(
  RadioStackPanelInner,
  (prev, next) =>
    prev.sendCommand === next.sendCommand &&
    prev.telemetry.radioStack === next.telemetry.radioStack,
);
