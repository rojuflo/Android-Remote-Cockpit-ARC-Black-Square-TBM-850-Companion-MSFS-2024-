export type ConnectionMode = 'demo' | 'websocket';
export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export type NavTab =
  | 'pfd'
  | 'monitoring'
  | 'comnav'
  | 'systems'
  | 'switch'
  | 'connect';

export interface NavTarget {
  tab: NavTab;
  subTab?: string;
}

export interface RadioChannelState {
  active: string;
  standby: string;
}

export interface AudioPanelState {
  com1Rx: boolean;
  com2Rx: boolean;
  com3Rx: boolean;
  nav1Id: boolean;
  nav2Id: boolean;
  adfId: boolean;
  dmeId: boolean;
  rnavId: boolean; // K:RADIO_VOR3_IDENT_TOGGLE
  mkrMute: boolean;
  mkrHighSens: boolean;
  com1Volume: number;
  com2Volume: number;
  nav1Volume: number;
  nav2Volume: number;
  comSpacing833: boolean; // H:RADIO1_COM_Freq_Spacing_PUSH
  gpsCdiMode: 'GPS' | 'VLOC';
}

export interface WeatherRadarState {
  mode: number; // 0: OFF, 1: STBY, 2: TST, 3: ON, 4: NAV, 5: LOG
  gain: number; // 0-100
  tilt: number; // 0-100 (maps -15 to +15)
  alertMode: boolean; // Wx / WxA
  verticalProfile: boolean; // VP
  hold: boolean;
  mapMode: boolean;
  rangeNm: number;
}

export interface RadioStackState {
  com1: RadioChannelState;
  com2: RadioChannelState;
  nav1: RadioChannelState;
  nav2: RadioChannelState;
  adf: RadioChannelState;
  adfAntMode: boolean; // false=ADF, true=ANT
  adfBfo: boolean;
  adfTimerMode: 'FLT' | 'ET';
  dmeMode: number; // 0=OFF, 1=N1, 2=HLD, 3=N2
  dmeHasNav?: boolean;
  dmeDistanceNm?: number | null;
  dmeSpeedKts?: number | null;
  dmeTimeMin?: number | null;
  xpdrCode: string;
  xpdrMode: 'OFF' | 'STBY' | 'ON' | 'ALT' | 'TST';
  xpdrIdent: boolean;
  kns80Mode: 'VOR' | 'RNAV'; // H:KNS80_vorModeButton / rnavModeButton
  kns80DmeHold: boolean; // H:KNS80_dmeHoldButton
  kns80Display: 'FREQ' | 'RAD' | 'DST'; // H:KNS80_displayButton
  audio: AudioPanelState;
  radar: WeatherRadarState;
}

export interface EfisAndCompassState {
  efisMaster: boolean; // L:var_EFIS_PowerSwitch
  compositeMode: boolean; // L:var_EfisCompositeMode (CMPST)
  dmeSource: 0 | 1 | 2; // 0=N1, 1=HLD, 2=N2 (L:var_efisDmeMode)
  raltMode: 'TEST' | 'NORM' | 'DH_SET'; // L:var_efisDecisionHeightTest / Set
  decisionHeight: number;
  ehsiArcMode: boolean;
  ehsiSource: 'GPS' | 'NAV1' | 'NAV2' | 'VOR1' | 'VOR2' | 'RNAV' | 'ADF';
  cdiValid?: boolean;
  cdiDeviation?: number;
  cdiToFrom?: 0 | 1 | 2;
  cdiHasLocalizer?: boolean;
  gsValid?: boolean;
  gsDeviation?: number;
  gsIsGps?: boolean;
  gyroSlave: boolean; // L:var_GyroSlaveModeSwitch (true=SLAVE, false=FREE)
  gyroCompassPower: boolean; // A:CIRCUIT SWITCH ON:57
  rmiPower: boolean; // A:CIRCUIT SWITCH ON:58
  rnavDrivesHsi: boolean; // L:var_rnavDrivesHsi
  baroHpa: number;
  baroStd: boolean;
  baroUnitInHg: boolean;
  altRefBug: number;
}

export interface AutopilotState {
  apTrimsSwitch: 0 | 1 | 2; // L:BKSQ_AutopilotMasterSwitch (0=OFF, 1=TRIM ONLY, 2=AP ON)
  master: boolean; // K:AP_MASTER
  fd: boolean; // K:TOGGLE_FLIGHT_DIRECTOR
  yawDamper: boolean; // K:YAW_DAMPER_TOGGLE
  softRide: boolean; // L:var_autopilotSoftRideMode
  halfBank: boolean; // K:AP_MAX_BANK_SET
  hdgHold: boolean; // K:AP_PANEL_HEADING_HOLD
  navMode: boolean; // K:AP_NAV1_HOLD
  aprMode: boolean; // K:AP_APR_HOLD
  bcMode: boolean; // K:AP_BC_HOLD
  altHold: boolean; // K:AP_ALT_HOLD
  flcMode: boolean; // K:FLIGHT_LEVEL_CHANGE (IAS)
  vsHold: boolean; // K:AP_PANEL_VS_HOLD
  altArmed: boolean; // L:var_kas297b_ArmAnnun
  altAlert: boolean; // L:var_kas297b_AltAlert
  altCapture: boolean; // L:var_kas297b_CaptAnnun
  vsAdjustPull: boolean; // L:var_VsAdjustMode (KAS 297B PULL VS)
  targetHdg: number;
  targetAlt: number;
  targetVs: number;
  targetIas: number;
  obi1: number;
  obi2: number;
  gpsDesiredTrack: number;
  fdPitch?: number; // AUTOPILOT FLIGHT DIRECTOR PITCH (deg, nose up +)
  fdBank?: number; // AUTOPILOT FLIGHT DIRECTOR BANK (deg, right +)
  activeObi: 1 | 2;
}

