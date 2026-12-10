export function priceInKopecks(minutes, hourlyRateInKopecks) {
  if (!Number.isFinite(minutes) || minutes < 0) throw new RangeError('Invalid duration');
  if (!Number.isSafeInteger(hourlyRateInKopecks) || hourlyRateInKopecks < 0) throw new RangeError('Invalid rate');
  return Math.round(minutes * hourlyRateInKopecks / 60);
}
