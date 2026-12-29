const HPA_PER_INH = 33.8638866667;

export function formatBaroNumber(baroHpa: number, baroStd: boolean, inHg: boolean): string {
  if (baroStd) {
    return inHg ? '29.92' : '1013';
  }
  if (inHg) {
    if (Math.abs(baroHpa - 1013) < 0.05) return '29.92';
    return (baroHpa / HPA_PER_INH).toFixed(2);
  }
  return String(Math.round(baroHpa));
}

export function formatBaroDisplay(
  baroHpa: number,
  baroStd: boolean,
  inHg: boolean,
  options?: { stdPrefix?: boolean; unitSuffix?: boolean }
): string {
  const stdPrefix = options?.stdPrefix ?? true;
  const unitSuffix = options?.unitSuffix ?? true;
  const num = formatBaroNumber(baroHpa, baroStd, inHg);
  if (baroStd && stdPrefix) {
    return `STD ${num}`;
  }
  if (!unitSuffix) {
    return num;
  }
  return `${num} ${inHg ? 'inHg' : 'hPa'}`;
}