export interface ElectricalState {
  crashBarUp: boolean; // L:var_crashbar
  sourceSwitch: 0 | 1 | 2; // 0=OFF, 1=BAT, 2=GPU (L:BKSQ_SourceSwitch)
  generatorSwitch: 0 | 1 | 2; // 0=OFF, 1=MAIN, 2=STBY (L:BKSQ_GeneratorSwitch)
  essentialBusTieEmer: boolean; // L:var_EssentialBusTieSwitch
  essentialBusCoverOpen: boolean; // L:var_EssentialBusTieCover
  radioMaster: boolean; // L:var_RadioMasterSwitch
  busVolts: number; // L:var_correctedBusVolts
  batteryAmps: number; // L:var_correctedBatteryLoad
}

export interface EngineAndFuelState {
  starter: boolean; // L:BKSQ_StarterSwitch
  ignition: 0 | 1 | 2; // 0=OFF, 1=AUTO, 2=ON (L:BKSQ_IgnitionSwitch)
  conditionLever: 0 | 1 | 2; // 0=CUTOFF, 1=LOW IDLE, 2=HIGH IDLE (L:BKSQ_ConditionLever)
  mode850: boolean; // L:var_850Mode (only flaps UP)
  reverseThrust: boolean;
  torqueFtLbs: number; // L:BKSQ_TBM_TQ
  torquePercent: number; // 0-121.4%+
  ittCelsius: number; // L:BKSQ_TBM_ITT
  ngPercent: number; // L:BKSQ_TBM_NG
  propRpm: number; // A:PROP RPM:1
  fuelFlowGph: number; // L:BKSQ_TBM_FuelFlow
  fuelPressurePsi: number; // L:BKSQ_TBM_FUELPRESSURE
  oilPressurePsi: number; // A:ENG OIL PRESSURE:1
  oilTempCelsius: number; // L:BKSQ_TBM_OILTEMPERATURE
  auxBoostPump: 0 | 1 | 2; // 0=OFF, 1=ON, 2=AUTO (L:BKSQ_fuelPumpSwitch)
  autoFuelSelector: boolean; // A:CIRCUIT SWITCH ON:40
  fuelTank: 'LEFT' | 'RIGHT' | 'OFF';
  fuelLeftGal: number; // max 140.8 usable
  fuelRightGal: number; // max 140.8 usable
  etmMode: 0 | 1 | 2 | 3; // 0=ETM, 1=NAV, 2=FUEL, 3=AIRDATA (L:var_EtmMode)
  etmPage: number;
  etmClockRunning: boolean;
  etmClockSec: number;
}

export interface DeIceState {
  airframeDeice: boolean; // L:AirframeDeiceSwitch
  iceLight: boolean; // B:LIGHTING_WING_1_Toggle
  propDeice: boolean; // B:DEICE_Propeller_1_Toggle
  windshieldL: boolean; // L:var_windshieldHeatSwitch_L
  windshieldR: boolean; // L:var_windshieldHeatSwitch_R
  pitot1: boolean; // L:var_PitotHeat_L
  pitot2Stall: boolean; // L:var_PitotHeat_R (Pitot 2 & Stall Heat)
  inertialSep: boolean; // L:var_InertialSeparatorSwitch
}

export interface WarningsState {
  masterWarning: boolean; // L:var_masterWarningLatching
  masterCaution: boolean; // L:var_masterCautionLatching
  annunciatorDim: boolean; // L:var_AnnunciatorDim
  testActive: boolean;
}

