import { aggregateNights, classifyNights, METHOD_VERSION, THRESHOLDS } from "./core.js";

const DEFAULT = { name: "Winnipeg, Manitoba", latitude: 49.8951, longitude: -97.1384, timezone: "America/Winnipeg" };
const $ = selector => document.querySelector(selector);
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const ui = { search: $("#place-search"), suggestions: $("#suggestions"), selected: $("#selected-place"), lat: $("#latitude"), lon: $("#longitude"), source: $("#source"), periodStart: $("#period-start"), periodEnd: $("#period-end"), clearOnly: $("#clear-only"), status: $("#status"), results: $("#results") };
let location = { ...DEFAULT }, requestId = 0;
const MIN_YEAR = 1940;
const LATEST_SELECTABLE_YEAR = new Date().getFullYear();
const DEFAULT_END_YEAR = LATEST_SELECTABLE_YEAR - 1;
const DEFAULT_START_YEAR = DEFAULT_END_YEAR - 4;
const NORTH_AMERICAN_COUNTRIES = new Set("CA US MX GL BM PM BZ CR GT HN NI PA SV AG AI AW BB BL BQ BS CU CW DM DO GD GP HT JM KN KY LC MF MQ MS PR SX TC TT VC VG VI".split(" "));

function initializeYearOptions() {
  for (let year = LATEST_SELECTABLE_YEAR; year >= MIN_YEAR; year--) {
    for (const select of [ui.periodStart, ui.periodEnd]) {
      const option = document.createElement("option");
      option.value = String(year);
      option.textContent = String(year);
      select.append(option);
    }
  }
  ui.periodStart.value = String(DEFAULT_START_YEAR);
  ui.periodEnd.value = String(DEFAULT_END_YEAR);
}

function queryState() {
  const params = new URLSearchParams(locationSearch());
  const lat = Number(params.get("lat")), lon = Number(params.get("lon"));
  if (params.has("lat") && params.has("lon") && validCoordinates(lat, lon)) location = { name: params.get("name") || "Selected coordinates", latitude: lat, longitude: lon, timezone: params.get("tz") || "" };
  ui.source.value = params.get("source") === "open-meteo" ? "open-meteo" : localStorage.getItem("weather-source") || "open-meteo";
  ui.clearOnly.checked = params.get("clearOnly") === "1";
  const startYear = Number(params.get("startYear")), endYear = Number(params.get("endYear"));
  if (Number.isInteger(startYear) && Number.isInteger(endYear) && startYear >= MIN_YEAR && startYear <= endYear && endYear <= LATEST_SELECTABLE_YEAR) {
    ui.periodStart.value = String(startYear);
    ui.periodEnd.value = String(endYear);
  }
}
function locationSearch() { return window.location.search; }
function validCoordinates(lat, lon) { return Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lon) && lon >= -180 && lon <= 180; }
function setStatus(message, type = "loading") { ui.status.textContent = message; ui.status.className = `status ${type}`; ui.status.hidden = false; }
function coordinatesLabel(loc = location) { return `${Math.abs(loc.latitude).toFixed(4)}° ${loc.latitude >= 0 ? "N" : "S"}, ${Math.abs(loc.longitude).toFixed(4)}° ${loc.longitude >= 0 ? "E" : "W"}`; }
function updateUrl() {
  const params = new URLSearchParams({ lat: String(location.latitude), lon: String(location.longitude), name: location.name, source: ui.source.value, startYear: ui.periodStart.value, endYear: ui.periodEnd.value, clearOnly: ui.clearOnly.checked ? "1" : "0" });
  if (location.timezone) params.set("tz", location.timezone);
  history.replaceState(null, "", `${window.location.pathname}?${params}`);
}
async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Service returned ${response.status}. Please retry.`);
  const data = await response.json();
  if (data.error) throw new Error(data.reason || "The weather service could not provide this data.");
  return data;
}
async function findTimezone(loc) {
  if (loc.timezone) return loc.timezone;
  const params = new URLSearchParams({ latitude: loc.latitude, longitude: loc.longitude, current: "temperature_2m", timezone: "auto", forecast_days: 1 });
  const data = await fetchJson(`https://api.open-meteo.com/v1/forecast?${params}`);
  return data.timezone || "UTC";
}
async function weatherData(loc, startYear, endYear) {
  const timezone = await findTimezone(loc), start = `${startYear}-01-01`, selectedEnd = `${endYear}-12-31`;
  const latestAvailable = new Date(Date.now() - 5 * 86_400_000).toISOString().slice(0, 10);
  const end = selectedEnd > latestAvailable ? latestAvailable : selectedEnd;
  if (end < start) throw new Error("No historical observations are available for the selected period yet.");
  const key = `${loc.latitude},${loc.longitude},${start},${end}`;
  let saved;
  try { saved = JSON.parse(localStorage.getItem(`weather:${key}`) || "null"); } catch { saved = null; }
  if (saved && Date.now() - saved.savedAt < 7 * 86_400_000) return { payload: saved.payload, timezone };
  const params = new URLSearchParams({ latitude: loc.latitude, longitude: loc.longitude, start_date: start, end_date: end, hourly: "cloud_cover", timezone: "UTC" });
  const payload = await fetchJson(`https://archive-api.open-meteo.com/v1/archive?${params}`);
  if (!payload.hourly?.time?.length || !payload.hourly.cloud_cover) throw new Error("Open-Meteo returned no hourly cloud-cover observations for this location and date range.");
  const value = { payload, timezone };
  try { localStorage.setItem(`weather:${key}`, JSON.stringify({ savedAt: Date.now(), payload })); } catch { /* Results remain usable if browser storage is full or disabled. */ }
  return value;
}

