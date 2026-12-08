export const METHOD_VERSION = "1.0";
export const THRESHOLDS = Object.freeze({ cloudCover: 12.5, qualifying: 0.3, clear: 0.8, completeness: 0.75, darknessAltitude: -18 });
const DAY = 86_400_000;
const rad = value => value * Math.PI / 180;
const deg = value => value * 180 / Math.PI;

export function solarAltitude(timestamp, latitude, longitude) {
  const d = new Date(timestamp), jd = d.getTime() / DAY + 2440587.5, t = (jd - 2451545) / 36525;
  const l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t), eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c = Math.sin(rad(m)) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(rad(2 * m)) * (0.019993 - 0.000101 * t) + Math.sin(rad(3 * m)) * 0.000289;
  const omega = 125.04 - 1934.136 * t, lambda = l0 + c - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const epsilon = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(rad(omega));
  const declination = Math.asin(Math.sin(rad(epsilon)) * Math.sin(rad(lambda)));
  const y = Math.tan(rad(epsilon) / 2) ** 2;
  const equation = 4 * deg(y * Math.sin(2 * rad(l0)) - 2 * eccentricity * Math.sin(rad(m)) + 4 * eccentricity * y * Math.sin(rad(m)) * Math.cos(2 * rad(l0)) - 0.5 * y * y * Math.sin(4 * rad(l0)) - 1.25 * eccentricity * eccentricity * Math.sin(2 * rad(m)));
  const utcMinutes = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
  const solarMinutes = (utcMinutes + equation + 4 * longitude + 1440) % 1440, hourAngle = rad(solarMinutes / 4 - 180);
  return deg(Math.asin(Math.sin(rad(latitude)) * Math.sin(declination) + Math.cos(rad(latitude)) * Math.cos(declination) * Math.cos(hourAngle)));
}

const dateParts = (timestamp, timezone) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(timestamp).map(part => [part.type, part.value]));
export const localDate = (timestamp, timezone) => { const p = dateParts(timestamp, timezone); return `${p.year}-${p.month}-${p.day}`; };

function crossing(start, end, latitude, longitude, target, descending) {
  let left = start, leftValue = solarAltitude(left, latitude, longitude) - target;
  for (let right = start + 600_000; right <= end; right += 600_000) {
    const rightValue = solarAltitude(right, latitude, longitude) - target;
    if ((descending && leftValue > 0 && rightValue <= 0) || (!descending && leftValue < 0 && rightValue >= 0)) {
      let low = left, high = right;
      for (let i = 0; i < 24; i++) { const mid = (low + high) / 2, v = solarAltitude(mid, latitude, longitude) - target; if ((v > 0) === descending) low = mid; else high = mid; }
      return (low + high) / 2;
    }
    left = right; leftValue = rightValue;
  }
  return null;
}

export function darknessInterval(eveningDate, latitude, longitude, timezone) {
  const localSolarNoon = Date.parse(`${eveningDate}T12:00:00Z`) - longitude / 15 * 3_600_000;
  const start = localSolarNoon - 2 * 3_600_000, end = localSolarNoon + 30 * 3_600_000;
  const evening = crossing(start, end, latitude, longitude, THRESHOLDS.darknessAltitude, true);
  if (evening === null || localDate(evening, timezone) !== eveningDate) return null;
  const morning = crossing(evening + 30 * 60_000, end, latitude, longitude, THRESHOLDS.darknessAltitude, false);
  return morning === null ? null : { start: evening, end: morning };
}

export function classifyNights(hourly, location, timezone, startDate, endDate) {
  const samples = new Map();
  for (const [i, stamp] of hourly.time.entries()) {
    const timestamp = Date.parse(`${stamp}Z`), cloud = hourly.cloud_cover[i];
    if (Number.isFinite(timestamp)) samples.set(timestamp, Number.isFinite(cloud) && cloud >= 0 && cloud <= 100 ? cloud : null);
  }
  const nights = [], cursor = new Date(`${startDate}T12:00:00Z`), last = new Date(`${endDate}T12:00:00Z`);
  while (cursor <= last) {
    const date = cursor.toISOString().slice(0, 10), interval = darknessInterval(date, location.latitude, location.longitude, timezone);
    if (interval) {
      let expected = 0;
      const present = [];
      for (let t = Math.ceil(interval.start / 3_600_000) * 3_600_000; t < interval.end; t += 3_600_000) {
        expected++;
        if (samples.has(t) && Number.isFinite(samples.get(t))) present.push(samples.get(t));
      }
      expected = Math.max(1, expected);
      if (present.length / expected < THRESHOLDS.completeness) nights.push({ date, eligible: true, used: false, expected, available: present.length, clearFraction: null, classification: "missing" });
      else {
        const clearFraction = Math.min(1, present.filter(value => value <= THRESHOLDS.cloudCover).length / present.length);
        const classification = clearFraction >= THRESHOLDS.clear ? "clear" : clearFraction >= THRESHOLDS.qualifying ? "mostly clear" : "below threshold";
        nights.push({ date, eligible: true, used: true, expected, available: present.length, clearFraction, classification });
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return nights;
}

export function aggregateNights(nights, minimumClearFraction = THRESHOLDS.qualifying) {
  const used = nights.filter(n => n.used), qualifying = used.filter(n => n.clearFraction >= minimumClearFraction);
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, total: 0, qualifying: 0, percentage: null })), years = {};
  for (const night of nights) {
    const [year, month] = night.date.split("-").map(Number);
    if (!years[year]) years[year] = Array.from({ length: 12 }, () => ({ qualifying: 0, observed: 0 }));
    const cell = years[year][month - 1];
    if (night.used) { cell.observed++; months[month - 1].total++; if (night.clearFraction >= minimumClearFraction) { cell.qualifying++; months[month - 1].qualifying++; } }
  }
  for (const month of months) month.percentage = month.total ? month.qualifying / month.total : null;
  return { nights, observed: used.length, qualifying: qualifying.length, excluded: nights.filter(n => !n.used).length, annualized: used.length ? qualifying.length / used.length * 365.25 : null, share: used.length ? qualifying.length / used.length : null, months, years };
}
