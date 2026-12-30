export const MSFS_BRIDGE_PYTHON = `"""
Black Square TBM 850 (Manuel v1.5 / 2026) - Bridge SimConnect + MobiFlight WASM (v2)
- Architecture non-bloquante : les commandes partent EN PRIORITE (< 10 ms)
  dans un thread dedie, sans jamais attendre la lecture de la telemetrie.
- Appels ctypes corrects (argtypes/restype) pour MobiFlight WASM (Windows 64-bit).
- Telemetrie rapide avec cache + mise en quarantaine auto des SimVars lentes.
- Support WSS (TLS local) automatique pour PWA / HTTPS sur tablette Android.

Prerequis sur le PC Windows :
  1. Module MobiFlight WASM installe dans MSFS 2024 Community
  2. pip install SimConnect websockets cryptography
  Option : lancer avec --no-tls pour utiliser ws:// (uniquement depuis http:// local)
"""

import asyncio
import contextlib
import ctypes
import datetime
import ipaddress
import json
import math
import mimetypes
import os
import queue
import re
import socket
import ssl
import struct
import subprocess
import sys
import threading
import time
from urllib.parse import unquote
from SimConnect import SimConnect, AircraftRequests, AircraftEvents
import websockets

BRIDGE_VERSION = "3.13"
POLL_INTERVAL_SEC = 0.025
HEARTBEAT_INTERVAL_SEC = 0.50
PORT = 8765
WS_PORT = 8766
CERT_FILE = "bridge_cert.pem"
KEY_FILE = "bridge_key.pem"
IP_FILE = "bridge_ip.txt"
MF_CLIENT_NAME = "ARCTBM850"
MF_READ_CLIENT_NAME = "ARCTBM850R"
MF_CMD_SIZE = 1024

SIMCONNECT_UNUSED = 0xFFFFFFFF
SIMCONNECT_OBJECT_ID_USER = 0
SIMCONNECT_RECV_ID_EXCEPTION = 1
SIMCONNECT_RECV_ID_SIMOBJECT_DATA = 8
SIMCONNECT_RECV_ID_CLIENT_DATA = 16
SIMCONNECT_DATATYPE_FLOAT64 = 4
SIMCONNECT_PERIOD_VISUAL_FRAME = 2
SIMCONNECT_DATA_REQUEST_FLAG_DEFAULT = 0
SIMCONNECT_CLIENT_DATA_PERIOD_VISUAL_FRAME = 2
SIMCONNECT_CLIENT_DATA_PERIOD_ON_SET = 3
SIMCONNECT_CLIENT_DATA_FLAG_DEFAULT = 0
FAST_DEF_ID = 700
FAST_REQ_ID = 701
LVAR_BLOCK_DEF_ID = 1999
LVAR_BLOCK_REQ_ID = 1999
LVAR_REQ_BASE = 2000
RESP_REQ_ID = 999
MF_RESP_REQ_ID = 998
WRITE_RESP_REQ_ID = 997

SC_EXCEPTION_NAMES = {
    0: "NONE",
    1: "ERROR",
    2: "SIZE_MISMATCH",
    3: "UNRECOGNIZED_ID",
    4: "UNOPENED",
    5: "VERSION_MISMATCH",
    6: "TOO_MANY_GROUPS",
    7: "NAME_UNRECOGNIZED",
    8: "TOO_MANY_EVENT_NAMES",
    9: "EVENT_ID_DUPLICATE",
    10: "TOO_MANY_MAPS",
    11: "TOO_MANY_OBJECTS",
    12: "TOO_MANY_REQUESTS",
    13: "WEATHER_INVALID_PORT",
    14: "WEATHER_INVALID_METAR",
    15: "WEATHER_UNABLE_TO_GET_OBSERVATION",
    16: "WEATHER_UNABLE_TO_CREATE_STATION",
    17: "WEATHER_UNABLE_TO_REMOVE_STATION",
    18: "INVALID_DATA_TYPE",
    19: "INVALID_DATA_SIZE",
    20: "DATA_ERROR",
    21: "INVALID_ARRAY",
    22: "CREATE_OBJECT_FAILED",
    23: "LOAD_FLIGHTPLAN_FAILED",
    24: "OPERATION_INVALID_FOR_OBJECT_TYPE",
    25: "ILLEGAL_OPERATION",
    26: "ALREADY_SUBSCRIBED",
    27: "INVALID_ENUM",
    28: "DEFINITION_ERROR",
    29: "DUPLICATE_ID",
    30: "DATUM_ID",
    31: "OUT_OF_BOUNDS",
    32: "ALREADY_CREATED",
    33: "OBJECT_OUTSIDE_REALITY_BUBBLE",
    34: "OBJECT_CONTAINER",
    35: "OBJECT_AI",
    36: "OBJECT_ATC",
    37: "OBJECT_SCHEDULE",
}

# Lecture rapide groupee SimConnect (1 seul paquet binaire FLOAT64 par cycle au lieu de ~50 requetes lentes)
FAST_VARS = [
    ("AIRSPEED_INDICATED", "AIRSPEED INDICATED", "Knots"),
    ("AIRSPEED_TRUE", "AIRSPEED TRUE", "Knots"),
    ("GROUND_VELOCITY", "GROUND VELOCITY", "Knots"),
    ("INDICATED_ALTITUDE", "INDICATED ALTITUDE", "Feet"),
    ("PLANE_ALT_ABOVE_GROUND", "PLANE ALT ABOVE GROUND", "Feet"),
    ("VERTICAL_SPEED", "VERTICAL SPEED", "Feet per minute"),
    ("HEADING_INDICATOR", "HEADING INDICATOR", "Radians"),
    ("ATTITUDE_INDICATOR_PITCH_DEGREES", "ATTITUDE INDICATOR PITCH DEGREES", "Radians"),
    ("ATTITUDE_INDICATOR_BANK_DEGREES", "ATTITUDE INDICATOR BANK DEGREES", "Radians"),
    ("KOHLSMAN_SETTING_MB:1", "KOHLSMAN SETTING MB:1", "Millibars"),
    ("KOHLSMAN_SETTING_MB", "KOHLSMAN SETTING MB", "Millibars"),
    ("KOHLSMAN_SETTING_STD:1", "KOHLSMAN SETTING STD:1", "Bool"),
    ("DECISION_HEIGHT", "DECISION HEIGHT", "Feet"),
    ("SUCTION_PRESSURE", "SUCTION PRESSURE", "InHg"),
    ("AMBIENT_TEMPERATURE", "AMBIENT TEMPERATURE", "Celsius"),
    ("AMBIENT_WIND_VELOCITY", "AMBIENT WIND VELOCITY", "Knots"),
    ("AMBIENT_WIND_DIRECTION", "AMBIENT WIND DIRECTION", "Degrees"),
    ("GPS_DRIVES_NAV1", "GPS DRIVES NAV1", "Bool"),
    ("AUTOPILOT_NAV_SELECTED", "AUTOPILOT NAV SELECTED", "Number"),
    ("ELECTRICAL_MAIN_BUS_VOLTAGE", "ELECTRICAL MAIN BUS VOLTAGE", "Volts"),
    ("ELECTRICAL_BATTERY_LOAD", "ELECTRICAL BATTERY LOAD", "Amperes"),
    ("ELECTRICAL_AVIONICS_BUS_VOLTAGE", "ELECTRICAL AVIONICS BUS VOLTAGE", "Volts"),
    ("ELECTRICAL_MASTER_BATTERY", "ELECTRICAL MASTER BATTERY", "Bool"),
    ("EXTERNAL_POWER_ON:1", "EXTERNAL POWER ON:1", "Bool"),
    ("GENERAL_ENG_GENERATOR_ACTIVE:1", "GENERAL ENG GENERATOR ACTIVE:1", "Bool"),
    ("GENERAL_ENG_GENERATOR_SWITCH:1", "GENERAL ENG GENERATOR SWITCH:1", "Bool"),
    ("AVIONICS_MASTER_SWITCH", "AVIONICS MASTER SWITCH", "Bool"),
    ("CIRCUIT_AVIONICS_ON", "CIRCUIT AVIONICS ON", "Bool"),
    ("CIRCUIT_SWITCH_ON:40", "CIRCUIT SWITCH ON:40", "Bool"),
    ("CIRCUIT_ON:40", "CIRCUIT ON:40", "Bool"),
    ("CIRCUIT_SWITCH_ON:57", "CIRCUIT SWITCH ON:57", "Bool"),
    ("CIRCUIT_SWITCH_ON:58", "CIRCUIT SWITCH ON:58", "Bool"),
    ("TURB_ENG_MAX_TORQUE_PERCENT:1", "TURB ENG MAX TORQUE PERCENT:1", "Percent"),
    ("TURB_ENG_FREE_TURBINE_TORQUE:1", "TURB ENG FREE TURBINE TORQUE:1", "Foot pound"),
    ("TURB_ENG_ITT:1", "TURB ENG ITT:1", "Rankine"),
    ("TURB_ENG_N1:1", "TURB ENG N1:1", "Percent"),
    ("PROP_RPM:1", "PROP RPM:1", "Rpm"),
    ("ENG_FUEL_FLOW_GPH:1", "ENG FUEL FLOW GPH:1", "Gallons per hour"),
    ("GENERAL_ENG_FUEL_PRESSURE:1", "GENERAL ENG FUEL PRESSURE:1", "Psi"),
    ("GENERAL_ENG_FUEL_PUMP_SWITCH:1", "GENERAL ENG FUEL PUMP SWITCH:1", "Bool"),
    ("GENERAL_ENG_STARTER:1", "GENERAL ENG STARTER:1", "Bool"),
    ("TURB_ENG_IGNITION_SWITCH_EX1:1", "TURB ENG IGNITION SWITCH EX1:1", "Enum"),
    ("TURB_ENG_IS_IGNITING:1", "TURB ENG IS IGNITING:1", "Bool"),
    ("ENG_OIL_PRESSURE:1", "ENG OIL PRESSURE:1", "Psi"),
    ("ENG_OIL_TEMPERATURE:1", "ENG OIL TEMPERATURE:1", "Rankine"),
    ("FUEL_TANK_SELECTOR:1", "FUEL TANK SELECTOR:1", "Enum"),
    ("FUEL_TANK_LEFT_MAIN_QUANTITY", "FUEL TANK LEFT MAIN QUANTITY", "Gallons"),
    ("FUEL_TANK_RIGHT_MAIN_QUANTITY", "FUEL TANK RIGHT MAIN QUANTITY", "Gallons"),
    ("GENERAL_ENG_THROTTLE_LEVER_POSITION:1", "GENERAL ENG THROTTLE LEVER POSITION:1", "Percent"),
    ("PRESSURIZATION_CABIN_ALTITUDE", "PRESSURIZATION CABIN ALTITUDE", "Feet"),
    ("PRESSURIZATION_PRESSURE_DIFFERENTIAL", "PRESSURIZATION PRESSURE DIFFERENTIAL", "Psi"),
    ("PRESSURIZATION_CABIN_ALTITUDE_GOAL", "PRESSURIZATION CABIN ALTITUDE GOAL", "Feet"),
    ("PRESSURIZATION_CABIN_ALTITUDE_RATE", "PRESSURIZATION CABIN ALTITUDE RATE", "Feet per minute"),
    ("BLEED_AIR_SOURCE_CONTROL:1", "BLEED AIR SOURCE CONTROL:1", "Enum"),
    ("STRUCTURAL_DEICE_SWITCH", "STRUCTURAL DEICE SWITCH", "Bool"),
    ("PROP_DEICE_SWITCH:1", "PROP DEICE SWITCH:1", "Bool"),
    ("ENG_ANTI_ICE:1", "ENG ANTI ICE:1", "Bool"),
    ("PITOT_HEAT", "PITOT HEAT", "Bool"),
    ("PITOT_HEAT_SWITCH:1", "PITOT HEAT SWITCH:1", "Enum"),
    ("PITOT_HEAT_SWITCH:2", "PITOT HEAT SWITCH:2", "Enum"),
    ("FLAPS_HANDLE_INDEX", "FLAPS HANDLE INDEX", "Number"),
    ("FLAPS_HANDLE_PERCENT", "FLAPS HANDLE PERCENT", "Percent"),
    ("TRAILING_EDGE_FLAPS_LEFT_PERCENT", "TRAILING EDGE FLAPS LEFT PERCENT", "Percent"),
    ("TRAILING_EDGE_FLAPS_LEFT_ANGLE", "TRAILING EDGE FLAPS LEFT ANGLE", "Radians"),
    ("GEAR_HANDLE_POSITION", "GEAR HANDLE POSITION", "Bool"),
    ("GEAR POSITION:0", "GEAR POSITION:0", "Position"),
    ("BRAKE_PARKING_POSITION", "BRAKE PARKING POSITION", "Bool"),
    ("ELEVATOR_TRIM_PCT", "ELEVATOR TRIM PCT", "Percent over 100"),
    ("ELEVATOR_POSITION", "ELEVATOR POSITION", "Position"),
    ("AILERON_POSITION", "AILERON POSITION", "Position"),
    ("RUDDER_POSITION", "RUDDER POSITION", "Position"),
    ("LIGHT_LANDING", "LIGHT LANDING", "Bool"),
    ("LIGHT_LANDING_ON:1", "LIGHT LANDING ON:1", "Bool"),
    ("LIGHT_LANDING_ON:2", "LIGHT LANDING ON:2", "Bool"),
    ("LIGHT_TAXI", "LIGHT TAXI", "Bool"),
    ("LIGHT_STROBE", "LIGHT STROBE", "Bool"),
    ("LIGHT_NAV", "LIGHT NAV", "Bool"),
    ("LIGHT_WING", "LIGHT WING", "Bool"),
    ("LIGHT_RECOGNITION", "LIGHT RECOGNITION", "Bool"),
    ("EXIT_OPEN:0", "EXIT OPEN:0", "Percent over 100"),
    ("EXIT_OPEN:1", "EXIT OPEN:1", "Percent over 100"),
    ("EXIT_OPEN:2", "EXIT OPEN:2", "Percent over 100"),
    ("AUTOPILOT_MASTER", "AUTOPILOT MASTER", "Bool"),
    ("AUTOPILOT_FLIGHT_DIRECTOR_ACTIVE", "AUTOPILOT FLIGHT DIRECTOR ACTIVE", "Bool"),
    ("AUTOPILOT_YAW_DAMPER", "AUTOPILOT YAW DAMPER", "Bool"),
    ("AUTOPILOT_MAX_BANK", "AUTOPILOT MAX BANK", "Radians"),
    ("AUTOPILOT_HEADING_LOCK", "AUTOPILOT HEADING LOCK", "Bool"),
    ("AUTOPILOT_ALTITUDE_LOCK", "AUTOPILOT ALTITUDE LOCK", "Bool"),
    ("AUTOPILOT_VERTICAL_HOLD", "AUTOPILOT VERTICAL HOLD", "Bool"),
    ("AUTOPILOT_NAV1_LOCK", "AUTOPILOT NAV1 LOCK", "Bool"),
    ("AUTOPILOT_APPROACH_HOLD", "AUTOPILOT APPROACH HOLD", "Bool"),
    ("AUTOPILOT_BACKCOURSE_HOLD", "AUTOPILOT BACKCOURSE HOLD", "Bool"),
    ("AUTOPILOT_FLIGHT_LEVEL_CHANGE", "AUTOPILOT FLIGHT LEVEL CHANGE", "Bool"),
    ("AUTOPILOT_HEADING_LOCK_DIR", "AUTOPILOT HEADING LOCK DIR", "Degrees"),
    ("AUTOPILOT_ALTITUDE_LOCK_VAR", "AUTOPILOT ALTITUDE LOCK VAR", "Feet"),
    ("AUTOPILOT_VERTICAL_HOLD_VAR", "AUTOPILOT VERTICAL HOLD VAR", "Feet per minute"),
    ("AUTOPILOT_AIRSPEED_HOLD_VAR", "AUTOPILOT AIRSPEED HOLD VAR", "Knots"),
    ("NAV_OBS:1", "NAV OBS:1", "Degrees"),
    ("NAV_OBS:2", "NAV OBS:2", "Degrees"),
    ("GPS_WP_DESIRED_TRACK", "GPS WP DESIRED TRACK", "Degrees"),
    ("COM_ACTIVE_FREQUENCY:1", "COM ACTIVE FREQUENCY:1", "MHz"),
    ("COM_STANDBY_FREQUENCY:1", "COM STANDBY FREQUENCY:1", "MHz"),
    ("COM_ACTIVE_FREQUENCY:2", "COM ACTIVE FREQUENCY:2", "MHz"),
    ("COM_STANDBY_FREQUENCY:2", "COM STANDBY FREQUENCY:2", "MHz"),
    ("NAV_ACTIVE_FREQUENCY:1", "NAV ACTIVE FREQUENCY:1", "MHz"),
    ("NAV_STANDBY_FREQUENCY:1", "NAV STANDBY FREQUENCY:1", "MHz"),
    ("NAV_ACTIVE_FREQUENCY:2", "NAV ACTIVE FREQUENCY:2", "MHz"),
    ("NAV_STANDBY_FREQUENCY:2", "NAV STANDBY FREQUENCY:2", "MHz"),
    ("ADF_ACTIVE_FREQUENCY:1", "ADF ACTIVE FREQUENCY:1", "KHz"),
    ("ADF_STANDBY_FREQUENCY:1", "ADF STANDBY FREQUENCY:1", "KHz"),
    ("TRANSPONDER_CODE:1", "TRANSPONDER CODE:1", "BCO16"),
    ("TRANSPONDER_STATE:1", "TRANSPONDER STATE:1", "Enum"),
    ("TRANSPONDER_IDENT:1", "TRANSPONDER IDENT:1", "Bool"),
    ("COM_RECEIVE:1", "COM RECEIVE:1", "Bool"),
    ("COM_RECEIVE:2", "COM RECEIVE:2", "Bool"),
    ("COM_RECEIVE:3", "COM RECEIVE:3", "Bool"),
    ("NAV_SOUND:1", "NAV SOUND:1", "Bool"),
    ("NAV_SOUND:2", "NAV SOUND:2", "Bool"),
    ("ADF_SOUND:1", "ADF SOUND:1", "Bool"),
    ("DME_SOUND", "DME SOUND", "Bool"),
    ("MARKER_SOUND", "MARKER SOUND", "Bool"),
    ("COM_VOLUME:1", "COM VOLUME:1", "Percent"),
    ("COM_VOLUME:2", "COM VOLUME:2", "Percent"),
    ("NAV_VOLUME:1", "NAV VOLUME:1", "Percent"),
    ("NAV_VOLUME:2", "NAV VOLUME:2", "Percent"),
    ("NAV_HAS_DME:1", "NAV HAS DME:1", "Bool"),
    ("NAV_DME:1", "NAV DME:1", "Nautical miles"),
    ("NAV_DMESPEED:1", "NAV DMESPEED:1", "Knots"),
    ("NAV_HAS_DME:2", "NAV HAS DME:2", "Bool"),
    ("NAV_DME:2", "NAV DME:2", "Nautical miles"),
    ("NAV_DMESPEED:2", "NAV DMESPEED:2", "Knots"),
    ("NAV_HAS_NAV:1", "NAV HAS NAV:1", "Bool"),
    ("NAV_HAS_NAV:2", "NAV HAS NAV:2", "Bool"),
    ("NAV_HAS_LOCALIZER:1", "NAV HAS LOCALIZER:1", "Bool"),
    ("NAV_HAS_LOCALIZER:2", "NAV HAS LOCALIZER:2", "Bool"),
    ("NAV_CDI:1", "NAV CDI:1", "Number"),
    ("NAV_CDI:2", "NAV CDI:2", "Number"),
    ("NAV_TOFROM:1", "NAV TOFROM:1", "Enum"),
    ("NAV_TOFROM:2", "NAV TOFROM:2", "Enum"),
    ("NAV_HAS_GLIDE_SLOPE:1", "NAV HAS GLIDE SLOPE:1", "Bool"),
    ("NAV_HAS_GLIDE_SLOPE:2", "NAV HAS GLIDE SLOPE:2", "Bool"),
    ("NAV_GSI:1", "NAV GSI:1", "Number"),
    ("NAV_GSI:2", "NAV GSI:2", "Number"),
    ("HSI_CDI_NEEDLE_VALID", "HSI CDI NEEDLE VALID", "Bool"),
    ("HSI_CDI_NEEDLE", "HSI CDI NEEDLE", "Number"),
    ("HSI_GSI_NEEDLE_VALID", "HSI GSI NEEDLE VALID", "Bool"),
    ("HSI_GSI_NEEDLE", "HSI GSI NEEDLE", "Number"),
    ("GPS_WP_CROSS_TRK", "GPS WP CROSS TRK", "Nautical miles"),
    ("TURN_COORDINATOR_BALL", "TURN COORDINATOR BALL", "Position"),
    ("AUTOPILOT_FLIGHT_DIRECTOR_PITCH", "AUTOPILOT FLIGHT DIRECTOR PITCH", "Radians"),
    ("AUTOPILOT_FLIGHT_DIRECTOR_BANK", "AUTOPILOT FLIGHT DIRECTOR BANK", "Radians"),
    ("OUTER_MARKER", "OUTER MARKER", "Bool"),
    ("MIDDLE_MARKER", "MIDDLE MARKER", "Bool"),
    ("INNER_MARKER", "INNER MARKER", "Bool"),
]

KEY_SUMMARY_LVARS = [
    "var_InertialSeparatorSwitch",
    "var_EFIS_PowerSwitch",
    "BKSQ_SourceSwitch",
    "BKSQ_GeneratorSwitch",
    "var_bleedState",
    "var_PitotHeat_L",
    "var_PitotHeat_R",
    "var_AutoFuelSelectorSwitch",
    "var_MasterWarning_EM_readonly",
    "var_MasterCaution_EM_readonly",
    "var_masterWarningLatching",
    "var_masterCautionLatching",
    "var_CabinTemperatureKnob",
    "var_pressurizationGoal",
    "BKSQ_TBM_TQ",
    "BKSQ_TBM_ITT",
    "BKSQ_TBM_NG",
    "BKSQ_TBM_FUELPRESSURE",
    "BKSQ_TBM_OILTEMPERATURE",
    "var_correctedBusVolts",
    "var_cabinPressurizationAltitude",
    "var_cabinPressureDifferential",
]

# Priorite en tete : alertes, inert sep, alimentation EFIS, elec, de-ice, cabine, utilitaires
# Note v3.13 : moteur/elec/pressu via LVars Black Square (priorite) + repli SimConnect natif automatique
# avec bornes de securite strictes par LVar afin d'eliminer tout risque de decalage d'offset WASM.
LVAR_WATCHLIST = [
    # Alertes & Annunciator (Black Square _readonly = etat reel du voyant)
    "var_MasterWarning_EM_readonly",
    "var_MasterCaution_EM_readonly",
    "var_masterWarningLatching",
    "var_masterCautionLatching",
    "var_AnnunciatorDim",
    "var_TerrainInhibited",
    # De-Ice / Anti-Ice
    "var_InertialSeparatorSwitch",
    "var_airframeDeice",
    "DEICE_Propeller_1",
    "var_windshieldHeatSwitch_L",
    "var_windshieldHeatSwitch_R",
    "var_PitotHeat_L",
    "var_PitotHeat_R",
    # EFIS EFS 40 & Pilote Auto
    "var_EFIS_PowerSwitch",
    "var_EfisCompositeMode",
    "var_efisDmeMode",
    "var_efisDecisionHeightSet",
    "var_efisDecisionHeightTest",
    "var_rnavDrivesHsi",
    "var_GyroSlaveModeSwitch",
    "var_AltitudeReferenceBug",
    "var_gpsMessageButton1Latching",
    "BKSQ_AutopilotMasterSwitch",
    "var_autopilotSoftRideMode",
    "var_VsAdjustMode",
    "var_kas297b_ArmAnnun",
    "var_kas297b_AltAlert",
    "var_kas297b_CaptAnnun",
    # Electrique (interrupteurs uniquement — tension/amperage lus en SimConnect natif)
    "var_crashbar",
    "BKSQ_SourceSwitch",
    "BKSQ_GeneratorSwitch",
    "var_EssentialBusTieCover",
    "var_EssentialBusTieSwitch",
    "var_RadioMasterSwitch",
    # Moteur & Carburant (interrupteurs + LVars moteur reelles Black Square ajoutees en fin de liste)
    "BKSQ_StarterSwitch",
    "BKSQ_IgnitionSwitch",
    "BKSQ_ConditionLever",
    "var_850Mode",
    "BKSQ_fuelPumpSwitch",
    "var_AutoFuelSelectorSwitch",
    # Oxygene & ECS (interrupteurs uniquement — pressu lue en SimConnect natif)
    "var_oxygenMaster",
    "var_passengerOxygen",
    "var_pilotOxygen",
    "var_oxygenPressure",
    "var_bleedState",
    "var_airconState",
    "var_FanSwitch",
    "var_AirFlowSelectorKnob",
    "var_CabinTemperatureKnob",
    "var_CabinTempUnitMode",
    "var_PressurizationDump",
    "var_PressurizationDumpCover",
    "var_pressurizationGoal",
    "var_pressurizationClimbRate",
    # Train / Portes / Utilitaires / ETM / DME
    "LandingGearLeverPos",
    "var_EmergencyGearDoor",
    "XMLVAR_Cabin_Air_1_Position",
    "XMLVAR_Cabin_Air_2_Position",
    "XMLVAR_Cabin_Air_3_Position",
    "var_dmeMode",
    "var_adfAntMode",
    "var_EtmMode",
    "bksq_TabletVisible",
    "XMLVAR_YokeHidden1",
    "bksq_BaggageDoor",
    "var_PilotLadder",
    "var_AftLadder",
    "bksq_PitotCovers",
    "bksq_EngineCovers",
    "var_PilotDoorLockedLatching",
    "var_AftDoorLockedLatching",
    "EFIS_NavigationSource",
    # Moteur PT6A-66D Black Square (prioritaires sur SimConnect natif avec bornes strictes & repli auto)
    "BKSQ_TBM_TQ",
    "BKSQ_TBM_ITT",
    "BKSQ_TBM_NG",
    "BKSQ_TBM_FuelFlow",
    "BKSQ_TBM_FUELPRESSURE",
    "BKSQ_TBM_OILTEMPERATURE",
    # Electrique, Pressurisation & De-Ice Black Square (prioritaires sur SimConnect natif)
    "var_correctedBusVolts",
    "var_correctedBatteryLoad",
    "var_cabinPressurizationAltitude",
    "var_cabinPressureDifferential",
    "var_cabinClimbRate",
    "AirframeDeiceSwitch",
]

# Bornes de securite strictes par LVar : bloque immediatement tout decalage d'offset memoire WASM
LVAR_MAX_VAL = {
    "var_MasterWarning_EM_readonly": 1,
    "var_MasterCaution_EM_readonly": 1,
    "var_masterWarningLatching": 2,
    "var_masterCautionLatching": 2,
    "var_AnnunciatorDim": 2,
    "var_TerrainInhibited": 2,
    "var_InertialSeparatorSwitch": 1,
    "var_airframeDeice": 2,
    "DEICE_Propeller_1": 1,
    "var_windshieldHeatSwitch_L": 1,
    "var_windshieldHeatSwitch_R": 1,
    "var_PitotHeat_L": 1,
    "var_PitotHeat_R": 1,
    "var_EFIS_PowerSwitch": 1,
    "var_EfisCompositeMode": 1,
    "var_efisDmeMode": 2,
    "var_efisDecisionHeightSet": 1,
    "var_efisDecisionHeightTest": 1,
    "var_rnavDrivesHsi": 1,
    "var_GyroSlaveModeSwitch": 1,
    "var_AltitudeReferenceBug": 35000,
    "var_gpsMessageButton1Latching": 2,
    "BKSQ_AutopilotMasterSwitch": 2,
    "var_autopilotSoftRideMode": 1,
    "var_VsAdjustMode": 1,
    "var_kas297b_ArmAnnun": 1,
    "var_kas297b_AltAlert": 1,
    "var_kas297b_CaptAnnun": 1,
    "var_crashbar": 1,
    "BKSQ_SourceSwitch": 2,
    "BKSQ_GeneratorSwitch": 2,
    "var_EssentialBusTieCover": 1,
    "var_EssentialBusTieSwitch": 1,
    "var_RadioMasterSwitch": 1,
    "BKSQ_StarterSwitch": 1,
    "BKSQ_IgnitionSwitch": 2,
    "BKSQ_ConditionLever": 2,
    "var_850Mode": 1,
    "BKSQ_fuelPumpSwitch": 2,
    "var_AutoFuelSelectorSwitch": 1,
    "var_oxygenMaster": 1,
    "var_passengerOxygen": 1,
    "var_pilotOxygen": 1,
    "var_oxygenPressure": 3000,
    "var_bleedState": 2,
    "var_airconState": 2,
    "var_FanSwitch": 1,
    "var_AirFlowSelectorKnob": 100,
    "var_CabinTemperatureKnob": 100,
    "var_CabinTempUnitMode": 1,
    "var_PressurizationDump": 1,
    "var_PressurizationDumpCover": 1,
    "var_pressurizationGoal": 20000,
    "var_pressurizationClimbRate": 5000,
    "LandingGearLeverPos": 2,
    "var_EmergencyGearDoor": 1,
    "XMLVAR_Cabin_Air_1_Position": 100,
    "XMLVAR_Cabin_Air_2_Position": 100,
    "XMLVAR_Cabin_Air_3_Position": 100,
    "var_dmeMode": 4,
    "var_adfAntMode": 1,
    "var_EtmMode": 3,
    "bksq_TabletVisible": 1,
    "XMLVAR_YokeHidden1": 1,
    "bksq_BaggageDoor": 1,
    "var_PilotLadder": 1,
    "var_AftLadder": 1,
    "bksq_PitotCovers": 1,
    "bksq_EngineCovers": 1,
    "var_PilotDoorLockedLatching": 2,
    "var_AftDoorLockedLatching": 2,
    "EFIS_NavigationSource": 5,
    "BKSQ_TBM_TQ": 3000,
    "BKSQ_TBM_ITT": 1300,
    "BKSQ_TBM_NG": 115,
    "BKSQ_TBM_FuelFlow": 130,
    "BKSQ_TBM_FUELPRESSURE": 600000,
    "BKSQ_TBM_OILTEMPERATURE": 450,
    "var_correctedBusVolts": 45,
    "var_correctedBatteryLoad": 300,
    "var_cabinPressurizationAltitude": 40000,
    "var_cabinPressureDifferential": 80000,
    "var_cabinClimbRate": 5000,
    "AirframeDeiceSwitch": 2,
}

LOGGED_LVARS = {
    "var_MasterWarning_EM_readonly",
    "var_MasterCaution_EM_readonly",
    "var_masterWarningLatching",
    "var_masterCautionLatching",
    "var_InertialSeparatorSwitch",
    "var_EFIS_PowerSwitch",
    "var_RadioMasterSwitch",
    "BKSQ_SourceSwitch",
    "BKSQ_GeneratorSwitch",
    "LandingGearLeverPos",
    "var_airframeDeice",
    "var_PitotHeat_L",
    "var_PitotHeat_R",
    "var_AutoFuelSelectorSwitch",
    "var_CabinTemperatureKnob",
    "var_pressurizationGoal",
    "var_pressurizationClimbRate",
    "var_dmeMode",
    "var_efisDmeMode",
    "EFIS_NavigationSource",
}

LVAR_MIN_VAL = {
    "var_pressurizationGoal": -1500,
    "BKSQ_TBM_TQ": -500,
    "BKSQ_TBM_ITT": -60,
    "BKSQ_TBM_OILTEMPERATURE": -60,
    "var_correctedBatteryLoad": -300,
    "var_cabinPressurizationAltitude": -2000,
    "var_cabinPressureDifferential": -1,
    "var_cabinClimbRate": -5000,
}

LVAR_UNITS = {
    "var_pressurizationGoal": "feet",
    "var_cabinPressurizationAltitude": "feet",
    "var_cabinClimbRate": "feet per minute",
    "var_cabinPressureDifferential": "psi",
    "BKSQ_TBM_FUELPRESSURE": "psi",
    "BKSQ_TBM_OILTEMPERATURE": "celsius",
}

NATIVE_PARAM_K_EVENTS = {
    "KOHLSMAN_SET",
    "KOHLSMAN_INC",
    "KOHLSMAN_DEC",
    "BAROMETRIC_STD_PRESSURE",
    "AP_ALT_VAR_SET_ENGLISH",
    "AP_VS_VAR_SET_ENGLISH",
    "HEADING_BUG_SET",
    "VOR1_SET",
    "VOR2_SET",
    "AP_NAV_SELECT_SET",
    "TOGGLE_GPS_DRIVES_NAV1",
    "PRESSURIZATION_PRESSURE_ALT_INC",
    "PRESSURIZATION_PRESSURE_ALT_DEC",
    "PRESSURIZATION_CLIMB_RATE_INC",
    "PRESSURIZATION_CLIMB_RATE_DEC",
    "ELECTRICAL_CIRCUIT_TOGGLE",
    "ELECTRICAL_CIRCUIT_SET",
    "ELEVATOR_TRIM_SET",
    "AP_MAX_BANK_SET",
    "AXIS_ELEVATOR_SET",
    "AXIS_AILERONS_SET",
    "AXIS_RUDDER_SET",
    "THROTTLE_SET",
    "THROTTLE1_SET",
}

HIGH_FREQ_K_EVENTS = {
    "AXIS_ELEVATOR_SET",
    "AXIS_AILERONS_SET",
    "AXIS_RUDDER_SET",
    "THROTTLE_SET",
    "THROTTLE1_SET",
}
HIGH_FREQ_RPN_RE = re.compile(
    r"^-?\\d+(?:\\.\\d+)?\\s+\\(>K:(?:AXIS_ELEVATOR_SET|AXIS_AILERONS_SET|AXIS_RUDDER_SET|THROTTLE_SET|THROTTLE1_SET)\\)$"
)

clients = set()
cmd_queue = queue.Queue()
cmd_event = threading.Event()
latest_telemetry_json = None
telemetry_lock = threading.Lock()
main_loop = None
telemetry_async_event = None

CERT_OK_HTML = r"""<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>ARC - Certificat accepte</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
           background:#0C0F14; color:#F1F5F9; font-family:system-ui,-apple-system,sans-serif; padding:20px; }
    .card { max-width:460px; width:100%; background:#151A22; border:1px solid #334155; border-radius:16px; padding:24px; text-align:center; }
    .ok { color:#34D399; font-size:21px; font-weight:700; margin-bottom:12px; }
    p { color:#CBD5E1; font-size:14px; line-height:1.55; margin:8px 0; }
    .step-box { margin-top:16px; padding:14px; border-radius:12px; background:#0C0F14; border:1px solid #1E293B; font-size:14px; color:#F8FAFC; font-weight:600; }
    .btn { display:none; margin-top:16px; padding:13px 20px; border-radius:12px; background:#10B981;
           color:#052E16; font-weight:700; font-size:15px; text-decoration:none; width:100%; box-sizing:border-box; }
  </style>
</head>
<body>
  <div class="card">
    <div class="ok">Certificat local accepte</div>
    <p>Votre tablette fait maintenant confiance au bridge PC <strong>TBM 850</strong>.</p>
    <div id="switch-msg" class="step-box">
      Revenez simplement sur l'onglet ou l'icone <strong>Android Remote Cockpit (ARC)</strong> deja ouvert pour connecter le cockpit.
    </div>
    <a id="return-btn" class="btn" href="#">Revenir dans l'application ARC</a>
  </div>
  <script>
    (function () {
      var params = new URLSearchParams(window.location.search);
      var rawReturn = params.get("return");
      var btn = document.getElementById("return-btn");
      var box = document.getElementById("switch-msg");
      if (rawReturn && /^https?:\\/\\//i.test(rawReturn) && rawReturn.indexOf("usercontent") === -1) {
        var sep = rawReturn.indexOf("?") === -1 ? "?" : "&";
        var target = rawReturn + (rawReturn.indexOf("autoconnect=") === -1 ? sep + "autoconnect=1" : "");
        btn.setAttribute("href", target);
        btn.style.display = "inline-block";
        box.textContent = "Retour automatique vers Android Remote Cockpit...";
        setTimeout(function () {
          window.location.replace(target);
        }, 800);
      }
    })();
  </script>
</body>
</html>
""".encode("utf-8")

def get_local_ips():
    ips = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        primary = s.getsockname()[0]
        s.close()
        if primary and not primary.startswith("127.") and not primary.startswith("169.254."):
            ips.append(primary)
    except Exception:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254.") and ip not in ips:
                ips.append(ip)
    except Exception:
        pass
    return ips or ["127.0.0.1"]

def build_ssl_context(local_ips):
    if "--no-tls" in sys.argv:
        return None
    try:
        from cryptography import x509
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import rsa
        from cryptography.x509.oid import NameOID
    except ImportError:
        print("[TLS] Module 'cryptography' manquant -> mode ws:// uniquement.")
        return None

    primary_ip = local_ips[0]
    need_gen = not os.path.exists(CERT_FILE) or not os.path.exists(KEY_FILE)
    if not need_gen:
        try:
            with open(CERT_FILE, "rb") as f:
                existing_cert = x509.load_pem_x509_certificate(f.read())
            san_ext = existing_cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
            cert_ips = {str(ip) for ip in san_ext.get_values_for_type(x509.IPAddress)}
            if primary_ip not in cert_ips:
                need_gen = True
        except Exception:
            need_gen = True

    if need_gen:
        print(f"[TLS] Generation du certificat local pour {', '.join(local_ips)}...")
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        subject = issuer = x509.Name([
            x509.NameAttribute(NameOID.COMMON_NAME, f"ARC TBM850 Bridge ({primary_ip})"),
        ])
        san_entries = [
            x509.DNSName("localhost"),
            x509.IPAddress(ipaddress.ip_address("127.0.0.1")),
        ]
        for addr in local_ips:
            try:
                ip_obj = ipaddress.ip_address(addr)
                if str(ip_obj) != "127.0.0.1":
                    san_entries.append(x509.IPAddress(ip_obj))
            except ValueError:
                pass
        now = datetime.datetime.now(datetime.timezone.utc)
        cert = (
            x509.CertificateBuilder()
            .subject_name(subject)
            .issuer_name(issuer)
            .public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now - datetime.timedelta(days=1))
            .not_valid_after(now + datetime.timedelta(days=3650))
            .add_extension(x509.SubjectAlternativeName(san_entries), critical=False)
            .sign(key, hashes.SHA256())
        )
        with open(KEY_FILE, "wb") as f:
            f.write(key.private_bytes(
                encoding=serialization.Encoding.PEM,
                format=serialization.PrivateFormat.TraditionalOpenSSL,
                encryption_algorithm=serialization.NoEncryption(),
            ))
        with open(CERT_FILE, "wb") as f:
            f.write(cert.public_bytes(serialization.Encoding.PEM))
        with open(IP_FILE, "w", encoding="utf-8") as f:
            f.write(",".join(sorted(local_ips)))

    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(certfile=CERT_FILE, keyfile=KEY_FILE)
    return ctx

def ensure_firewall_rule():
    if os.name != "nt":
        return
    try:
        r = subprocess.run(
            ["netsh", "advfirewall", "firewall", "show", "rule", "name=ARC_TBM850_Bridge_8765"],
            capture_output=True, text=True, timeout=4
        )
        if r.returncode == 0:
            print("[Pare-feu] Regle ARC_TBM850_Bridge_8765 (TCP 8765) active.")
            return
        add = subprocess.run(
            [
                "netsh", "advfirewall", "firewall", "add", "rule",
                "name=ARC_TBM850_Bridge_8765", "dir=in", "action=allow",
                "protocol=TCP", f"localport={PORT}", "profile=any",
            ],
            capture_output=True, text=True, timeout=4
        )
        if add.returncode == 0:
            print(f"[Pare-feu] Port {PORT} ouvert automatiquement (Wi-Fi/LAN).")
        else:
            print(f"[Pare-feu] ATTENTION: port {PORT} peut etre bloque depuis la tablette.")
            print("           Lancez Lancer_Bridge_TBM850.bat ou autorisez python.exe (Reseau Prive + Public).")
    except Exception:
        pass

WEB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
STATIC_MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".txt": "text/plain; charset=utf-8",
    ".map": "application/json; charset=utf-8",
}

def has_local_web_app():
    return os.path.isfile(os.path.join(WEB_DIR, "index.html"))

def _resolve_web_file(clean_path):
    if not has_local_web_app():
        return None
    root_real = os.path.realpath(WEB_DIR)
    rel = unquote(str(clean_path or "/")).lstrip("/")
    if not rel:
        rel = "index.html"
    candidate = os.path.realpath(os.path.join(root_real, rel))
    if candidate != root_real and not candidate.startswith(root_real + os.sep):
        return None
    if os.path.isfile(candidate):
        return candidate
    if os.path.isdir(candidate):
        idx = os.path.join(candidate, "index.html")
        if os.path.isfile(idx):
            return idx
    if "." not in os.path.basename(rel):
        idx = os.path.join(root_real, "index.html")
        if os.path.isfile(idx):
            return idx
    return None

def make_http_handler():
    def _is_ws_upgrade(headers):
        try:
            return "websocket" in str(headers.get("Upgrade", "")).lower()
        except Exception:
            return False

    def _build_response_parts(path):
        clean_path = str(path or "/").split("?")[0]
        if clean_path in ("/status", "/ping"):
            body = json.dumps({
                "ok": True,
                "version": BRIDGE_VERSION,
                "localWebApp": has_local_web_app(),
                "wasmReady": bool(bridge.mf_ready),
                "mfPongOk": bool(bridge.mf_pong_ok),
                "lvarsActive": bool(bridge.lvars_ready),
                "lvarsCount": bridge.lvar_received_count(),
                "fastActive": bool(bridge.fast_active),
                "clients": len(clients),
            }).encode("utf-8")
            ctype = "application/json; charset=utf-8"
            cache_ctl = "no-store"
            status_code = 200
            reason = "OK"
        elif has_local_web_app():
            file_path = _resolve_web_file(clean_path)
            if file_path is None:
                body = b"Not Found"
                ctype = "text/plain; charset=utf-8"
                cache_ctl = "no-store"
                status_code = 404
                reason = "Not Found"
            else:
                with open(file_path, "rb") as f:
                    body = f.read()
                ext = os.path.splitext(file_path)[1].lower()
                ctype = STATIC_MIME_TYPES.get(ext) or mimetypes.guess_type(file_path)[0] or "application/octet-stream"
                base = os.path.basename(file_path).lower()
                if base in ("index.html", "sw.js", "manifest.webmanifest", "register-sw.js"):
                    cache_ctl = "no-store"
                elif "/assets/" in clean_path:
                    cache_ctl = "public, max-age=3600"
                else:
                    cache_ctl = "no-cache"
                status_code = 200
                reason = "OK"
        else:
            body = CERT_OK_HTML
            ctype = "text/html; charset=utf-8"
            cache_ctl = "no-store"
            status_code = 200
            reason = "OK"
        headers = [
            ("Content-Type", ctype),
            ("Content-Length", str(len(body))),
            ("Access-Control-Allow-Origin", "*"),
            ("Cache-Control", cache_ctl),
            ("Connection", "close"),
        ]
        return status_code, reason, headers, body

    try:
        from websockets.http11 import Response
        from websockets.datastructures import Headers
        def process_request_v14(connection, request):
            if _is_ws_upgrade(request.headers):
                return None
            clean_path = str(request.path or "/").split("?")[0]
            if not clean_path.startswith("/assets/"):
                peer = getattr(connection, "remote_address", ("?",))[0]
                print(f"[HTTP] {peer} -> {request.path}")
            status_code, reason, headers, body = _build_response_parts(request.path)
            return Response(status_code, reason, Headers(headers), body)
        return process_request_v14
    except Exception:
        import http
        def process_request_legacy(path, request_headers):
            if _is_ws_upgrade(request_headers):
                return None
            clean_path = str(path or "/").split("?")[0]
            if not clean_path.startswith("/assets/"):
                print(f"[HTTP] {path}")
            status_code, _reason, headers, body = _build_response_parts(path)
            http_status = http.HTTPStatus.OK if status_code == 200 else http.HTTPStatus.NOT_FOUND
            return (http_status, headers, body)
        return process_request_legacy

class TBM850Bridge:
    def __init__(self):
        self.sm = None
        self.aq = None
        self.ae = None
        self.mf_ready = False
        self.mf_base_cmd_id = 10
        self.mf_client_cmd_id = 11
        self.mf_def_id = 100
        self.use_client_channel = False
        self.bad_vars = {}  # name -> retry_after timestamp
        self.fail_counts = {}
        self.ev_cache = {}
        self.last_vals = {}
        # Etat bidirectionnel MobiFlight WASM (Sim -> Tablette pour les L: custom Black Square)
        self.lvars_ready = False
        self.lvar_lock = threading.Lock()
        self.lvar_values = {}  # name -> float
        self.lvar_grace = {}   # name -> expiry timestamp (anti-flicker apres clic tablette)
        self.lvar_bad_count = 0
        self.lvar_quarantine = set()  # LVars isolees individuellement si hors bornes
        self.lvar_severe_quarantine = set()  # Ecarts massifs (vrai decalage offset WASM)
        self.lvar_corrupted = False
        self.lvar_rx_frames = 0
        self.lvar_last_rx_at = 0.0
        self.mf_client_confirmed = False
        self.mf_pong_ok = False
        self.mf_write_queue = queue.Queue()
        self.mf_reader_active = False
        self.mf_pong_event = threading.Event()
        self.mf_write_confirmed_event = threading.Event()
        self.mf_read_confirmed_event = threading.Event()
        self.lvar_resp_event = threading.Event()
        # Cache ultra-rapide SimConnect groupe (FLOAT64)
        self.fast_lock = threading.Lock()
        self.fast_vals = {}
        self.fast_active = False
        self.last_gps_drives_nav1 = None
        self.last_nav_selected = None
        self.last_efis_state = None
        self.last_flaps_pos = None
        self.last_baro_std = None
        self.engine_lvar_logged = False
        self.sys_lvar_logged = False
        self.switch_lvar_logged = False
        # Chronometre ETM synchronise (suivi des H-Events Etm_ClockStart/Stop/Reset)
        self.etm_clock_lock = threading.Lock()
        self.etm_clock_running = False
        self.etm_clock_base_sec = 0.0
        self.etm_clock_started_at = None
        # Chronometre LC-2 synchronise (suivi des commandes L:var_yokeTimerMode_L / ChronoMode / ChronoDateTimer)
        self.lc2_clock_lock = threading.Lock()
        self.lc2_clock_running = False
        self.lc2_clock_base_sec = 0.0
        self.lc2_clock_started_at = None
        self.lc2_mode = "CLOCK"
        self.lc2_show_date = False

    def _get_etm_clock_state(self):
        with self.etm_clock_lock:
            elapsed = self.etm_clock_base_sec
            if self.etm_clock_running and self.etm_clock_started_at is not None:
                elapsed += max(0.0, time.monotonic() - self.etm_clock_started_at)
            return self.etm_clock_running, round(elapsed, 1)

    def _get_lc2_clock_state(self):
        with self.lc2_clock_lock:
            elapsed = self.lc2_clock_base_sec
            if self.lc2_clock_running and self.lc2_clock_started_at is not None:
                elapsed += max(0.0, time.monotonic() - self.lc2_clock_started_at)
            return self.lc2_clock_running, round(elapsed, 1), self.lc2_mode, self.lc2_show_date

    def lvar_received_count(self):
        with self.lvar_lock:
            return len(self.lvar_values)

    def lvar_keys(self):
        with self.lvar_lock:
            return list(self.lvar_values.keys())

    def _has_lvar(self, name):
        with self.lvar_lock:
            return name in self.lvar_values

    def _lvar(self, name, default=0.0):
        with self.lvar_lock:
            return self.lvar_values.get(name, default)

    def connect_sim(self):
        while True:
            try:
                print("[SimConnect] Connexion a MSFS 2024 (Black Square TBM 850)...")
                self.sm = SimConnect()
                self.aq = AircraftRequests(self.sm, _time=25, _attemps=1)
                self.ae = AircraftEvents(self.sm)
                self._setup_mobiflight_wasm()
                print("[SimConnect] Connecte a MSFS 2024 !")
                return
            except Exception as e:
                print(f"[SimConnect] En attente ({e})... nouvelle tentative dans 3s")
                time.sleep(3)

    def _setup_mobiflight_wasm(self):
        try:
            dll = self.sm.dll
            hSim = self.sm.hSimConnect

            # Signatures ctypes strictes (INDISPENSABLE en Python 64-bit Windows !)
            dll.MapClientDataNameToID.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_uint32]
            dll.MapClientDataNameToID.restype = ctypes.c_long
            dll.AddToClientDataDefinition.argtypes = [
                ctypes.c_void_p, ctypes.c_uint32, ctypes.c_uint32,
                ctypes.c_uint32, ctypes.c_float, ctypes.c_uint32,
            ]
            dll.AddToClientDataDefinition.restype = ctypes.c_long
            dll.SetClientData.argtypes = [
                ctypes.c_void_p, ctypes.c_uint32, ctypes.c_uint32,
                ctypes.c_uint32, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_void_p,
            ]
            dll.SetClientData.restype = ctypes.c_long

            hr1 = dll.MapClientDataNameToID(hSim, b"MobiFlight.Command", self.mf_base_cmd_id)
            hr2 = dll.AddToClientDataDefinition(hSim, self.mf_def_id, 0, MF_CMD_SIZE, 0.0, SIMCONNECT_UNUSED)
            if hr1 != 0 or hr2 != 0:
                self.mf_ready = False
                print(f"[WASM] Echec init canal MobiFlight (hr={hr1:#x}/{hr2:#x})")
                return

            # Pre-mappe le canal client dedie (active uniquement apres confirmation .Finished sur MobiFlight.Response)
            dll.MapClientDataNameToID(hSim, f"{MF_CLIENT_NAME}.Command".encode("utf-8"), self.mf_client_cmd_id)
            self.use_client_channel = False
            self.mf_ready = True
            print("[WASM] Canal MobiFlight.Command pret (test MF.Ping + confirmation ARCTBM850 en cours...)")
        except Exception as e:
            self.mf_ready = False
            print(f"[WASM] Canal indisponible ({e}) - K-Events uniquement")

    def _send_raw_mf(self, client_data_id, cmd_str):
        payload = cmd_str.encode("utf-8")[: MF_CMD_SIZE - 1] + b"\\x00"
        buf = ctypes.create_string_buffer(payload, MF_CMD_SIZE)
        return self.sm.dll.SetClientData(
            self.sm.hSimConnect,
            client_data_id,
            self.mf_def_id,
            0,
            0,
            MF_CMD_SIZE,
            buf,
        )

    def _send_mf_rpn(self, rpn_expr):
        if not self.mf_ready:
            return False
        # Normalise les H-Events nus "(>H:Nom)" en "1 (>H:Nom)" (fiable MSFS 2020 & 2024)
        expr = re.sub(r"(?<!\\d\\s)\\(>H:([A-Za-z0-9_]+)\\)", r"1 (>H:\\1)", rpn_expr.strip())
        cmd = f"MF.SimVars.Set.{expr}"
        if self.mf_reader_active:
            self.mf_write_queue.put((cmd, expr))
            return True
        use_dedicated = self.use_client_channel and self.mf_client_confirmed
        target = self.mf_client_cmd_id if use_dedicated else self.mf_base_cmd_id
        chan_label = f"{MF_CLIENT_NAME}.Command" if use_dedicated else "MobiFlight.Command"
        hr = self._send_raw_mf(target, cmd)
        if hr != 0 and use_dedicated:
            chan_label = "MobiFlight.Command"
            hr = self._send_raw_mf(self.mf_base_cmd_id, cmd)
        if hr == 0:
            print(f"[WASM OK -> {chan_label}] {expr}")
            return True
        print(f"[WASM ERR {hr:#x}] {expr}")
        return False

    def _resolve_sc_fn(self, dll, short_name):
        for candidate in (short_name, f"SimConnect_{short_name}"):
            fn = getattr(dll, candidate, None)
            if fn is not None:
                return fn
        inner = getattr(dll, "_dll", None)
        if inner is not None:
            for candidate in (f"SimConnect_{short_name}", short_name):
                fn = getattr(inner, candidate, None)
                if fn is not None:
                    return fn
        return None

    def start_fast_reader(self):
        threading.Thread(target=self._fast_reader_loop, daemon=True).start()

    def _fast_reader_loop(self):
        """Lit toutes les SimVars natives en 1 seul paquet SimConnect FLOAT64 (~20-30 Hz, <0.1 ms)."""
        try:
            dll = self.sm.dll
            fn_open = self._resolve_sc_fn(dll, "Open")
            fn_add = self._resolve_sc_fn(dll, "AddToDataDefinition")
            fn_req = self._resolve_sc_fn(dll, "RequestDataOnSimObject")
            fn_dispatch = self._resolve_sc_fn(dll, "GetNextDispatch")
            fn_last_id = self._resolve_sc_fn(dll, "GetLastSentPacketID")
            if not all((fn_open, fn_add, fn_req, fn_dispatch)):
                print("[FAST] Fonctions SimConnect indisponibles -> fallback AircraftRequests.")
                return

            fn_open.argtypes = [
                ctypes.POINTER(ctypes.c_void_p), ctypes.c_char_p,
                ctypes.c_void_p, ctypes.c_uint32, ctypes.c_void_p, ctypes.c_uint32,
            ]
            fn_open.restype = ctypes.c_long
            fn_add.argtypes = [
                ctypes.c_void_p, ctypes.c_uint32, ctypes.c_char_p,
                ctypes.c_char_p, ctypes.c_uint32, ctypes.c_float, ctypes.c_uint32,
            ]
            fn_add.restype = ctypes.c_long
            fn_req.argtypes = [
                ctypes.c_void_p, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_uint32,
                ctypes.c_uint32, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_uint32,
            ]
            fn_req.restype = ctypes.c_long
            fn_dispatch.argtypes = [
                ctypes.c_void_p, ctypes.POINTER(ctypes.c_void_p), ctypes.POINTER(ctypes.c_uint32),
            ]
            fn_dispatch.restype = ctypes.c_long
            if fn_last_id:
                fn_last_id.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_uint32)]
                fn_last_id.restype = ctypes.c_long

            h_fast = ctypes.c_void_p()
            hr = fn_open(ctypes.byref(h_fast), b"ARCTBM850_FAST", None, 0, None, 0)
            if hr != 0 or not h_fast.value:
                print(f"[FAST] Echec SimConnect_Open rapide (hr={hr:#x}) -> fallback.")
                return

            send_labels = {}
            def record_send(label):
                if not fn_last_id:
                    return
                sid = ctypes.c_uint32(0)
                if fn_last_id(h_fast, ctypes.byref(sid)) == 0 and sid.value:
                    send_labels[sid.value] = label

            for aq_key, sc_name, sc_unit in FAST_VARS:
                hr_a = fn_add(
                    h_fast, FAST_DEF_ID,
                    sc_name.encode("utf-8"), sc_unit.encode("utf-8"),
                    SIMCONNECT_DATATYPE_FLOAT64, 0.0, SIMCONNECT_UNUSED,
                )
                record_send(f"AddFast:{sc_name} [{sc_unit}]")
                if hr_a != 0:
                    print(f"[FAST] Echec AddToDataDefinition {sc_name} (hr={hr_a:#x})")
                    return

            expected_count = len(FAST_VARS)
            expected_bytes = 40 + expected_count * 8
            unpack_fmt = f"<{expected_count}d"
            hr_r = fn_req(
                h_fast, FAST_REQ_ID, FAST_DEF_ID, SIMCONNECT_OBJECT_ID_USER,
                SIMCONNECT_PERIOD_VISUAL_FRAME, SIMCONNECT_DATA_REQUEST_FLAG_DEFAULT,
                0, 1, 0,
            )
            record_send("RequestDataOnSimObject:FAST")
            if hr_r != 0:
                print(f"[FAST] Echec RequestDataOnSimObject (hr={hr_r:#x})")
                return

            print(f"[FAST OK] Lecture groupee SimConnect active ({expected_count} SimVars natives, 1 frame/cycle)")
            pp_data = ctypes.c_void_p()
            cb_data = ctypes.c_uint32(0)
            bad_size_warned = False
            while True:
                got = 0
                while got < 16:
                    rc = fn_dispatch(h_fast, ctypes.byref(pp_data), ctypes.byref(cb_data))
                    if rc != 0 or not pp_data.value or cb_data.value < 12:
                        break
                    got += 1
                    raw = ctypes.string_at(pp_data.value, cb_data.value)
                    dw_id = struct.unpack_from("<I", raw, 8)[0]
                    if dw_id == SIMCONNECT_RECV_ID_EXCEPTION and len(raw) >= 24:
                        dw_exc, dw_send_id, dw_index = struct.unpack_from("<III", raw, 12)
                        exc_name = SC_EXCEPTION_NAMES.get(dw_exc, f"EXC_{dw_exc}")
                        ctx = send_labels.get(dw_send_id, "")
                        ctx_txt = f" ({ctx})" if ctx else ""
                        print(f"[SC EXC FAST] {exc_name} (code={dw_exc}, sendID={dw_send_id}, idx={dw_index}){ctx_txt}")
                    elif dw_id == SIMCONNECT_RECV_ID_SIMOBJECT_DATA and len(raw) >= 40:
                        req_id = struct.unpack_from("<I", raw, 12)[0]
                        if req_id != FAST_REQ_ID:
                            continue
                        if len(raw) < expected_bytes:
                            if not bad_size_warned:
                                bad_size_warned = True
                                print(f"[FAST ERR] Taille paquet inattendue ({len(raw)} < {expected_bytes}) -> fallback.")
                            continue
                        vals = struct.unpack_from(unpack_fmt, raw, 40)
                        updates = {}
                        for idx, (aq_key, _, _) in enumerate(FAST_VARS):
                            v = vals[idx]
                            if math.isfinite(v):
                                updates[aq_key] = v
                        with self.fast_lock:
                            self.fast_vals.update(updates)
                        if not self.fast_active:
                            self.fast_active = True
                            print("[FAST] Premier paquet SimConnect rapide recu !", flush=True)
                            ias_s = updates.get("AIRSPEED_INDICATED", 0)
                            alt_s = updates.get("INDICATED_ALTITUDE", 0)
                            hdg_s = round(updates.get("HEADING_INDICATOR", 0) * 57.2958) % 360
                            tq_s = updates.get("TURB_ENG_MAX_TORQUE_PERCENT:1", 0)
                            itt_r = updates.get("TURB_ENG_ITT:1", 527.67)
                            itt_s = round((itt_r - 491.67) * 5.0 / 9.0) if itt_r > 350 else round(itt_r)
                            ng_s = updates.get("TURB_ENG_N1:1", 0)
                            bus_s = updates.get("ELECTRICAL_MAIN_BUS_VOLTAGE", 0)
                            flp_s = updates.get("FLAPS_HANDLE_INDEX", 0)
                            c40_s = updates.get("CIRCUIT_SWITCH_ON:40", 0)
                            xp_s = updates.get("TRANSPONDER_STATE:1", 0)
                            print(f"[FAST SAMPLE] IAS={ias_s:.1f}kt ALT={alt_s:.0f}ft HDG={hdg_s:03d} TQ={tq_s:.1f}% ITT={itt_s}C NG={ng_s:.1f}% BUS={bus_s:.1f}V FLP={flp_s:.1f} C40={c40_s:.0f} XP={xp_s:.0f}", flush=True)
                time.sleep(0.005)
        except Exception as e:
            self.fast_active = False
            print(f"[FAST ERR] Lecteur rapide arrete ({e}) -> fallback AircraftRequests.")

    def start_lvar_reader(self):
        if not self.mf_ready:
            return
        threading.Thread(target=self._lvar_reader_loop, daemon=True).start()

    def _lvar_reader_loop(self):
        """Lit les LVars Black Square & envoie les commandes WASM sur un handle dedie (exceptions tracees)."""
        try:
            dll = self.sm.dll
            fn_open = self._resolve_sc_fn(dll, "Open")
            fn_map = self._resolve_sc_fn(dll, "MapClientDataNameToID")
            fn_add_def = self._resolve_sc_fn(dll, "AddToClientDataDefinition")
            fn_set_cd = self._resolve_sc_fn(dll, "SetClientData")
            fn_req_cd = self._resolve_sc_fn(dll, "RequestClientData")
            fn_dispatch = self._resolve_sc_fn(dll, "GetNextDispatch")
            fn_last_id = self._resolve_sc_fn(dll, "GetLastSentPacketID")
            if not all((fn_open, fn_map, fn_add_def, fn_set_cd, fn_req_cd, fn_dispatch)):
                print("[LVARS] Fonctions SimConnect indisponibles pour lecture LVars bidirectionnelle.")
                return

            fn_open.argtypes = [
                ctypes.POINTER(ctypes.c_void_p), ctypes.c_char_p,
                ctypes.c_void_p, ctypes.c_uint32, ctypes.c_void_p, ctypes.c_uint32,
            ]
            fn_open.restype = ctypes.c_long
            fn_map.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_uint32]
            fn_map.restype = ctypes.c_long
            fn_add_def.argtypes = [
                ctypes.c_void_p, ctypes.c_uint32, ctypes.c_uint32,
                ctypes.c_uint32, ctypes.c_float, ctypes.c_uint32,
            ]
            fn_add_def.restype = ctypes.c_long
            fn_set_cd.argtypes = [
                ctypes.c_void_p, ctypes.c_uint32, ctypes.c_uint32,
                ctypes.c_uint32, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_void_p,
            ]
            fn_set_cd.restype = ctypes.c_long
            fn_req_cd.argtypes = [
                ctypes.c_void_p, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_uint32,
                ctypes.c_uint32, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_uint32,
            ]
            fn_req_cd.restype = ctypes.c_long
            fn_dispatch.argtypes = [
                ctypes.c_void_p, ctypes.POINTER(ctypes.c_void_p), ctypes.POINTER(ctypes.c_uint32),
            ]
            fn_dispatch.restype = ctypes.c_long
            if fn_last_id:
                fn_last_id.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_uint32)]
                fn_last_id.restype = ctypes.c_long

            h_read = ctypes.c_void_p()
            hr = fn_open(ctypes.byref(h_read), b"ARCTBM850_LVARS", None, 0, None, 0)
            if hr != 0 or not h_read.value:
                print(f"[LVARS] Echec SimConnect_Open dedie (hr={hr:#x})")
                return

            send_labels = {}
            def record_send(label):
                if not fn_last_id:
                    return
                sid = ctypes.c_uint32(0)
                if fn_last_id(h_read, ctypes.byref(sid)) == 0 and sid.value:
                    send_labels[sid.value] = label
                    if len(send_labels) > 400:
                        for old_k in list(send_labels.keys())[:100]:
                            send_labels.pop(old_k, None)

            BASE_CMD_ID = 50
            W_CMD_ID = 51
            R_CMD_ID = 52
            R_LVARS_ID = 53
            R_RESP_ID = 54
            BASE_RESP_ID = 55
            W_RESP_ID = 56
            CMD_DEF_ID = 500
            RESP_DEF_ID = 501

            fn_map(h_read, b"MobiFlight.Command", BASE_CMD_ID)
            record_send("Map:MobiFlight.Command")
            fn_map(h_read, b"MobiFlight.Response", BASE_RESP_ID)
            record_send("Map:MobiFlight.Response")
            fn_add_def(h_read, CMD_DEF_ID, 0, MF_CMD_SIZE, 0.0, SIMCONNECT_UNUSED)
            record_send("AddDef:CMD")
            fn_add_def(h_read, RESP_DEF_ID, 0, MF_CMD_SIZE, 0.0, SIMCONNECT_UNUSED)
            record_send("AddDef:RESP")
            fn_req_cd(
                h_read, BASE_RESP_ID, MF_RESP_REQ_ID, RESP_DEF_ID,
                SIMCONNECT_CLIENT_DATA_PERIOD_ON_SET, SIMCONNECT_CLIENT_DATA_FLAG_DEFAULT,
                0, 0, 0,
            )
            record_send("Req:MobiFlight.Response")

            def send_cmd(cd_id, text, label=None):
                payload = text.encode("utf-8")[: MF_CMD_SIZE - 1] + b"\\x00"
                buf = ctypes.create_string_buffer(payload, MF_CMD_SIZE)
                res = fn_set_cd(h_read, cd_id, CMD_DEF_ID, 0, 0, MF_CMD_SIZE, buf)
                record_send(label or f"SetCD:{text[:48]}")
                return res

            def pump_once():
                pp_data = ctypes.c_void_p()
                cb_data = ctypes.c_uint32(0)
                count = 0
                while count < 64:
                    rc = fn_dispatch(h_read, ctypes.byref(pp_data), ctypes.byref(cb_data))
                    if rc != 0 or not pp_data.value or cb_data.value < 12:
                        break
                    count += 1
                    raw = ctypes.string_at(pp_data.value, cb_data.value)
                    dw_id = struct.unpack_from("<I", raw, 8)[0]
                    if dw_id == SIMCONNECT_RECV_ID_EXCEPTION and len(raw) >= 24:
                        dw_exc, dw_send_id, dw_index = struct.unpack_from("<III", raw, 12)
                        exc_name = SC_EXCEPTION_NAMES.get(dw_exc, f"EXC_{dw_exc}")
                        ctx = send_labels.get(dw_send_id, "")
                        ctx_txt = f" ({ctx})" if ctx else ""
                        print(f"[SC EXC] {exc_name} (code={dw_exc}, sendID={dw_send_id}, idx={dw_index}){ctx_txt}")
                    elif dw_id == SIMCONNECT_RECV_ID_CLIENT_DATA and len(raw) >= 40:
                        req_id = struct.unpack_from("<I", raw, 12)[0]
                        if req_id == MF_RESP_REQ_ID and len(raw) >= 44:
                            txt = raw[40:].split(b"\\x00", 1)[0].decode("utf-8", errors="ignore").strip()
                            if txt:
                                print(f"[WASM MF] {txt}")
                                if "MF.Pong" in txt:
                                    self.mf_pong_ok = True
                                    self.mf_pong_event.set()
                                if f"MF.Clients.Add.{MF_CLIENT_NAME}.Finished" in txt:
                                    self.mf_client_confirmed = True
                                    self.use_client_channel = True
                                    self.mf_write_confirmed_event.set()
                                if f"MF.Clients.Add.{MF_READ_CLIENT_NAME}.Finished" in txt:
                                    self.mf_read_confirmed_event.set()
                        elif req_id == WRITE_RESP_REQ_ID and len(raw) >= 44:
                            txt = raw[40:].split(b"\\x00", 1)[0].decode("utf-8", errors="ignore").strip()
                            if txt:
                                print(f"[WASM CMD RESP] {txt}")
                        elif req_id == RESP_REQ_ID:
                            if len(raw) >= 44:
                                txt = raw[40:].split(b"\\x00", 1)[0].decode("utf-8", errors="ignore").strip()
                                if txt and ("ERR" in txt.upper() or "FAIL" in txt.upper() or "UNKNOWN" in txt.upper()):
                                    print(f"[LVARS RESP] {txt}")
                            self.lvar_resp_event.set()
                        elif req_id == LVAR_BLOCK_REQ_ID and len(raw) >= 44:
                            if self.lvar_corrupted:
                                continue
                            self.lvar_rx_frames += 1
                            self.lvar_last_rx_at = time.monotonic()
                            slot_count = min(len(LVAR_WATCHLIST), (len(raw) - 40) // 4)
                            vals = struct.unpack_from(f"<{slot_count}f", raw, 40)
                            now = time.monotonic()
                            for idx, val in enumerate(vals):
                                if not math.isfinite(val):
                                    continue
                                name = LVAR_WATCHLIST[idx]
                                min_allowed = LVAR_MIN_VAL.get(name, 0.0)
                                max_allowed = LVAR_MAX_VAL.get(name)
                                if max_allowed is not None and (val < min_allowed - 0.15 or val > max_allowed + 0.15):
                                    if name not in self.lvar_quarantine:
                                        self.lvar_quarantine.add(name)
                                        self.lvar_bad_count = len(self.lvar_quarantine)
                                        print(f"[LVAR SANITY] {name}={val:g} hors bornes [{min_allowed:g}..{max_allowed}] (LVar isolee, {self.lvar_bad_count} au total)", flush=True)
                                        with self.lvar_lock:
                                            self.lvar_values.pop(name, None)
                                    severe_min = min_allowed - max(50.0, abs(min_allowed) * 2.0)
                                    severe_max = max_allowed + max(500.0, abs(max_allowed) * 3.0)
                                    if val < severe_min or val > severe_max:
                                        self.lvar_severe_quarantine.add(name)
                                    if len(self.lvar_severe_quarantine) >= 4 and not self.lvar_corrupted:
                                        self.lvar_corrupted = True
                                        self.lvars_ready = False
                                        with self.lvar_lock:
                                            self.lvar_values.clear()
                                        bad_list = ", ".join(sorted(self.lvar_severe_quarantine)[:8])
                                        print(f"[LVARS SECURITE] Decalage memoire WASM confirme ({bad_list}) -> lecture LVars coupee (commandes & PFD/moteur natifs maintenus) !", flush=True)
                                        break
                                    continue
                                if name in self.lvar_quarantine:
                                    self.lvar_quarantine.discard(name)
                                    self.lvar_severe_quarantine.discard(name)
                                with self.lvar_lock:
                                    if now < self.lvar_grace.get(name, 0):
                                        continue
                                    prev = self.lvar_values.get(name)
                                    self.lvar_values[name] = val
                                if name in LOGGED_LVARS and (prev is None or abs(prev - val) > 0.01):
                                    print(f"[LVAR] {name} = {val:g}", flush=True)

            # 0) Test sante MobiFlight WASM : MF.Ping -> MF.Pong
            self.mf_pong_event.clear()
            send_cmd(BASE_CMD_ID, "MF.Ping", "MF.Ping")
            p_end = time.monotonic() + 2.0
            while time.monotonic() < p_end and not self.mf_pong_event.is_set():
                pump_once()
                time.sleep(0.02)
            if self.mf_pong_ok:
                print("[WASM OK] Module MobiFlight WASM actif (MF.Pong recu) !")
            else:
                print("[WASM ALERTE] Aucune reponse MF.Pong de MobiFlight.Response !")
                print("              Verifiez dans MSFS 2024 -> Ma Bibliotheque que 'mobiflight-event-module' est INSTALLE et ACTIVE.")

            # 1) Confirme d'abord le client d'ecriture ARCTBM850 via MobiFlight.Response
            self.mf_write_confirmed_event.clear()
            send_cmd(BASE_CMD_ID, f"MF.Clients.Add.{MF_CLIENT_NAME}", f"Clients.Add:{MF_CLIENT_NAME}")
            w_end = time.monotonic() + 2.5
            while time.monotonic() < w_end and not self.mf_write_confirmed_event.is_set():
                pump_once()
                time.sleep(0.02)
            w_mapped = False
            if self.mf_client_confirmed:
                print(f"[WASM] Client {MF_CLIENT_NAME}.Command CONFIRME par MobiFlight !")
                if fn_map(h_read, f"{MF_CLIENT_NAME}.Command".encode("utf-8"), W_CMD_ID) == 0:
                    w_mapped = True
                    record_send(f"Map:{MF_CLIENT_NAME}.Command")
                if fn_map(h_read, f"{MF_CLIENT_NAME}.Response".encode("utf-8"), W_RESP_ID) == 0:
                    record_send(f"Map:{MF_CLIENT_NAME}.Response")
                    fn_req_cd(
                        h_read, W_RESP_ID, WRITE_RESP_REQ_ID, RESP_DEF_ID,
                        SIMCONNECT_CLIENT_DATA_PERIOD_ON_SET, SIMCONNECT_CLIENT_DATA_FLAG_DEFAULT,
                        0, 0, 0,
                    )
                    record_send(f"Req:{MF_CLIENT_NAME}.Response")
            else:
                print(f"[WASM] {MF_CLIENT_NAME}.Finished non recu -> envoi direct sur MobiFlight.Command")

            # Active l'envoi unifie sur h_read (toutes les exceptions SimConnect seront affichees !)
            self.mf_reader_active = True

            # 2) Enregistre et confirme le client dedie de lecture ARCTBM850R
            self.mf_read_confirmed_event.clear()
            send_cmd(BASE_CMD_ID, f"MF.Clients.Add.{MF_READ_CLIENT_NAME}", f"Clients.Add:{MF_READ_CLIENT_NAME}")
            r_end = time.monotonic() + 3.0
            while time.monotonic() < r_end and not self.mf_read_confirmed_event.is_set():
                pump_once()
                time.sleep(0.02)
            if not self.mf_read_confirmed_event.is_set():
                print(f"[LVARS] {MF_READ_CLIENT_NAME}.Finished non recu - tentative de mappage direct.")

            fn_map(h_read, f"{MF_READ_CLIENT_NAME}.Command".encode("utf-8"), R_CMD_ID)
            record_send(f"Map:{MF_READ_CLIENT_NAME}.Command")
            fn_map(h_read, f"{MF_READ_CLIENT_NAME}.LVars".encode("utf-8"), R_LVARS_ID)
            record_send(f"Map:{MF_READ_CLIENT_NAME}.LVars")
            if fn_map(h_read, f"{MF_READ_CLIENT_NAME}.Response".encode("utf-8"), R_RESP_ID) == 0:
                record_send(f"Map:{MF_READ_CLIENT_NAME}.Response")
                fn_req_cd(
                    h_read, R_RESP_ID, RESP_REQ_ID, RESP_DEF_ID,
                    SIMCONNECT_CLIENT_DATA_PERIOD_ON_SET, SIMCONNECT_CLIENT_DATA_FLAG_DEFAULT,
                    0, 0, 0,
                )
                record_send(f"Req:{MF_READ_CLIENT_NAME}.Response")

            last_write_ts = [0.0]

            def drain_mf_writes():
                # Respecte un delai minimal de 80 ms entre 2 commandes WASM pour que MSFS ait le temps
                # de lire et executer chaque commande avant toute reecriture du buffer 1024 octets.
                if self.mf_write_queue.empty():
                    return
                now_w = time.monotonic()
                if now_w - last_write_ts[0] < 0.05:
                    return
                try:
                    cmd, expr = self.mf_write_queue.get_nowait()
                except queue.Empty:
                    return
                use_ded = self.mf_client_confirmed and w_mapped
                target = W_CMD_ID if use_ded else BASE_CMD_ID
                chan = f"{MF_CLIENT_NAME}.Command" if use_ded else "MobiFlight.Command"
                res = send_cmd(target, cmd, f"Write:{expr}")
                if res != 0 and use_ded:
                    chan = "MobiFlight.Command"
                    res = send_cmd(BASE_CMD_ID, cmd, f"WriteFallback:{expr}")
                last_write_ts[0] = time.monotonic()
                if res == 0:
                    warn = "" if self.mf_pong_ok else " (sans MF.Pong!)"
                    print(f"[WASM OK -> {chan}]{warn} {expr}")
                else:
                    print(f"[WASM ERR {res:#x} -> {chan}] {expr}")

            cd_defs_registered = [False]
            block_bytes = len(LVAR_WATCHLIST) * 4

            def register_all_lvars(is_retry=False):
                self.lvar_bad_count = 0
                self.lvar_quarantine.clear()
                self.lvar_severe_quarantine.clear()
                self.lvar_corrupted = False
                self.engine_lvar_logged = False
                self.sys_lvar_logged = False
                self.switch_lvar_logged = False
                with self.lvar_lock:
                    self.lvar_values.clear()
                self.lvar_resp_event.clear()
                send_cmd(R_CMD_ID, "MF.SimVars.Clear", "SimVars.Clear")
                deadline = time.monotonic() + (1.20 if is_retry else 0.80)
                while time.monotonic() < deadline and not self.lvar_resp_event.is_set():
                    pump_once()
                    time.sleep(0.01)
                if is_retry:
                    drain_end = time.monotonic() + 0.25
                    while time.monotonic() < drain_end:
                        pump_once()
                        time.sleep(0.01)

                for name in LVAR_WATCHLIST:
                    self.lvar_resp_event.clear()
                    unit = LVAR_UNITS.get(name, "number")
                    send_cmd(R_CMD_ID, f"MF.SimVars.Add.(L:{name}, {unit})", f"AddLVar:{name}")
                    step_end = time.monotonic() + 0.10
                    while time.monotonic() < step_end:
                        pump_once()
                        if self.lvar_resp_event.is_set():
                            break
                        time.sleep(0.005)

                # Laisse MobiFlight peupler le buffer avant la premiere lecture atomique du bloc complet
                settle_end = time.monotonic() + 0.30
                while time.monotonic() < settle_end:
                    pump_once()
                    time.sleep(0.01)

                # 1 seule definition + 1 seule requete atomique VISUAL_FRAME (interval=2 => ~15-30 Hz, jamais figee !)
                if not cd_defs_registered[0]:
                    fn_add_def(h_read, LVAR_BLOCK_DEF_ID, 0, block_bytes, 0.0, SIMCONNECT_UNUSED)
                    record_send("AddDef:LVAR_BLOCK")
                    fn_req_cd(
                        h_read, R_LVARS_ID, LVAR_BLOCK_REQ_ID, LVAR_BLOCK_DEF_ID,
                        SIMCONNECT_CLIENT_DATA_PERIOD_VISUAL_FRAME, SIMCONNECT_CLIENT_DATA_FLAG_DEFAULT,
                        0, 2, 0,
                    )
                    record_send("Req:LVAR_BLOCK")
                    cd_defs_registered[0] = True

            register_all_lvars(is_retry=False)
            if not self.lvar_corrupted:
                self.lvars_ready = True
                print(f"[LVARS OK] Synchro Sim -> Tablette active ({len(LVAR_WATCHLIST)} LVars, bloc atomique {block_bytes}o VISUAL_FRAME)", flush=True)

            # Bilan apres reception initiale + 1 retry si 0 LVar recue (pont lance avant chargement avion)
            summary_at = time.monotonic() + 2.0
            summary_done = False
            retried = False
            while True:
                drain_mf_writes()
                pump_once()
                if not summary_done and time.monotonic() >= summary_at:
                    cnt = self.lvar_received_count()
                    if cnt == 0 and not retried and not self.lvar_corrupted:
                        retried = True
                        print("[LVARS] 0 LVar recue apres 2s -> nouvelle tentative d'enregistrement...")
                        register_all_lvars(is_retry=True)
                        summary_at = time.monotonic() + 2.5
                    else:
                        summary_done = True
                        got = set(self.lvar_keys())
                        missing = [n for n in LVAR_WATCHLIST if n not in got]
                        print(f"[LVARS BILAN] Recues: {cnt}/{len(LVAR_WATCHLIST)} (MF.Pong={'OUI' if self.mf_pong_ok else 'NON'})")
                        if self.lvar_quarantine:
                            print(f"[LVARS ISOLEES] {', '.join(sorted(self.lvar_quarantine))}")
                        if missing:
                            print(f"[LVARS MANQUANTES] {', '.join(missing[:12])}{' ...' if len(missing) > 12 else ''}")
                        parts = []
                        for k in KEY_SUMMARY_LVARS:
                            if self._has_lvar(k):
                                parts.append(f"{k}={self._lvar(k):g}")
                            else:
                                parts.append(f"{k}=N/D")
                        print(f"[LVARS VALEURS] {' | '.join(parts)}")
                time.sleep(0.01)
        except Exception as e:
            self.mf_reader_active = False
            self.lvars_ready = False
            print(f"[LVARS ERR] Lecteur bidirectionnel arrete ({e})")

    def execute_rpn(self, rpn_code):
        if not rpn_code:
            return
        for line in (l.strip() for l in rpn_code.splitlines() if l.strip()):
            # Verrou anti-flicker court (0.6s) uniquement sur la LVar ecrite par la tablette
            m_lvar = re.match(r"^(-?\\d+(?:\\.\\d+)?)\\s*\\(>L:([A-Za-z0-9_]+)(?:,[^)]*)?\\)$", line)
            if m_lvar:
                try:
                    l_val = float(m_lvar.group(1))
                    l_name = m_lvar.group(2)
                    if l_name in LVAR_WATCHLIST:
                        grace_sec = 1.0 if l_name in ("var_pressurizationGoal", "var_pressurizationClimbRate") else 0.4
                        with self.lvar_lock:
                            self.lvar_values[l_name] = l_val
                            self.lvar_grace[l_name] = time.monotonic() + grace_sec
                except ValueError:
                    pass

            # Suivi synchronise du chronometre ETM / PFD (H-Events Black Square)
            if line == "(>H:Etm_ClockStart)":
                with self.etm_clock_lock:
                    if not self.etm_clock_running:
                        self.etm_clock_running = True
                        self.etm_clock_started_at = time.monotonic()
            elif line == "(>H:Etm_ClockStop)":
                with self.etm_clock_lock:
                    if self.etm_clock_running and self.etm_clock_started_at is not None:
                        self.etm_clock_base_sec += max(0.0, time.monotonic() - self.etm_clock_started_at)
                    self.etm_clock_running = False
                    self.etm_clock_started_at = None
            elif line == "(>H:Etm_ClockReset)":
                with self.etm_clock_lock:
                    self.etm_clock_running = False
                    self.etm_clock_base_sec = 0.0
                    self.etm_clock_started_at = None

            # Suivi synchronise du chronometre LC-2 (commandes LVar cockpit Black Square)
            if line == "1 (>L:var_yokeTimerMode_L)":
                with self.lc2_clock_lock:
                    if self.lc2_clock_running and self.lc2_clock_started_at is not None:
                        self.lc2_clock_base_sec += max(0.0, time.monotonic() - self.lc2_clock_started_at)
                        self.lc2_clock_running = False
                        self.lc2_clock_started_at = None
                    else:
                        self.lc2_clock_running = True
                        self.lc2_clock_started_at = time.monotonic()
            elif line == "2 (>L:var_yokeTimerMode_L)":
                with self.lc2_clock_lock:
                    self.lc2_clock_running = False
                    self.lc2_clock_base_sec = 0.0
                    self.lc2_clock_started_at = None
            elif line == "1 (>L:var_yokeChronoMode_L)":
                with self.lc2_clock_lock:
                    self.lc2_mode = "TIMER" if self.lc2_mode == "CLOCK" else "CLOCK"
            elif line == "0 (>L:var_ChronoDateTimer)":
                with self.lc2_clock_lock:
                    self.lc2_show_date = not self.lc2_show_date

            # 1) K-Events SANS parametre (et K-Events critiques whitelistes avec parametre) -> SimConnect natif rapide
            #    Autres K-Events AVEC parametre -> MobiFlight WASM
            m = re.match(r"^(?:(-?\\d+(?:\\.\\d+)?)\\s+)?\\(>K:([A-Z0-9_]+)\\)$", line)
            if m and self.ae:
                val_str, ev_name = m.groups()
                if val_str is None or ev_name in NATIVE_PARAM_K_EVENTS or not self.mf_ready:
                    if ev_name not in self.ev_cache:
                        self.ev_cache[ev_name] = self.ae.find(ev_name)
                    ev_fn = self.ev_cache[ev_name]
                    if ev_fn is not None:
                        try:
                            if val_str is not None:
                                raw_param = int(round(float(val_str)))
                                ev_fn(raw_param & 0xFFFFFFFF if raw_param < 0 else raw_param)
                            else:
                                ev_fn()
                            if ev_name not in HIGH_FREQ_K_EVENTS:
                                print(f"[K-Event OK] {ev_name} ({val_str})", flush=True)
                            continue
                        except Exception as e:
                            print(f"[K-Event ERR] {ev_name}: {e}", flush=True)
                    # Si K-Event inconnu de python-SimConnect -> fallback WASM !

            # 2) L-Vars, H-Events, B-Events et K-Events parametres via MobiFlight WASM
            self._send_mf_rpn(line)

    def _drain_commands(self):
        pending = []
        while len(pending) < 64:
            try:
                pending.append(cmd_queue.get_nowait())
            except queue.Empty:
                break
        if not pending:
            return
        if len(pending) > 1:
            seen_axis = set()
            deduped_rev = []
            for rpn in reversed(pending):
                lines = [ln.strip() for ln in rpn.splitlines() if ln.strip()]
                if lines and all(HIGH_FREQ_RPN_RE.match(ln) for ln in lines):
                    ev_keys = tuple(ln.split("(>K:", 1)[1][:-1] for ln in lines)
                    if all(k in seen_axis for k in ev_keys):
                        continue
                    seen_axis.update(ev_keys)
                deduped_rev.append(rpn)
            pending = list(reversed(deduped_rev))
        for rpn in pending:
            self.execute_rpn(rpn)

    def _get(self, name, default=0):
        # Priorite absolue aux commandes utilisateur entre chaque lecture SimVar !
        self._drain_commands()
        with self.fast_lock:
            if name in self.fast_vals:
                return self.fast_vals[name]
        now = time.monotonic()
        retry_at = self.bad_vars.get(name, 0)
        if now < retry_at:
            return self.last_vals.get(name, default)
        try:
            v = self.aq.get(name)
            if v is None:
                c = self.fail_counts.get(name, 0) + 1
                self.fail_counts[name] = c
                if c >= 2:
                    # Quarantaine 60s pour ne plus jamais ralentir la telemetrie
                    self.bad_vars[name] = now + 60.0
                    self.fail_counts[name] = 0
                return self.last_vals.get(name, default)
            self.fail_counts[name] = 0
            self.last_vals[name] = v
            return v
        except Exception:
            self.bad_vars[name] = now + 60.0
            return self.last_vals.get(name, default)

    def read_telemetry(self):
        with self.fast_lock:
            fast_snap = dict(self.fast_vals)
        with self.lvar_lock:
            lvar_snap = dict(self.lvar_values)
        lvar_keys_snap = list(lvar_snap.keys())

        def g(name, default=0):
            if name in fast_snap:
                return fast_snap[name]
            return self._get(name, default)

        def has_lv(name):
            return name in lvar_snap

        def lv(name, default=0.0):
            return lvar_snap.get(name, default)

        def fmt_mhz(val, fallback):
            try:
                return f"{float(val):.3f}"
            except Exception:
                return fallback

        def fmt_adf(val, fallback):
            try:
                v = float(val)
                if v > 2000:
                    iv = int(v)
                    khz = (
                        ((iv >> 28) & 0xF) * 1000
                        + ((iv >> 24) & 0xF) * 100
                        + ((iv >> 20) & 0xF) * 10
                        + ((iv >> 16) & 0xF)
                        + ((iv >> 12) & 0xF) * 0.1
                    )
                    return f"{khz:.1f}"
                return f"{v:.1f}"
            except Exception:
                return fallback

        def rankine_to_c(val, fallback):
            try:
                r = float(val)
                return round((r - 491.67) * 5.0 / 9.0) if r > 350 else round(r)
            except Exception:
                return fallback

        xpdr_fast = "TRANSPONDER_CODE:1" in fast_snap
        xpdr_fast_val = fast_snap.get("TRANSPONDER_CODE:1", 0)
        if xpdr_fast:
            xpdr_str = f"{int(round(float(xpdr_fast_val))):04x}"[-4:]
        else:
            xpdr_raw = int(g("TRANSPONDER_CODE:1", 7000))
            xpdr_str = f"{xpdr_raw:04d}"[-4:]
        wing_light = bool(g("LIGHT_WING", 0))

        # Bus electrique : priorite aux LVars corrigees Black Square + repli SimConnect natif
        bus_volts_native = float(g("ELECTRICAL_MAIN_BUS_VOLTAGE", 0))
        battery_amps_native = float(g("ELECTRICAL_BATTERY_LOAD", 0))
        bus_volts = bus_volts_native
        battery_amps = battery_amps_native
        used_sys_lvars = []
        if has_lv("var_correctedBusVolts"):
            bus_lv = float(lv("var_correctedBusVolts", 0.0))
            if bus_lv > 0.2 or bus_volts_native <= 1.0:
                bus_volts = bus_lv
                used_sys_lvars.append("BUS_V")
        if has_lv("var_correctedBatteryLoad"):
            bat_lv = float(lv("var_correctedBatteryLoad", 0.0))
            if abs(bat_lv) > 0.2 or abs(battery_amps_native) <= 1.0:
                battery_amps = bat_lv
                used_sys_lvars.append("BAT_A")
        avionics_bus_volts = float(g("ELECTRICAL_AVIONICS_BUS_VOLTAGE", -1))
        avionics_master = bool(g("AVIONICS_MASTER_SWITCH", 0))
        circuit_avionics = bool(g("CIRCUIT_AVIONICS_ON", 0))
        has_bus_power = bus_volts > 10.0
        if avionics_bus_volts > 10.0:
            avionics_powered = True
        elif avionics_bus_volts >= 0.0:
            avionics_powered = has_bus_power and (avionics_master or circuit_avionics)
        else:
            avionics_powered = has_bus_power

        # Alimentation EFIS EFS 40 : L:var_EFIS_PowerSwitch reel si recu, sinon bus avionique
        efis_has_sw = has_lv("var_EFIS_PowerSwitch")
        efis_sw_val = lv("var_EFIS_PowerSwitch", 0) if efis_has_sw else None
        if efis_has_sw:
            efis_master = has_bus_power and (efis_sw_val > 0.5)
        else:
            efis_master = avionics_powered
        efis_sig = (bool(efis_master), round(bus_volts, 1) > 10.0, None if efis_sw_val is None else (efis_sw_val > 0.5))
        if efis_sig != self.last_efis_state:
            self.last_efis_state = efis_sig
            sw_txt = "N/D" if efis_sw_val is None else f"{efis_sw_val:g}"
            print(f"[EFIS] efisMaster={efis_master} (bus={bus_volts:.1f}V, var_EFIS_PowerSwitch={sw_txt})")

        radio_master = (lv("var_RadioMasterSwitch", 0) > 0.5) if has_lv("var_RadioMasterSwitch") else avionics_powered

        # Baro principal indexe (:1) avec precision decimale pour inHg & hPa + STD
        baro_raw = float(g("KOHLSMAN_SETTING_MB:1", 0))
        if baro_raw < 800 or baro_raw > 1100:
            baro_raw = float(g("KOHLSMAN_SETTING_MB", 1013.25))
        baro_hpa = round(baro_raw, 2) if 800 <= baro_raw <= 1100 else 1013.25
        baro_std_sim = bool(g("KOHLSMAN_SETTING_STD:1", 0) > 0.5)

        # Decision Height (DH)
        dh_raw = float(g("DECISION_HEIGHT", -1))
        decision_height = round(dh_raw) if 0 <= dh_raw <= 2500 else None

        # Source NAV/CDI : n'envoie ehsiSource que si MSFS change reellement
        gps_drives_nav1 = bool(g("GPS_DRIVES_NAV1", 0))
        nav_selected = int(round(float(g("AUTOPILOT_NAV_SELECTED", 1))))
        efis_nav_src = int(round(lv("EFIS_NavigationSource", -1))) if has_lv("EFIS_NavigationSource") else -1
        if not gps_drives_nav1:
            if efis_nav_src == 1:
                nav_selected = 2
            elif efis_nav_src == 0:
                nav_selected = 1
        if gps_drives_nav1:
            hsi_cdi_valid = bool(g("HSI_CDI_NEEDLE_VALID", 0) > 0.5)
            hsi_cdi_val = float(g("HSI_CDI_NEEDLE", 0))
            gps_xtrk_nm = float(g("GPS_WP_CROSS_TRK", 0))
            if hsi_cdi_valid:
                cdi_valid = True
                cdi_dev = round(max(-1.0, min(1.0, hsi_cdi_val / 127.0)), 3)
                cdi_to_from = 1
            elif abs(gps_xtrk_nm) > 0.0005:
                cdi_valid = True
                cdi_dev = round(max(-1.0, min(1.0, -gps_xtrk_nm / 2.0)), 3)
                cdi_to_from = 1
            else:
                cdi_valid = False
                cdi_dev = 0.0
                cdi_to_from = 0
            cdi_has_loc = False
            gs_valid = bool(g("HSI_GSI_NEEDLE_VALID", 0) > 0.5)
            gs_dev = round(max(-1.0, min(1.0, float(g("HSI_GSI_NEEDLE", 0)) / 119.0)), 3) if gs_valid else 0.0
            gs_is_gps = True
        else:
            nav_idx = 2 if nav_selected == 2 else 1
            cdi_valid = bool(g(f"NAV_HAS_NAV:{nav_idx}", 0) > 0.5)
            cdi_dev = round(max(-1.0, min(1.0, float(g(f"NAV_CDI:{nav_idx}", 0)) / 127.0)), 3) if cdi_valid else 0.0
            cdi_to_from = int(max(0, min(2, round(float(g(f"NAV_TOFROM:{nav_idx}", 0)))))) if cdi_valid else 0
            cdi_has_loc = bool(g(f"NAV_HAS_LOCALIZER:{nav_idx}", 0) > 0.5) if cdi_valid else False
            gs_valid = cdi_valid and bool(g(f"NAV_HAS_GLIDE_SLOPE:{nav_idx}", 0) > 0.5)
            gs_dev = round(max(-1.0, min(1.0, float(g(f"NAV_GSI:{nav_idx}", 0)) / 119.0)), 3) if gs_valid else 0.0
            gs_is_gps = False

        efis_payload = {
            "efisMaster": efis_master,
            "baroHpa": baro_hpa,
            "gyroCompassPower": bool(g("CIRCUIT_SWITCH_ON:57", 0) > 0.5),
            "rmiPower": bool(g("CIRCUIT_SWITCH_ON:58", 0) > 0.5),
            "cdiValid": cdi_valid,
            "cdiDeviation": cdi_dev,
            "cdiToFrom": cdi_to_from,
            "cdiHasLocalizer": cdi_has_loc,
            "gsValid": gs_valid,
            "gsDeviation": gs_dev,
            "gsIsGps": gs_is_gps,
        }
        if baro_std_sim:
            efis_payload["baroStd"] = True
        elif self.last_baro_std is True or abs(baro_hpa - 1013.25) > 0.6:
            efis_payload["baroStd"] = False
        self.last_baro_std = baro_std_sim
        if decision_height is not None:
            efis_payload["decisionHeight"] = decision_height
        if has_lv("var_EfisCompositeMode"):
            efis_payload["compositeMode"] = lv("var_EfisCompositeMode", 0) > 0.5
        if has_lv("var_efisDmeMode"):
            efis_payload["dmeSource"] = int(max(0, min(2, round(lv("var_efisDmeMode", 0)))))
        if has_lv("var_rnavDrivesHsi"):
            efis_payload["rnavDrivesHsi"] = lv("var_rnavDrivesHsi", 0) > 0.5
        if has_lv("var_GyroSlaveModeSwitch"):
            efis_payload["gyroSlave"] = lv("var_GyroSlaveModeSwitch", 1) > 0.5
        if has_lv("var_AltitudeReferenceBug"):
            efis_payload["altRefBug"] = int(max(0, min(35000, round(lv("var_AltitudeReferenceBug", 24000)))))
        if has_lv("var_efisDecisionHeightTest") or has_lv("var_efisDecisionHeightSet"):
            if lv("var_efisDecisionHeightTest", 0) > 0.5:
                efis_payload["raltMode"] = "TEST"
            elif lv("var_efisDecisionHeightSet", 0) > 0.5:
                efis_payload["raltMode"] = "DH_SET"
            else:
                efis_payload["raltMode"] = "NORM"
        if (
            self.last_gps_drives_nav1 is None
            or gps_drives_nav1 != self.last_gps_drives_nav1
            or nav_selected != self.last_nav_selected
        ):
            self.last_gps_drives_nav1 = gps_drives_nav1
            self.last_nav_selected = nav_selected
            src_label = "GPS" if gps_drives_nav1 else ("NAV2" if nav_selected == 2 else "NAV1")
            efis_payload["ehsiSource"] = src_label
            print(f"[CDI] source={src_label} (GPS_DRIVES_NAV1={int(gps_drives_nav1)}, AUTOPILOT_NAV_SELECTED={nav_selected}, EFIS_NavigationSource={efis_nav_src})")

        # Moteur PT6A-66D : priorite aux LVars officielles Black Square (avec garde anti-zero & repli SimConnect natif)
        tq_pct_native = round(float(g("TURB_ENG_MAX_TORQUE_PERCENT:1", 0)), 1)
        tq_ft_lbs_raw = float(g("TURB_ENG_FREE_TURBINE_TORQUE:1", 0))
        tq_ft_lbs_native = round(tq_ft_lbs_raw) if tq_ft_lbs_raw > 0.5 else (round(tq_pct_native * 18.38) if tq_pct_native > 0.5 else 0)
        itt_native_c = rankine_to_c(g("TURB_ENG_ITT:1", 527.67), 20)
        ng_native = round(float(g("TURB_ENG_N1:1", 0)), 1)
        ff_native = round(float(g("ENG_FUEL_FLOW_GPH:1", 0)), 1)
        fp_native = round(float(g("GENERAL_ENG_FUEL_PRESSURE:1", 0)), 1)
        oil_press = round(float(g("ENG_OIL_PRESSURE:1", 0)))
        oil_native_c = rankine_to_c(g("ENG_OIL_TEMPERATURE:1", 527.67), 20)

        tq_pct = tq_pct_native
        tq_ft_lbs = tq_ft_lbs_native
        itt_c = itt_native_c
        ng_pct = ng_native
        fuel_flow = ff_native
        fuel_press = fp_native
        oil_temp = oil_native_c
        used_eng_lvars = []

        if has_lv("BKSQ_TBM_TQ"):
            tq_lv = float(lv("BKSQ_TBM_TQ", 0.0))
            if abs(tq_lv) > 0.5 or (tq_pct_native <= 2.0 and abs(tq_ft_lbs_native) <= 35):
                tq_pos = max(0.0, tq_lv)
                tq_ft_lbs = round(tq_pos)
                tq_pct = round(tq_pos / 18.38, 1)
                used_eng_lvars.append("TQ")
        if has_lv("BKSQ_TBM_ITT"):
            itt_lv = float(lv("BKSQ_TBM_ITT", 0.0))
            if abs(itt_lv) > 0.5 or (ng_native <= 5.0 and abs(itt_native_c) <= 5):
                itt_c = round(itt_lv)
                used_eng_lvars.append("ITT")
        if has_lv("BKSQ_TBM_NG"):
            ng_lv = float(lv("BKSQ_TBM_NG", 0.0))
            if ng_lv > 0.5 or ng_native <= 2.0:
                ng_pct = round(ng_lv, 1)
                used_eng_lvars.append("NG")
        if has_lv("BKSQ_TBM_FuelFlow"):
            ff_lv = float(lv("BKSQ_TBM_FuelFlow", 0.0))
            if ff_lv > 0.1 or ff_native <= 1.0:
                fuel_flow = round(ff_lv, 1)
                used_eng_lvars.append("FF")
        if has_lv("BKSQ_TBM_FUELPRESSURE"):
            fp_raw = float(lv("BKSQ_TBM_FUELPRESSURE", 0.0))
            fp_lv = fp_raw / 6894.757 if fp_raw > 200.0 else fp_raw
            if fp_lv > 0.1 or fp_native <= 1.0:
                fuel_press = round(fp_lv, 1)
                used_eng_lvars.append("FP")
        if has_lv("BKSQ_TBM_OILTEMPERATURE"):
            oil_raw = float(lv("BKSQ_TBM_OILTEMPERATURE", 0.0))
            # Black Square renvoie souvent la temperature d'huile en Kelvin (ex: 337.9 K -> 64.7 C) si unit="number"
            oil_lv_c = (oil_raw - 273.15) if oil_raw > 180.0 else oil_raw
            if abs(oil_raw) > 0.5 or ng_native <= 5.0:
                oil_temp = round(oil_lv_c)
                used_eng_lvars.append("OIL")

        if used_eng_lvars and not self.engine_lvar_logged:
            self.engine_lvar_logged = True
            oil_raw_txt = f"{lv('BKSQ_TBM_OILTEMPERATURE', 0.0):.1f}raw" if "OIL" in used_eng_lvars else "natif"
            fp_raw_txt = f"{lv('BKSQ_TBM_FUELPRESSURE', 0.0):.0f}raw" if "FP" in used_eng_lvars else "natif"
            print(
                f"[ENGINE LVAR] Actifs={','.join(used_eng_lvars)} | "
                f"TQ={tq_pct:.1f}%/{tq_ft_lbs}lb (nat:{tq_pct_native:.1f}%) "
                f"ITT={itt_c}C (nat:{itt_native_c}C) NG={ng_pct:.1f}% (nat:{ng_native:.1f}%) "
                f"FF={fuel_flow:.1f} (nat:{ff_native:.1f}) FP={fuel_press:.1f} ({fp_raw_txt}, nat:{fp_native:.1f}) "
                f"OIL={oil_temp}C ({oil_raw_txt}, nat:{oil_native_c}C)",
                flush=True,
            )
        fuel_sel_raw = int(g("FUEL_TANK_SELECTOR:1", -1))
        fuel_tank_map = {
            0: "OFF",
            1: "LEFT",
            2: "LEFT",
            3: "RIGHT",
            4: "LEFT",
            5: "RIGHT",
            6: "LEFT",
            11: "RIGHT",
            12: "LEFT",
            14: "LEFT",
            15: "RIGHT",
            16: "LEFT",
            19: "LEFT",
            20: "RIGHT",
        }
        fuel_tank = fuel_tank_map.get(fuel_sel_raw)
        if fuel_tank is None and fuel_sel_raw > 0:
            fuel_tank = "LEFT"
        throttle_pos = float(g("GENERAL_ENG_THROTTLE_LEVER_POSITION:1", 0))
        starter_sim = bool(g("GENERAL_ENG_STARTER:1", 0) > 0.5)
        ign_ex1 = int(max(0, min(2, round(float(g("TURB_ENG_IGNITION_SWITCH_EX1:1", 0))))))
        is_igniting = bool(g("TURB_ENG_IS_IGNITING:1", 0) > 0.5)
        pump_sim = bool(g("GENERAL_ENG_FUEL_PUMP_SWITCH:1", 0) > 0.5)
        etm_running, etm_sec = self._get_etm_clock_state()
        engine_payload = {
            "torqueFtLbs": tq_ft_lbs,
            "torquePercent": tq_pct,
            "ittCelsius": itt_c,
            "ngPercent": ng_pct,
            "propRpm": round(float(g("PROP_RPM:1", 0))),
            "fuelFlowGph": fuel_flow,
            "fuelPressurePsi": fuel_press,
            "oilPressurePsi": oil_press,
            "oilTempCelsius": oil_temp,
            "fuelLeftGal": round(float(g("FUEL_TANK_LEFT_MAIN_QUANTITY", 0)), 1),
            "fuelRightGal": round(float(g("FUEL_TANK_RIGHT_MAIN_QUANTITY", 0)), 1),
            "reverseThrust": throttle_pos < -1.0,
            "starter": (lv("BKSQ_StarterSwitch", 0) > 0.5) if has_lv("BKSQ_StarterSwitch") else starter_sim,
            "etmClockRunning": etm_running,
            "etmClockSec": etm_sec,
        }
        if fuel_tank is not None:
            engine_payload["fuelTank"] = fuel_tank
        if has_lv("BKSQ_IgnitionSwitch"):
            engine_payload["ignition"] = int(max(0, min(2, round(lv("BKSQ_IgnitionSwitch", 0)))))
        elif ign_ex1 > 0:
            engine_payload["ignition"] = ign_ex1
        elif is_igniting:
            engine_payload["ignition"] = 2 if not starter_sim else 1
        if has_lv("BKSQ_ConditionLever"):
            engine_payload["conditionLever"] = int(max(0, min(2, round(lv("BKSQ_ConditionLever", 0)))))
        if has_lv("var_850Mode"):
            engine_payload["mode850"] = lv("var_850Mode", 0) > 0.5
        if has_lv("BKSQ_fuelPumpSwitch"):
            engine_payload["auxBoostPump"] = int(max(0, min(2, round(lv("BKSQ_fuelPumpSwitch", 0)))))
        elif pump_sim:
            engine_payload["auxBoostPump"] = 1
        has_auto_fuel_circuit = ("CIRCUIT_SWITCH_ON:40" in fast_snap) or ("CIRCUIT_ON:40" in fast_snap)
        auto_fuel_circuit_on = bool(
            fast_snap.get("CIRCUIT_SWITCH_ON:40", 0) > 0.5
            or fast_snap.get("CIRCUIT_ON:40", 0) > 0.5
        )
        # Circuit 40 = autorite systeme dans Black Square TBM 850 (var_AutoFuelSelectorSwitch peut rester a 0 en mode AUTO)
        if has_auto_fuel_circuit:
            engine_payload["autoFuelSelector"] = auto_fuel_circuit_on
        elif has_lv("var_AutoFuelSelectorSwitch"):
            engine_payload["autoFuelSelector"] = lv("var_AutoFuelSelectorSwitch", 0) > 0.5
        if has_lv("var_EtmMode"):
            engine_payload["etmMode"] = int(max(0, min(3, round(lv("var_EtmMode", 0)))))

        # Pressurisation, ECS & Oxygene : LVars Black Square prioritaires + repli SimConnect natif
        cab_alt_native = round(float(g("PRESSURIZATION_CABIN_ALTITUDE", 0)))
        cab_diff_native = round(float(g("PRESSURIZATION_PRESSURE_DIFFERENTIAL", 0)), 1)
        cab_alt = cab_alt_native
        cab_diff = cab_diff_native
        cab_rate_native = round(float(g("PRESSURIZATION_CABIN_ALTITUDE_RATE", 0)))
        cab_rate = cab_rate_native
        if has_lv("var_cabinPressurizationAltitude"):
            cab_alt_lv = float(lv("var_cabinPressurizationAltitude", 0.0))
            if abs(cab_alt_lv) > 5.0 or abs(cab_alt_native) <= 50:
                cab_alt = round(cab_alt_lv)
                used_sys_lvars.append("CAB_ALT")
        if has_lv("var_cabinPressureDifferential"):
            cab_diff_raw = float(lv("var_cabinPressureDifferential", 0.0))
            # Black Square renvoie souvent la pression differentielle en Pascals (ex: 29120.8 Pa -> 4.2 PSI)
            cab_diff_lv = cab_diff_raw / 6894.757 if abs(cab_diff_raw) > 50.0 else cab_diff_raw
            if abs(cab_diff_lv) > 0.05 or abs(cab_diff_native) <= 0.2:
                cab_diff = round(cab_diff_lv, 1)
                used_sys_lvars.append("CAB_DIFF")
        if has_lv("var_cabinClimbRate"):
            cab_rate_lv = float(lv("var_cabinClimbRate", 0.0))
            if abs(cab_rate_lv) > 5.0 or abs(cab_rate_native) <= 25:
                cab_rate = round(cab_rate_lv)
                used_sys_lvars.append("CAB_FPM")
        if used_sys_lvars and not self.sys_lvar_logged:
            self.sys_lvar_logged = True
            print(
                f"[SYS LVAR] Actifs={','.join(used_sys_lvars)} | "
                f"BUS={bus_volts:.1f}V (nat:{bus_volts_native:.1f}V) BAT={battery_amps:.0f}A (nat:{battery_amps_native:.0f}A) "
                f"CAB={cab_alt}ft (nat:{cab_alt_native}ft) DIFF={cab_diff:.1f}PSI (nat:{cab_diff_native:.1f}PSI) "
                f"RATE={cab_rate}fpm (nat:{cab_rate_native}fpm)",
                flush=True,
            )
        cab_goal = round(float(g("PRESSURIZATION_CABIN_ALTITUDE_GOAL", 8000)))
        if has_lv("var_pressurizationGoal"):
            cab_goal = int(round(lv("var_pressurizationGoal", cab_goal)))
        cabin_payload = {
            "pressurizationAlt": cab_alt,
            "pressurizationDiffPsi": cab_diff,
            "pressurizationGoal": cab_goal,
            "cabinClimbRate": cab_rate,
        }
        if has_lv("var_pressurizationClimbRate"):
            cabin_payload["pressurizationRate"] = int(round(lv("var_pressurizationClimbRate", 500)))
        if has_lv("var_oxygenMaster"):
            cabin_payload["oxygenMaster"] = lv("var_oxygenMaster", 0) > 0.5
        if has_lv("var_passengerOxygen"):
            cabin_payload["passengerOxygen"] = lv("var_passengerOxygen", 0) > 0.5
        if has_lv("var_pilotOxygen"):
            cabin_payload["pilotOxygenMask"] = lv("var_pilotOxygen", 0) > 0.5
        if has_lv("var_oxygenPressure"):
            cabin_payload["oxygenPressurePsi"] = int(round(lv("var_oxygenPressure", 0)))
        bleed_ctrl = int(round(float(g("BLEED_AIR_SOURCE_CONTROL:1", 0))))
        if has_lv("var_bleedState"):
            cabin_payload["bleedAir"] = int(max(0, min(2, round(lv("var_bleedState", 0)))))
        elif cab_diff > 0.15 and bleed_ctrl != 1:
            cabin_payload["bleedAir"] = 1
        elif bleed_ctrl == 1:
            cabin_payload["bleedAir"] = 0
        if has_lv("var_airconState"):
            cabin_payload["airCond"] = int(max(0, min(2, round(lv("var_airconState", 0)))))
        if has_lv("var_FanSwitch"):
            cabin_payload["fanFlowAuto"] = lv("var_FanSwitch", 0) > 0.5
        if has_lv("var_AirFlowSelectorKnob"):
            cabin_payload["airFlowSelector"] = int(round(lv("var_AirFlowSelectorKnob", 25)))
        if has_lv("var_CabinTemperatureKnob"):
            cab_knob_raw = float(lv("var_CabinTemperatureKnob", 72.0))
            if cab_knob_raw >= 40.0:
                cab_knob_f = int(round(max(60.0, min(80.0, cab_knob_raw))))
                cabin_payload["cabinTempKnob"] = cab_knob_f - 60
                cabin_payload["cabinTempC"] = round((cab_knob_f - 32.0) * 5.0 / 9.0, 1)
            else:
                cab_knob = int(max(0, min(20, round(cab_knob_raw))))
                cab_knob_f = 60 + cab_knob
                cabin_payload["cabinTempKnob"] = cab_knob
                cabin_payload["cabinTempC"] = round((cab_knob_f - 32.0) * 5.0 / 9.0, 1)
        if has_lv("var_CabinTempUnitMode"):
            cabin_payload["cabinTempFahrenheit"] = lv("var_CabinTempUnitMode", 0) > 0.5
        if has_lv("var_PressurizationDump"):
            cabin_payload["dumpActive"] = lv("var_PressurizationDump", 0) > 0.5
        if has_lv("var_PressurizationDumpCover"):
            cabin_payload["dumpCoverOpen"] = lv("var_PressurizationDumpCover", 0) > 0.5
        if has_lv("XMLVAR_Cabin_Air_2_Position"):
            cabin_payload["altStaticPull"] = lv("XMLVAR_Cabin_Air_2_Position", 0) > 50.0
        if has_lv("XMLVAR_Cabin_Air_3_Position"):
            cabin_payload["emergRamAirPull"] = lv("XMLVAR_Cabin_Air_3_Position", 0) > 50.0

        # Master Warning / Master Caution (Black Square : _EM_readonly = voyant reel ; *Latching : 0=OFF, 1=ON, 2=ACK/RESET)
        # Note : _EM_readonly peut valoir 0 entre deux clignotements alors que *Latching == 1 (actif).
        if has_lv("var_MasterWarning_EM_readonly") or has_lv("var_masterWarningLatching"):
            mw_em = lv("var_MasterWarning_EM_readonly", 0) > 0.5 if has_lv("var_MasterWarning_EM_readonly") else False
            mw_lat = abs(lv("var_masterWarningLatching", 0) - 1.0) < 0.25 if has_lv("var_masterWarningLatching") else False
            master_warn = mw_em or mw_lat
        else:
            master_warn = itt_c > 850 or tq_pct > 121.4 or cab_diff > 6.25
        if has_lv("var_MasterCaution_EM_readonly") or has_lv("var_masterCautionLatching"):
            mc_em = lv("var_MasterCaution_EM_readonly", 0) > 0.5 if has_lv("var_MasterCaution_EM_readonly") else False
            mc_lat = abs(lv("var_masterCautionLatching", 0) - 1.0) < 0.25 if has_lv("var_masterCautionLatching") else False
            master_caut = mc_em or mc_lat
        else:
            master_caut = (has_bus_power and 0.5 < bus_volts < 23.5) or (ng_pct > 52 and oil_press < 60)
        warnings_payload = {
            "masterWarning": master_warn,
            "masterCaution": master_caut,
        }
        if has_lv("var_AnnunciatorDim"):
            warnings_payload["annunciatorDim"] = lv("var_AnnunciatorDim", 0) > 0.5

        # Electrique (croise LVar Black Square et SimVars natives SimConnect)
        bat_master_on = bool(g("ELECTRICAL_MASTER_BATTERY", 0) > 0.5)
        ext_pwr_on = bool(g("EXTERNAL_POWER_ON:1", 0) > 0.5)
        gen_active = bool(g("GENERAL_ENG_GENERATOR_ACTIVE:1", 0) > 0.5)
        gen_sw_sim = bool(g("GENERAL_ENG_GENERATOR_SWITCH:1", 0) > 0.5)
        elec_payload = {
            "busVolts": round(bus_volts, 1),
            "batteryAmps": round(battery_amps),
            "radioMaster": radio_master,
        }
        if has_lv("var_crashbar"):
            elec_payload["crashBarUp"] = lv("var_crashbar", 0) > 0.5
        if has_lv("BKSQ_SourceSwitch"):
            elec_payload["sourceSwitch"] = int(max(0, min(2, round(lv("BKSQ_SourceSwitch", 0)))))
        elif ext_pwr_on:
            elec_payload["sourceSwitch"] = 2
        elif bat_master_on or has_bus_power:
            elec_payload["sourceSwitch"] = 1
        if has_lv("BKSQ_GeneratorSwitch"):
            elec_payload["generatorSwitch"] = int(max(0, min(2, round(lv("BKSQ_GeneratorSwitch", 0)))))
        elif gen_active or gen_sw_sim:
            elec_payload["generatorSwitch"] = 1
        if has_lv("var_EssentialBusTieCover"):
            elec_payload["essentialBusCoverOpen"] = lv("var_EssentialBusTieCover", 0) > 0.5
        if has_lv("var_EssentialBusTieSwitch"):
            elec_payload["essentialBusTieEmer"] = lv("var_EssentialBusTieSwitch", 0) > 0.5

        # De-Ice / Anti-Ice / Inertial Separator : LVars Black Square prioritaires (pas de OR avec SimVar native)
        pitot_l_sim = bool(g("PITOT_HEAT_SWITCH:1", 0) > 0.5)
        pitot_r_sim = bool(g("PITOT_HEAT_SWITCH:2", 0) > 0.5)
        pitot_global = bool(g("PITOT_HEAT", 0) > 0.5)
        eng_anti_ice_sim = bool(g("ENG_ANTI_ICE:1", 0) > 0.5)
        if has_lv("var_PitotHeat_L"):
            pitot1_on = lv("var_PitotHeat_L", 0) > 0.5
        else:
            pitot1_on = pitot_l_sim or (pitot_global and not pitot_r_sim)
        if has_lv("var_PitotHeat_R"):
            pitot2_on = lv("var_PitotHeat_R", 0) > 0.5
        else:
            pitot2_on = pitot_r_sim or (pitot_global and not pitot_l_sim)
        if has_lv("var_airframeDeice"):
            airframe_deice_on = lv("var_airframeDeice", 0) > 0.5
        elif has_lv("AirframeDeiceSwitch"):
            airframe_deice_on = lv("AirframeDeiceSwitch", 0) > 0.5
        else:
            airframe_deice_on = bool(g("STRUCTURAL_DEICE_SWITCH", 0) > 0.5)
        if has_lv("DEICE_Propeller_1"):
            prop_deice_on = lv("DEICE_Propeller_1", 0) > 0.5
        else:
            prop_deice_on = bool(g("PROP_DEICE_SWITCH:1", 0) > 0.5)
        if has_lv("var_InertialSeparatorSwitch"):
            inert_sep_on = lv("var_InertialSeparatorSwitch", 0) > 0.5
        else:
            inert_sep_on = eng_anti_ice_sim
        deice_payload = {
            "airframeDeice": airframe_deice_on,
            "propDeice": prop_deice_on,
            "pitot1": pitot1_on,
            "pitot2Stall": pitot2_on,
            "inertialSep": inert_sep_on,
            "iceLight": wing_light,
        }
        if has_lv("var_windshieldHeatSwitch_L"):
            deice_payload["windshieldL"] = lv("var_windshieldHeatSwitch_L", 0) > 0.5
        if has_lv("var_windshieldHeatSwitch_R"):
            deice_payload["windshieldR"] = lv("var_windshieldHeatSwitch_R", 0) > 0.5
        if not self.switch_lvar_logged and any(
            has_lv(k) for k in ("var_InertialSeparatorSwitch", "var_bleedState", "var_PitotHeat_L", "BKSQ_SourceSwitch")
        ):
            self.switch_lvar_logged = True
            print(
                f"[SWITCH LVAR] INERT_SEP={int(inert_sep_on)} (nat_ANTI_ICE={int(eng_anti_ice_sim)}) "
                f"BLEED={cabin_payload.get('bleedAir', 'N/D')} "
                f"PITOT1={int(pitot1_on)} PITOT2={int(pitot2_on)} "
                f"SRC={elec_payload.get('sourceSwitch', 'N/D')} GEN={elec_payload.get('generatorSwitch', 'N/D')} "
                f"PUMP={engine_payload.get('auxBoostPump', 'N/D')} AUTO_SEL={engine_payload.get('autoFuelSelector', 'N/D')}",
                flush=True,
            )

        # Pilote automatique KFC 325 / KAS 297B
        ap_payload = {
            "master": bool(g("AUTOPILOT_MASTER", 0)),
            "fd": bool(g("AUTOPILOT_FLIGHT_DIRECTOR_ACTIVE", 0)),
            "yawDamper": bool(g("AUTOPILOT_YAW_DAMPER", 0)),
            "halfBank": 0.05 < float(g("AUTOPILOT_MAX_BANK", 0.436)) < 0.32,
            "hdgHold": bool(g("AUTOPILOT_HEADING_LOCK", 0)),
            "altHold": bool(g("AUTOPILOT_ALTITUDE_LOCK", 0)),
            "vsHold": bool(g("AUTOPILOT_VERTICAL_HOLD", 0)),
            "navMode": bool(g("AUTOPILOT_NAV1_LOCK", 0)),
            "aprMode": bool(g("AUTOPILOT_APPROACH_HOLD", 0)),
            "bcMode": bool(g("AUTOPILOT_BACKCOURSE_HOLD", 0)),
            "flcMode": bool(g("AUTOPILOT_FLIGHT_LEVEL_CHANGE", 0)),
            "targetHdg": round(float(g("AUTOPILOT_HEADING_LOCK_DIR", 0))) % 360,
            "targetAlt": round(float(g("AUTOPILOT_ALTITUDE_LOCK_VAR", 10000))),
            "targetVs": round(float(g("AUTOPILOT_VERTICAL_HOLD_VAR", 0))),
            "targetIas": round(float(g("AUTOPILOT_AIRSPEED_HOLD_VAR", 180))),
            "obi1": round(float(g("NAV_OBS:1", 0))) % 360,
            "obi2": round(float(g("NAV_OBS:2", 0))) % 360,
            "gpsDesiredTrack": round(float(g("GPS_WP_DESIRED_TRACK", 0))) % 360,
            "fdPitch": round(float(g("AUTOPILOT_FLIGHT_DIRECTOR_PITCH", 0)) * -57.2958, 1),
            "fdBank": round(float(g("AUTOPILOT_FLIGHT_DIRECTOR_BANK", 0)) * -57.2958, 1),
        }
        if has_lv("BKSQ_AutopilotMasterSwitch"):
            ap_payload["apTrimsSwitch"] = int(max(0, min(2, round(lv("BKSQ_AutopilotMasterSwitch", 0)))))
        if has_lv("var_autopilotSoftRideMode"):
            ap_payload["softRide"] = lv("var_autopilotSoftRideMode", 0) > 0.5
        if has_lv("var_VsAdjustMode"):
            ap_payload["vsAdjustPull"] = lv("var_VsAdjustMode", 0) > 0.5
        if has_lv("var_kas297b_ArmAnnun"):
            ap_payload["altArmed"] = lv("var_kas297b_ArmAnnun", 0) > 0.5
        if has_lv("var_kas297b_AltAlert"):
            ap_payload["altAlert"] = lv("var_kas297b_AltAlert", 0) > 0.5
        if has_lv("var_kas297b_CaptAnnun"):
            ap_payload["altCapture"] = lv("var_kas297b_CaptAnnun", 0) > 0.5

        # Portes / utilitaires / chrono LC-2
        lc2_running, lc2_sec, lc2_mode, lc2_show_date = self._get_lc2_clock_state()
        utility_payload = {
            "pilotDoorOpen": bool(g("EXIT_OPEN:0", 0) > 0.1),
            "aftDoorOpen": bool(g("EXIT_OPEN:1", 0) > 0.1 or g("EXIT_OPEN:2", 0) > 0.1),
            "chronoRunning": lc2_running,
            "chronoSec": lc2_sec,
            "chronoMode": lc2_mode,
            "chronoShowDate": lc2_show_date,
        }
        if has_lv("bksq_BaggageDoor"):
            utility_payload["baggageDoorOpen"] = lv("bksq_BaggageDoor", 0) > 0.5
        if has_lv("bksq_TabletVisible"):
            utility_payload["tabletVisible"] = lv("bksq_TabletVisible", 0) > 0.5
        if has_lv("XMLVAR_YokeHidden1"):
            utility_payload["pilotYokeHidden"] = lv("XMLVAR_YokeHidden1", 0) > 0.5
        if has_lv("var_PilotLadder"):
            utility_payload["pilotLadder"] = lv("var_PilotLadder", 0) > 0.5
        if has_lv("var_AftLadder"):
            utility_payload["aftLadder"] = lv("var_AftLadder", 0) > 0.5
        if has_lv("bksq_PitotCovers"):
            utility_payload["pitotCovers"] = lv("bksq_PitotCovers", 0) > 0.5
        if has_lv("bksq_EngineCovers"):
            utility_payload["engineCovers"] = lv("bksq_EngineCovers", 0) > 0.5
        if has_lv("var_PilotDoorLockedLatching"):
            utility_payload["pilotDoorLocked"] = lv("var_PilotDoorLockedLatching", 0) > 0.5
        if has_lv("var_AftDoorLockedLatching"):
            utility_payload["aftDoorLocked"] = lv("var_AftDoorLockedLatching", 0) > 0.5

        xpdr_state_raw = int(round(float(g("TRANSPONDER_STATE:1", 0))))
        xpdr_mode_map = {0: "OFF", 1: "STBY", 2: "TST", 3: "ON", 4: "ALT", 5: "ON"}
        radio_stack_payload = {
            "com1": {
                "active": fmt_mhz(g("COM_ACTIVE_FREQUENCY:1", 118.000), "118.000"),
                "standby": fmt_mhz(g("COM_STANDBY_FREQUENCY:1", 121.500), "121.500"),
            },
            "com2": {
                "active": fmt_mhz(g("COM_ACTIVE_FREQUENCY:2", 124.850), "124.850"),
                "standby": fmt_mhz(g("COM_STANDBY_FREQUENCY:2", 119.250), "119.250"),
            },
            "nav1": {
                "active": fmt_mhz(g("NAV_ACTIVE_FREQUENCY:1", 110.550), "110.550"),
                "standby": fmt_mhz(g("NAV_STANDBY_FREQUENCY:1", 113.900), "113.900"),
            },
            "nav2": {
                "active": fmt_mhz(g("NAV_ACTIVE_FREQUENCY:2", 114.200), "114.200"),
                "standby": fmt_mhz(g("NAV_STANDBY_FREQUENCY:2", 109.100), "109.100"),
            },
            "adf": {
                "active": fmt_adf(g("ADF_ACTIVE_FREQUENCY:1", 365.0), "365.0"),
                "standby": fmt_adf(g("ADF_STANDBY_FREQUENCY:1", 412.5), "412.5"),
            },
            "xpdrCode": xpdr_str,
            "xpdrMode": xpdr_mode_map.get(xpdr_state_raw, "OFF"),
            "xpdrIdent": bool(g("TRANSPONDER_IDENT:1", 0) > 0.5),
            "audio": {
                "com1Rx": bool(g("COM_RECEIVE:1", 1) > 0.5),
                "com2Rx": bool(g("COM_RECEIVE:2", 0) > 0.5),
                "com3Rx": bool(g("COM_RECEIVE:3", 0) > 0.5),
                "nav1Id": bool(g("NAV_SOUND:1", 0) > 0.5),
                "nav2Id": bool(g("NAV_SOUND:2", 0) > 0.5),
                "adfId": bool(g("ADF_SOUND:1", 0) > 0.5),
                "dmeId": bool(g("DME_SOUND", 0) > 0.5),
                "mkrMute": not bool(g("MARKER_SOUND", 1) > 0.5),
                "com1Volume": int(max(0, min(100, round(float(g("COM_VOLUME:1", 80)))))),
                "com2Volume": int(max(0, min(100, round(float(g("COM_VOLUME:2", 75)))))),
                "nav1Volume": int(max(0, min(100, round(float(g("NAV_VOLUME:1", 70)))))),
                "nav2Volume": int(max(0, min(100, round(float(g("NAV_VOLUME:2", 70)))))),
                "gpsCdiMode": "GPS" if gps_drives_nav1 else "VLOC",
            },
        }
        if has_lv("var_adfAntMode"):
            radio_stack_payload["adfAntMode"] = lv("var_adfAntMode", 0) > 0.5

        # DME KDI 572R & EFIS DME Telemetrie
        if has_lv("var_dmeMode"):
            raw_dme_mode = int(max(0, min(4, round(lv("var_dmeMode", 0)))))
            dme_mode = 1 if raw_dme_mode == 4 else raw_dme_mode
        elif has_lv("var_efisDmeMode"):
            dme_mode = int(max(0, min(2, round(lv("var_efisDmeMode", 0))))) + 1
        else:
            dme_mode = 1
        if dme_mode == 1:
            self.last_dme_nav = 1
        elif dme_mode == 3:
            self.last_dme_nav = 2
        radio_stack_payload["dmeMode"] = dme_mode

        has_dme1 = bool(g("NAV_HAS_DME:1", 0))
        dme1_dist = round(float(g("NAV_DME:1", 0)), 1)
        dme1_spd = round(float(g("NAV_DMESPEED:1", 0)))
        has_dme2 = bool(g("NAV_HAS_DME:2", 0))
        dme2_dist = round(float(g("NAV_DME:2", 0)), 1)
        dme2_spd = round(float(g("NAV_DMESPEED:2", 0)))

        held_nav2 = dme_mode == 2 and getattr(self, "last_dme_nav", 1) == 2
        if dme_mode == 3 or held_nav2:  # N2 ou HLD sur N2
            radio_stack_payload["dmeHasNav"] = has_dme2
            radio_stack_payload["dmeDistanceNm"] = dme2_dist if (has_dme2 and dme2_dist > 0) else None
            radio_stack_payload["dmeSpeedKts"] = dme2_spd if (has_dme2 and dme2_spd > 0) else None
            radio_stack_payload["dmeTimeMin"] = round((dme2_dist / max(1, dme2_spd)) * 60) if (has_dme2 and dme2_spd > 25) else None
        elif dme_mode in (1, 2):  # N1 ou HLD sur N1
            radio_stack_payload["dmeHasNav"] = has_dme1
            radio_stack_payload["dmeDistanceNm"] = dme1_dist if (has_dme1 and dme1_dist > 0) else None
            radio_stack_payload["dmeSpeedKts"] = dme1_spd if (has_dme1 and dme1_spd > 0) else None
            radio_stack_payload["dmeTimeMin"] = round((dme1_dist / max(1, dme1_spd)) * 60) if (has_dme1 and dme1_spd > 25) else None
        else:  # OFF
            radio_stack_payload["dmeHasNav"] = False
            radio_stack_payload["dmeDistanceNm"] = None
            radio_stack_payload["dmeSpeedKts"] = None
            radio_stack_payload["dmeTimeMin"] = None

        # Volets : croise FLAPS HANDLE INDEX, FLAPS HANDLE PERCENT, TRAILING EDGE FLAPS LEFT PERCENT & ANGLE
        flaps_idx = float(g("FLAPS_HANDLE_INDEX", 0))
        flaps_handle_pct = float(g("FLAPS_HANDLE_PERCENT", 0))
        flaps_te_pct = float(g("TRAILING_EDGE_FLAPS_LEFT_PERCENT", 0))
        flaps_te_deg = abs(float(g("TRAILING_EDGE_FLAPS_LEFT_ANGLE", 0)) * 57.2958)
        if flaps_te_deg >= 22.0 or flaps_te_pct >= 65.0 or flaps_handle_pct >= 75.0 or round(flaps_idx) >= 2:
            flaps_pos = 2
        elif flaps_te_deg >= 3.0 or flaps_te_pct >= 10.0 or flaps_handle_pct >= 20.0 or round(flaps_idx) >= 1:
            flaps_pos = 1
        else:
            flaps_pos = 0
        if flaps_pos != self.last_flaps_pos:
            self.last_flaps_pos = flaps_pos
            print(f"[FLAPS] pos={flaps_pos} (idx={flaps_idx:.2f}, handle={flaps_handle_pct:.0f}%, te={flaps_te_pct:.0f}%, ang={flaps_te_deg:.1f}deg)")

        any_landing = bool(g("LIGHT_LANDING", 0) > 0.5)
        landing_l_on = bool(g("LIGHT_LANDING_ON:1", 0) > 0.5)
        landing_r_on = bool(g("LIGHT_LANDING_ON:2", 0) > 0.5)
        if any_landing and not landing_l_on and not landing_r_on:
            landing_l_on = True
            landing_r_on = True

        vacuum_in_hg = round(float(g("SUCTION_PRESSURE", 0)), 1)
        data_out = {
            "aircraftName": "Black Square TBM 850",
            "ias": round(float(g("AIRSPEED_INDICATED", 0)), 1),
            "tas": round(float(g("AIRSPEED_TRUE", 0)), 1),
            "gs": round(float(g("GROUND_VELOCITY", 0)), 1),
            "altitude": round(float(g("INDICATED_ALTITUDE", 0))),
            "agl": round(float(g("PLANE_ALT_ABOVE_GROUND", 0))),
            "vs": round(float(g("VERTICAL_SPEED", 0))),
            "heading": round(float(g("HEADING_INDICATOR", 0)) * 57.2958) % 360,
            "pitch": round(float(g("ATTITUDE_INDICATOR_PITCH_DEGREES", 0)) * -57.2958, 1),
            "bank": round(float(g("ATTITUDE_INDICATOR_BANK_DEGREES", 0)) * -57.2958, 1),
            "slipSkid": round(max(-1.0, min(1.0, float(g("TURN_COORDINATOR_BALL", 0)))), 3),
            "markerBeacon": (
                "I" if g("INNER_MARKER", 0) > 0.5
                else "M" if g("MIDDLE_MARKER", 0) > 0.5
                else "O" if g("OUTER_MARKER", 0) > 0.5
                else None
            ),
            "vacuumInHg": vacuum_in_hg,
            "flapsPos": flaps_pos,
            "gearDown": bool(float(g("GEAR POSITION:0", 1.0)) > 0.5 or g("GEAR_HANDLE_POSITION", 1) > 0.5),
            "gearTransit": bool(0.05 < float(g("GEAR POSITION:0", 0.0)) < 0.95),
            "parkingBrake": bool(g("BRAKE_PARKING_POSITION", 0) > 0.5),
            "trimPercent": round(float(g("ELEVATOR_TRIM_PCT", 0)) * 100, 1),
            "oatCelsius": round(float(g("AMBIENT_TEMPERATURE", 15))),
            "windDirDeg": round(float(g("AMBIENT_WIND_DIRECTION", 0))) % 360,
            "windSpeedKts": round(float(g("AMBIENT_WIND_VELOCITY", 0))),
            "warnings": warnings_payload,
            "autopilot": ap_payload,
            "engine": engine_payload,
            "electrical": elec_payload,
            "efis": efis_payload,
            "cabin": cabin_payload,
            "deice": deice_payload,
            "radioStack": radio_stack_payload,
            "utility": utility_payload,
            "flightControls": {
                "throttlePct": round(throttle_pos, 1),
                "elevatorPos": round(float(g("ELEVATOR_POSITION", 0)), 3),
                "aileronPos": round(float(g("AILERON_POSITION", 0)), 3),
                "rudderPos": round(float(g("RUDDER_POSITION", 0)), 3),
            },
            "lights": {
                "anyLanding": any_landing,
                "landingL": landing_l_on,
                "landingR": landing_r_on,
                "taxi": bool(g("LIGHT_TAXI", 0)),
                "strobe": bool(g("LIGHT_STROBE", 0)),
                "nav": bool(g("LIGHT_NAV", 0)),
                "wing": wing_light,
                "pulse": bool(g("LIGHT_RECOGNITION", 0)),
            },
            "syncedLvars": lvar_keys_snap,
        }
        if has_lv("var_EmergencyGearDoor"):
            data_out["emergGearDoorOpen"] = lv("var_EmergencyGearDoor", 0) > 0.5
        if has_lv("XMLVAR_Cabin_Air_1_Position"):
            data_out["emergGearBypass"] = lv("XMLVAR_Cabin_Air_1_Position", 0) > 50.0

        return {
            "type": "telemetry",
            "timestamp": int(time.time() * 1000),
            "data": data_out,
            "wasmReady": bool(self.mf_ready),
            "lvarsActive": bool(self.lvars_ready),
            "lvarsCount": self.lvar_received_count(),
        }

bridge = TBM850Bridge()

def sim_worker():
    """Thread dedie SimConnect : commandes ultra-prioritaires (<1ms via cmd_event), telemetrie 40 Hz push immediat."""
    global latest_telemetry_json
    next_poll = 0.0
    last_body_json = None
    last_push_at = 0.0
    last_live_log_at = time.monotonic()
    last_rx_frames = 0
    while True:
        bridge._drain_commands()
        now = time.monotonic()
        if clients and now >= next_poll:
            try:
                data = bridge.read_telemetry()
                bridge._drain_commands()
                body_json = json.dumps(data["data"], separators=(",", ":"))
                if body_json != last_body_json or (now - last_push_at) >= HEARTBEAT_INTERVAL_SEC:
                    last_body_json = body_json
                    last_push_at = now
                    payload = json.dumps(data, separators=(",", ":"))
                    with telemetry_lock:
                        latest_telemetry_json = payload
                    if main_loop is not None and telemetry_async_event is not None:
                        main_loop.call_soon_threadsafe(telemetry_async_event.set)
                if now - last_live_log_at >= 5.0:
                    dt = max(0.1, now - last_live_log_at)
                    rx_now = bridge.lvar_rx_frames
                    rx_rate = (rx_now - last_rx_frames) / dt
                    last_rx_frames = rx_now
                    last_live_log_at = now
                    d_out = data["data"]
                    e_out = d_out["engine"]
                    c_out = d_out["cabin"]
                    w_out = d_out["warnings"]
                    print(
                        f"[LIVE] lvars={data['lvarsCount']}/{len(LVAR_WATCHLIST)} rx={rx_rate:.1f}/s | "
                        f"TQ={e_out['torquePercent']:.1f}% ITT={e_out['ittCelsius']}C NG={e_out['ngPercent']:.1f}% "
                        f"FP={e_out['fuelPressurePsi']:.1f} OIL={e_out['oilTempCelsius']}C | "
                        f"CAB={c_out['pressurizationAlt']}ft DIFF={c_out['pressurizationDiffPsi']:.1f}PSI | "
                        f"INERT={int(d_out['deice']['inertialSep'])} MW={int(w_out['masterWarning'])} MC={int(w_out['masterCaution'])}",
                        flush=True,
                    )
            except Exception as e:
                print(f"[Telemetry] Erreur: {e}")
            next_poll = time.monotonic() + POLL_INTERVAL_SEC
        else:
            sleep_for = min(0.004, max(0.0005, next_poll - now)) if clients else 0.01
            cmd_event.wait(timeout=sleep_for)
            cmd_event.clear()

async def ws_handler(websocket):
    clients.add(websocket)
    peer = getattr(websocket, "remote_address", ("?",))[0]
    print(f"[WS] Tablette connectee depuis {peer} ({len(clients)} client(s))", flush=True)
    try:
        with telemetry_lock:
            initial = latest_telemetry_json
        if initial:
            await websocket.send(initial)
        async for message in websocket:
            data = json.loads(message)
            msg_type = data.get("type")
            if msg_type == "ping":
                await websocket.send(json.dumps({
                    "type": "pong",
                    "version": BRIDGE_VERSION,
                    "ts": data.get("ts"),
                    "wasmReady": bool(bridge.mf_ready),
                    "mfPongOk": bool(bridge.mf_pong_ok),
                    "lvarsActive": bool(bridge.lvars_ready),
                    "lvarsCount": bridge.lvar_received_count(),
                    "fastActive": bool(bridge.fast_active),
                }))
            elif msg_type == "get_telemetry":
                with telemetry_lock:
                    snap = latest_telemetry_json
                if snap:
                    await websocket.send(snap)
            elif msg_type == "rpn":
                rpn = data.get("rpn", "")
                if rpn:
                    lines = [ln.strip() for ln in rpn.splitlines() if ln.strip()]
                    if not (lines and all(HIGH_FREQ_RPN_RE.match(ln) for ln in lines)):
                        print(f"[CMD] {rpn.replace(chr(10), ' | ')}", flush=True)
                    cmd_queue.put(rpn)
                    cmd_event.set()
            elif msg_type == "key":
                key_ev = data.get("key", "")
                if key_ev:
                    print(f"[KEY] Evenement clavier ignore (utiliser RPN/K-Event): {key_ev}", flush=True)
    except websockets.exceptions.ConnectionClosed:
        pass
    except Exception as e:
        print(f"[WS ERR] {e}", flush=True)
    finally:
        clients.discard(websocket)
        print(f"[WS] Client deconnecte ({len(clients)} client(s))", flush=True)

async def broadcast_loop():
    last_sent = None
    while True:
        if telemetry_async_event is not None:
            await telemetry_async_event.wait()
            telemetry_async_event.clear()
        else:
            await asyncio.sleep(POLL_INTERVAL_SEC)
        if clients:
            with telemetry_lock:
                payload = latest_telemetry_json
            if payload and payload != last_sent:
                last_sent = payload
                await asyncio.gather(*(c.send(payload) for c in list(clients)), return_exceptions=True)

async def main():
    global main_loop, telemetry_async_event
    main_loop = asyncio.get_running_loop()
    telemetry_async_event = asyncio.Event()
    bridge.connect_sim()
    bridge.start_fast_reader()
    bridge.start_lvar_reader()
    threading.Thread(target=sim_worker, daemon=True).start()

    ensure_firewall_rule()
    ips = get_local_ips()
    ip = ips[0]
    ssl_ctx = build_ssl_context(ips)
    print("=" * 64)
    print(f"  Android Remote Cockpit — TBM 850 Bridge v{BRIDGE_VERSION} pret !")
    print(f"  IP a saisir sur la tablette : {ip}")
    if len(ips) > 1:
        print(f"  Autres IP detectees sur PC  : {', '.join(ips[1:])}")
    if has_local_web_app():
        print("  Application locale integree : ACTIVE (dossier web/)")
        if ssl_ctx:
            print(f"  Ouvrez sur tablette / PC (HTTP, simple)  : http://{ip}:{WS_PORT}")
            print(f"  Ouvrez sur tablette / PC (HTTPS, PWA)    : https://{ip}:{PORT}")
            print("  (En HTTPS, acceptez le certificat local une premiere fois.)")
        else:
            print(f"  Ouvrez sur tablette / PC : http://{ip}:{PORT}")
    elif ssl_ctx:
        print(f"  Mode recommande (WSS)  : port {PORT} (HTTPS)")
        print(f"  Mode secours (WS)      : port {WS_PORT} (sans certificat)")
        print(f"  1re fois sur tablette  : ouvrez https://{ip}:{PORT}")
        print("  puis appuyez sur Avance -> Continuer pour accepter le certificat.")
    else:
        print(f"  Mode WS actif          : port {PORT}")
    print("=" * 64)
    process_req = make_http_handler()
    try:
        async with contextlib.AsyncExitStack() as stack:
            await stack.enter_async_context(
                websockets.serve(
                    ws_handler, "0.0.0.0", PORT,
                    ssl=ssl_ctx, process_request=process_req, compression=None
                )
            )
            if ssl_ctx is not None:
                try:
                    await stack.enter_async_context(
                        websockets.serve(
                            ws_handler, "0.0.0.0", WS_PORT,
                            process_request=process_req, compression=None
                        )
                    )
                except OSError as ws_err:
                    print(f"[WS:{WS_PORT}] Port {WS_PORT} occupe ({ws_err}) - wss://{PORT} actif.")
            await broadcast_loop()
    except OSError as e:
        if getattr(e, "winerror", None) == 10048 or getattr(e, "errno", None) in (98, 10048):
            print(f"[ERREUR] Le port {PORT} est deja utilise par une autre fenetre du pont !")
            print("Fermez l'ancienne fenetre noire puis relancez Lancer_Bridge_TBM850.bat.")
        else:
            raise

def disable_windows_quick_edit():
    if os.name != "nt":
        return
    try:
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.GetStdHandle(-10)  # STD_INPUT_HANDLE
        mode = ctypes.c_uint32()
        if kernel32.GetConsoleMode(handle, ctypes.byref(mode)):
            # Desactive ENABLE_QUICK_EDIT_MODE (0x0040) pour eviter que cliquer dans le CMD ne gele Python
            new_mode = (mode.value & ~0x0040) | 0x0080
            kernel32.SetConsoleMode(handle, new_mode)
    except Exception:
        pass

if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(line_buffering=True)
        except Exception:
            pass
    disable_windows_quick_edit()
    asyncio.run(main())
`;