export interface CabinAndEcsState {
  oxygenMaster: boolean; // L:var_oxygenMaster
  passengerOxygen: boolean; // L:var_passengerOxygen
  pilotOxygenMask: boolean; // L:var_pilotOxygen
  oxygenPressurePsi: number; // L:var_oxygenPressure (0-2000)
  bleedAir: 0 | 1 | 2; // 0=OFF/RST, 1=AUTO, 2=HI (L:var_bleedState)
  airCond: 0 | 1 | 2; // 0=OFF, 1=FAN ONLY, 2=ON (L:var_airconState)
  fanFlowAuto: boolean; // L:var_FanSwitch
  airFlowSelector: number; // 0-100 DEFOG/NORMAL (L:var_AirFlowSelectorKnob)
  cabinTempKnob: number; // 0-20 (15°C-25°C) (L:var_CabinTemperatureKnob)
  cabinTempC: number;
  cabinTempFahrenheit: boolean; // L:var_CabinTempUnitMode
  pressurizationGoal: number; // -1000 to 15000 FT (L:var_pressurizationGoal)
  pressurizationRate: number; // 150-2000 FPM (L:var_pressurizationClimbRate)
  pressurizationAlt: number; // L:var_cabinPressurizationAltitude
  pressurizationDiffPsi: number; // L:var_cabinPressureDifferential
  cabinClimbRate: number; // L:var_cabinClimbRate
  dumpCoverOpen: boolean; // L:var_PressurizationDumpCover
  dumpActive: boolean; // L:var_PressurizationDump
  altStaticPull: boolean; // L:XMLVAR_Cabin_Air_2_Position
  emergRamAirPull: boolean; // L:XMLVAR_Cabin_Air_3_Position
  maskMicCoverOpen: boolean; // L:var_MaskMicCover
  maskMicActive: boolean; // L:var_MaskMicSwitch
}

export interface LightsState {
  landingL: boolean; // B:LIGHTING_LANDING_1_Toggle
  landingR: boolean; // B:LIGHTING_LANDING_2_Toggle
  taxi: boolean; // B:LIGHTING_TAXI_1_Toggle
  strobe: boolean; // B:LIGHTING_STROBE_1_Toggle
  pulse: boolean; // B:LIGHTING_RECOG_1_Toggle
  nav: boolean; // B:LIGHTING_NAV_1_Toggle
  wing: boolean; // B:LIGHTING_WING_1_Toggle
  pilotReadingLight: boolean; // L:var_ReadingLightSwitch_L
  cabinMasterLight: boolean; // L:var_CabinLights_Middle_L_Button
  cabinAftLeftLight: boolean; // L:var_CabinLights_Aft_L_Button
  baggageLight: boolean; // L:var_BaggageLights_Button
  accessLight: boolean; // L:var_AccessLights_Button
}

export interface PilotUtilityState {
  tabletVisible: boolean; // L:bksq_TabletVisible
  pilotYokeHidden: boolean; // L:XMLVAR_YokeHidden1
  pilotDoorOpen: boolean; // K:TOGGLE_AIRCRAFT_EXIT_FAST 0
  pilotDoorLocked: boolean; // L:var_PilotDoorLockedLatching
  aftDoorOpen: boolean; // K:TOGGLE_AIRCRAFT_EXIT_FAST 2
  aftDoorLocked: boolean; // L:var_AftDoorLockedLatching
  baggageDoorOpen: boolean; // L:bksq_BaggageDoor
  pitotCovers: boolean; // L:bksq_PitotCovers
  engineCovers: boolean; // L:bksq_EngineCovers
  pilotLadder: boolean; // L:var_PilotLadder
  aftLadder: boolean; // L:var_AftLadder
  chronoMode: 'CLOCK' | 'TIMER';
  chronoRunning: boolean;
  chronoSec: number;
  chronoShowDate: boolean; // L:var_ChronoDateTimer
}

export interface FlightControlsState {
  throttlePct: number; // -25..100 (GENERAL ENG THROTTLE LEVER POSITION:1)
  elevatorPos: number; // -1..1 (ELEVATOR POSITION)
  aileronPos: number; // -1..1 (AILERON POSITION)
  rudderPos: number; // -1..1 (RUDDER POSITION)
}

export interface SimTelemetry {
  aircraftName: string;
  ias: number;
  tas: number;
  gs: number;
  altitude: number;
  agl: number;
  vs: number;
  heading: number;
  pitch: number;
  bank: number;
  slipSkid?: number; // TURN COORDINATOR BALL (-1.0 left .. +1.0 right)
  markerBeacon?: 'O' | 'M' | 'I' | null;
  vacuumInHg: number;
  flapsPos: 0 | 1 | 2; // 0=UP, 1=TO/APR, 2=LDG
  gearDown: boolean;
  gearTransit: boolean;
  emergGearDoorOpen: boolean;
  emergGearBypass: boolean;
  parkingBrake: boolean;
  trimPercent: number;
  oatCelsius?: number;
  windDirDeg?: number;
  windSpeedKts?: number;
  simPaused: boolean;
  warnings: WarningsState;
  efis: EfisAndCompassState;
  autopilot: AutopilotState;
  electrical: ElectricalState;
  engine: EngineAndFuelState;
  deice: DeIceState;
  radioStack: RadioStackState;
  cabin: CabinAndEcsState;
  lights: LightsState;
  utility: PilotUtilityState;
  flightControls?: FlightControlsState;
  syncedLvars?: string[];
}

export interface SimCommandPayload {
  type: 'rpn' | 'key';
  rpn?: string;
  key?: string;
}

export interface ConnectionConfig {
  host: string;
  port: number;
  useSecureWs: boolean;
  hapticsEnabled: boolean;
  wakeLockEnabled: boolean;
}