function render(aggregate, meta, loc) {
  const { start, end, timezone, provider, clearOnly } = meta;
  const nightLabel = clearOnly ? "Clear nights only" : "Clear or mostly clear";
  $("#location-title").textContent = loc.name; $("#coordinate-label").textContent = coordinatesLabel(loc);
  $("#period-label").textContent = `${start} — ${end}`;
  $("#annual-label").textContent = nightLabel.toUpperCase();
  $("#share-label").textContent = clearOnly ? "CLEAR NIGHT SHARE" : "NIGHTS MEETING THRESHOLD";
  $("#below-label").textContent = clearOnly ? "below 80% clear-night threshold" : "below 30% qualifying threshold";
  $("#annual-value").textContent = aggregate.annualized === null ? "—" : aggregate.annualized.toFixed(1);
  $("#share-value").textContent = aggregate.share === null ? "—" : `${(aggregate.share * 100).toFixed(1)}%`;
  $("#share-bar").style.width = `${(aggregate.share || 0) * 100}%`;
  $("#below-value").textContent = aggregate.share === null ? "—" : `${((1 - aggregate.share) * 100).toFixed(1)}%`;
  $("#observed-value").textContent = aggregate.observed.toLocaleString(); $("#excluded-value").textContent = aggregate.excluded.toLocaleString();
  renderMonths(aggregate.months, start, end, clearOnly); renderYears(aggregate.years, start, end, clearOnly);
  const partial = Object.keys(aggregate.years).some(y => { const year = aggregate.years[y]; const available = year.filter(m => m.observed > 0).length; return available > 0 && available < 12; });
  const activeMetric = clearOnly ? `The clear-only checkbox is on: nights with at least ${THRESHOLDS.clear * 100}% of eligible hours at or below ${THRESHOLDS.cloudCover}% cloud cover count as opportunities.` : `Clear or mostly clear nights qualify at ${THRESHOLDS.qualifying * 100}% or more of eligible hours at or below ${THRESHOLDS.cloudCover}% cloud cover.`;
  const monthlyDescription = clearOnly ? "clear-night threshold" : "clear-or-mostly-clear threshold";
  $("#method-copy").innerHTML = `<p><strong>${escapeHtml(provider)}</strong> hourly cloud-cover data (${escapeHtml(meta.model)}). Variable: cloud_cover in percent; timestamps are normalized to UTC. Open-Meteo selects the historical model automatically for this request; exact model and grid resolution are not exposed in this response. Returned date range: ${start} to ${end}. Coordinates: ${coordinatesLabel(loc)}; timezone: ${escapeHtml(timezone)}.</p><p>For each local evening date, eligible samples run from the Sun crossing below −18° altitude through its next morning crossing above −18° (astronomical darkness). Solar altitude is calculated with the NOAA solar position equations. Eligible hourly samples at or below ${THRESHOLDS.cloudCover}% cloud cover count as clear. At least ${(THRESHOLDS.completeness * 100).toFixed(0)}% of expected samples must be present; otherwise the night is excluded for missing data. At least ${(THRESHOLDS.qualifying * 100).toFixed(0)}% clear samples qualifies as clear or mostly clear; ${(THRESHOLDS.clear * 100).toFixed(0)}% or more is classified clear. ${activeMetric} Monthly percentages pool nights meeting the ${monthlyDescription} and all observed nights by calendar month across the full selected period; the year-by-month table shows the individual annual counts. The annualized estimate is selected-threshold share × 365.25.</p><p>${aggregate.nights.length.toLocaleString()} eligible darkness intervals: ${aggregate.observed.toLocaleString()} used and ${aggregate.excluded.toLocaleString()} excluded for missing data. ${partial ? "Partial years are marked in the table." : ""} Nights without astronomical darkness are omitted. Missing hourly samples are never treated as clear.</p><p>Modelled gridded cloud cover can differ from local conditions. This estimate does not account for other imaging conditions.</p><p>Method v${METHOD_VERSION}; source metadata and classifications are recomputed for this location.</p>`;
  ui.results.hidden = false; ui.status.hidden = true;
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function renderMonths(months, start, end, clearOnly) {
  const criterion = clearOnly ? `clear-night threshold (at least ${THRESHOLDS.clear * 100}% clear hours)` : "clear-or-mostly-clear definition";
  $("#monthly-context").textContent = `Pooled monthly share of observed nights meeting the ${criterion} across ${start} to ${end}.`;
  $("#monthly-chart").setAttribute("aria-label", `Monthly share meeting the ${criterion}`);
  $("#monthly-chart").innerHTML = months.map(item => { const pct = item.percentage === null ? 0 : item.percentage * 100; const hint = item.percentage === null ? "No observations" : `${item.qualifying} of ${item.total} nights, ${pct.toFixed(1)}%`; return `<div class="month-column" title="${MONTHS[item.month - 1]}: ${hint}"><div class="bar-track" aria-hidden="true"><span class="bar-rest" style="height:${100 - pct}%"></span><span class="bar-clear" style="height:${pct}%"></span></div><span class="month-label">${MONTHS[item.month - 1]}</span><span class="month-pct">${item.percentage === null ? "—" : `${pct.toFixed(0)}%`}</span></div>`; }).join("");
  const nightCountLabel = clearOnly ? "Clear nights" : "Qualifying nights";
  $("#month-table-wrap").innerHTML = `<table class="accessible-table"><caption>Pooled ${nightCountLabel.toLowerCase()} and observed nights by month from ${start} to ${end}</caption><thead><tr><th>Month</th>${months.map(m => `<th>${MONTHS[m.month - 1]}</th>`).join("")}</tr></thead><tbody><tr><th>${nightCountLabel}</th>${months.map(m => `<td>${m.total ? m.qualifying : "—"}</td>`).join("")}</tr><tr><th>Observed nights</th>${months.map(m => `<td>${m.total || "—"}</td>`).join("")}</tr></tbody></table>`;
}
function renderYears(years, start, end, clearOnly) {
  const labels = Object.keys(years).sort(), header = `<thead><tr><th scope="col">Year</th>${MONTHS.map(m => `<th scope="col">${m}</th>`).join("")}<th scope="col">Total</th></tr></thead>`;
  const rows = labels.map(year => { const cells = years[year], observed = cells.reduce((sum, c) => sum + c.observed, 0), total = cells.reduce((sum, c) => sum + c.qualifying, 0), partial = start > `${year}-01-01` || end < `${year}-12-31`; return `<tr><th scope="row">${year}${partial ? "*" : ""}</th>${cells.map(c => `<td>${c.observed ? c.qualifying : "—"}</td>`).join("")}<td><strong>${observed ? total : "—"}</strong></td></tr>`; }).join("");
  const title = clearOnly ? `Count of clear nights (at least ${THRESHOLDS.clear * 100}% clear hours) by calendar month and year` : "Count of qualifying nights by calendar month and year";
  $("#year-table-title").textContent = clearOnly ? "Monthly clear nights only" : "Monthly qualifying nights";
  $("#year-table-wrap").innerHTML = `<table><caption>${title}</caption>${header}<tbody>${rows}</tbody></table><p class="table-footnote">* Partial calendar year. A dash means no observed nights.</p>`;
}

async function load() {
  const id = ++requestId, loc = { ...location };
  updateUrl(); ui.selected.textContent = `${loc.name} · ${coordinatesLabel(loc)}`; ui.results.hidden = true;
  const startYear = Number(ui.periodStart.value), endYear = Number(ui.periodEnd.value);
  setStatus(`Loading hourly cloud-cover history for ${startYear}–${endYear}…`);
  try {
    const { payload, timezone } = await weatherData(loc, startYear, endYear);
    if (id !== requestId) return;
    const times = payload.hourly.time, start = times[0].slice(0, 10), end = times.at(-1).slice(0, 10);
    const nights = classifyNights(payload.hourly, loc, timezone, start, end), clearOnly = ui.clearOnly.checked;
    const aggregate = aggregateNights(nights, clearOnly ? THRESHOLDS.clear : THRESHOLDS.qualifying);
    if (!aggregate.observed) throw new Error("There are no complete astronomical-darkness nights in the returned data. Try a different location or retry later.");
    render(aggregate, { start, end, timezone, provider: "Open-Meteo Historical Weather", model: payload.model || "Open-Meteo historical model data", clearOnly }, loc);
  } catch (error) { if (id === requestId) setStatus(error.message || "Unable to load historical data. Please retry.", "error"); }
}

async function searchPlaces() {
  const value = ui.search.value.trim(); if (value.length < 2) { setStatus("Enter at least two characters to search for a place.", "error"); return; }
  ui.results.hidden = true;
  setStatus("Searching North American places…");
  try {
    const params = new URLSearchParams({ name: value, count: 8, language: "en", format: "json" });
    const results = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
    const matches = (results.results || []).filter(item => NORTH_AMERICAN_COUNTRIES.has(item.country_code));
    if (!matches.length) { ui.suggestions.hidden = true; setStatus("No North American places found. Try another name or enter coordinates.", "error"); return; }
    ui.suggestions.innerHTML = matches.map((item, index) => `<button type="button" role="option" data-index="${index}"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml([item.admin1, item.country].filter(Boolean).join(", "))}</span></button>`).join("");
    ui.suggestions.hidden = false; ui.status.hidden = true;
    ui.suggestions.querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
      const item = matches[Number(button.dataset.index)]; location = { name: [item.name, item.admin1, item.country].filter(Boolean).join(", "), latitude: item.latitude, longitude: item.longitude, timezone: item.timezone || "" };
      ui.suggestions.hidden = true; load();
    }));
  } catch (error) { setStatus(error.message || "Place search failed. Please retry.", "error"); }
}