export const MSFS_BRIDGE_BAT = `@echo off
title Android Remote Cockpit (TBM 850) - Bridge v3.13 MSFS 2024 (Local App + WSS/WS)
cd /d "%~dp0"

echo Verification du pont precedent sur les ports 8765/8766...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'python*' -and $_.CommandLine -like '*tbm850_bridge.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1

echo Verification du pare-feu Windows (ports 8765, 8766 et python.exe)...
powershell -NoProfile -Command "Get-NetFirewallApplicationFilter -Program '*python*' -ErrorAction SilentlyContinue | Get-NetFirewallRule | Where-Object { $_.Action -eq 'Block' -and $_.Direction -eq 'Inbound' } | Remove-NetFirewallRule -ErrorAction SilentlyContinue" >nul 2>&1

netsh advfirewall firewall show rule name="ARC_TBM850_Bridge_8765" >nul 2>&1
if not errorlevel 1 goto :check8766
netsh advfirewall firewall add rule name="ARC_TBM850_Bridge_8765" dir=in action=allow protocol=TCP localport=8765 profile=any >nul 2>&1
if not errorlevel 1 goto :check8766
powershell -NoProfile -Command "Start-Process netsh -ArgumentList 'advfirewall','firewall','add','rule','name=ARC_TBM850_Bridge_8765','dir=in','action=allow','protocol=TCP','localport=8765','profile=any' -Verb RunAs -Wait" >nul 2>&1

:check8766
netsh advfirewall firewall show rule name="ARC_TBM850_Bridge_8766" >nul 2>&1
if not errorlevel 1 goto :deps
netsh advfirewall firewall add rule name="ARC_TBM850_Bridge_8766" dir=in action=allow protocol=TCP localport=8766 profile=any >nul 2>&1
if not errorlevel 1 goto :deps
powershell -NoProfile -Command "Start-Process netsh -ArgumentList 'advfirewall','firewall','add','rule','name=ARC_TBM850_Bridge_8766','dir=in','action=allow','protocol=TCP','localport=8766','profile=any' -Verb RunAs -Wait" >nul 2>&1

:deps
echo Verification des dependances Python...
python -m pip install -q SimConnect websockets cryptography
echo.
echo Demarrage du pont TBM 850 v3.13 (Application locale + ports 8765/8766)...
python tbm850_bridge.py
echo.
pause
`;
