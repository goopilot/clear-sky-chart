import test from "node:test";
import assert from "node:assert/strict";
import { aggregateNights, classifyNights, darknessInterval, solarAltitude } from "../core.js";

test("solar altitude is high near Winnipeg noon in summer", () => {
  const altitude = solarAltitude(Date.parse("2026-06-21T17:00:00Z"), 49.8951, -97.1384);
  assert.ok(altitude > 55 && altitude < 62, `altitude was ${altitude}`);
});
test("Winnipeg has a winter astronomical darkness interval", () => {
  const interval = darknessInterval("2026-01-10", 49.8951, -97.1384, "America/Winnipeg");
  assert.ok(interval);
  assert.ok(interval.end > interval.start);
  assert.equal(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Winnipeg", year: "numeric", month: "2-digit", day: "2-digit" }).format(interval.start), "2026-01-10");
});
test("Winnipeg midsummer is correctly excluded without astronomical darkness", () => {
  assert.equal(darknessInterval("2026-06-21", 49.8951, -97.1384, "America/Winnipeg"), null);
});
test("high latitude summer with no astronomical darkness is omitted", () => {
  assert.equal(darknessInterval("2026-06-21", 69.6, -133, "America/Inuvik"), null);
});
test("aggregates qualifying share and leaves unavailable monthly values null", () => {
  const result = aggregateNights([
    { date: "2024-01-01", used: true, clearFraction: 0.8 },
    { date: "2024-01-02", used: true, clearFraction: 0.3 },
    { date: "2024-01-03", used: true, clearFraction: 0.2 },
    { date: "2024-01-04", used: false, clearFraction: null }
  ]);
  assert.equal(result.qualifying, 2);
  assert.equal(result.observed, 3);
  assert.equal(result.excluded, 1);
  assert.equal(result.months[0].percentage, 2 / 3);
  assert.equal(result.months[1].percentage, null);
});
test("clear-only aggregation counts nights with at least 80% clear samples", () => {
  const result = aggregateNights([
    { date: "2025-01-01", used: true, clearFraction: 0.9 },
    { date: "2025-01-02", used: true, clearFraction: 0.79 },
    { date: "2025-01-03", used: true, clearFraction: 0.3 }
  ], 0.8);
  assert.equal(result.observed, 3);
  assert.equal(result.qualifying, 1);
  assert.equal(result.share, 1 / 3);
  assert.equal(result.months[0].qualifying, 1);
});
test("night classification counts cloud cutoff and excludes insufficient samples", () => {
  const location = { latitude: 49.8951, longitude: -97.1384 }, timezone = "America/Winnipeg", date = "2026-01-10";
  const interval = darknessInterval(date, location.latitude, location.longitude, timezone);
  const times = [], cloud_cover = [];
  for (let t = Math.ceil(interval.start / 3_600_000) * 3_600_000; t < interval.end; t += 3_600_000) { times.push(new Date(t).toISOString().slice(0, 19)); cloud_cover.push(10); }
  const full = classifyNights({ time: times, cloud_cover }, location, timezone, date, date);
  assert.equal(full[0].classification, "clear");
  const sparse = classifyNights({ time: times.slice(0, 1), cloud_cover: [10] }, location, timezone, date, date);
  assert.equal(sparse[0].classification, "missing");
});
