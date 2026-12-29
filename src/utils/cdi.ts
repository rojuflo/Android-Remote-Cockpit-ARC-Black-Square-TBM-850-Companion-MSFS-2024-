export type CdiSource = 'GPS' | 'NAV1' | 'NAV2';

export function normalizeCdiSource(source: string | undefined | null): CdiSource {
  if (source === 'NAV1' || source === 'VOR1') return 'NAV1';
  if (source === 'NAV2' || source === 'VOR2') return 'NAV2';
  return 'GPS';
}

/**
 * Computes the next Autopilot NAV source transition (GPS -> NAV1 -> NAV2 -> GPS)
 * using separate single-event SimConnect K-Events (TOGGLE_GPS_DRIVES_NAV1 / AP_NAV_SELECT_SET)
 * without altering the EFIS EHSI course or CRS rotary encoder selection.
 */
export function nextCdiTransition(current: string): { next: CdiSource; rpn: string } {
  const normalized = normalizeCdiSource(current);
  if (normalized === 'GPS') {
    return {
      next: 'NAV1',
      rpn: '(>K:TOGGLE_GPS_DRIVES_NAV1)\n1 (>K:AP_NAV_SELECT_SET)',
    };
  }
  if (normalized === 'NAV1') {
    return {
      next: 'NAV2',
      rpn: '(>H:EHSI_NavSource)\n2 (>K:AP_NAV_SELECT_SET)',
    };
  }
  return {
    next: 'GPS',
    rpn: '(>K:TOGGLE_GPS_DRIVES_NAV1)',
  };
}