initializeYearOptions();
queryState();
if (!new URLSearchParams(locationSearch()).has("lat")) { const params = new URLSearchParams({ lat: DEFAULT.latitude, lon: DEFAULT.longitude, name: DEFAULT.name, source: ui.source.value, tz: DEFAULT.timezone }); history.replaceState(null, "", `?${params}`); }
ui.search.addEventListener("keydown", event => { if (event.key === "Enter") searchPlaces(); });
$("#search-button").addEventListener("click", searchPlaces);
$("#coordinate-button").addEventListener("click", async () => {
  const latitude = Number(ui.lat.value), longitude = Number(ui.lon.value);
  if (!ui.lat.value || !ui.lon.value || !validCoordinates(latitude, longitude)) { setStatus("Enter a latitude from −90 to 90 and a longitude from −180 to 180.", "error"); return; }
  location = { name: "Selected coordinates", latitude, longitude, timezone: "" }; ui.suggestions.hidden = true;
  try {
    const params = new URLSearchParams({ latitude, longitude, count: 1, language: "en", format: "json" }), reverse = await fetchJson(`https://geocoding-api.open-meteo.com/v1/reverse?${params}`);
    if (reverse.results?.[0]) { const item = reverse.results[0]; location.name = [item.name, item.admin1, item.country].filter(Boolean).join(", "); location.timezone = item.timezone || ""; }
  } catch { /* Coordinates remain usable if reverse geocoding is unavailable. */ }
  load();
});
ui.source.addEventListener("change", () => { localStorage.setItem("weather-source", ui.source.value); load(); });
ui.clearOnly.addEventListener("change", load);
ui.periodStart.addEventListener("change", () => { if (Number(ui.periodStart.value) > Number(ui.periodEnd.value)) ui.periodEnd.value = ui.periodStart.value; load(); });
ui.periodEnd.addEventListener("change", () => { if (Number(ui.periodEnd.value) < Number(ui.periodStart.value)) ui.periodStart.value = ui.periodEnd.value; load(); });
$("#refresh-button").addEventListener("click", () => { const prefix = `weather:${location.latitude},${location.longitude},`; for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) localStorage.removeItem(key); load(); });
load();
