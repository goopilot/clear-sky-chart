# Clear Sky Chart — Product Requirements

## 1. Purpose

Build a web application that estimates historical astrophotography opportunities from nighttime cloud-cover data. The experience should be similar to Astro ARO's [Sky Stats](https://astroaro.fr/sky-stats), with Winnipeg, Manitoba as the default location and support for user-selected locations throughout North America.

The chart is an estimate of cloud conditions, not a guarantee that a night is usable for imaging. It must state the method and data limitations wherever results are shown.

## 2. Goals and scope

### Goals

- Show the annualized number and share of potentially clear imaging nights for a location.
- Show seasonal/monthly patterns and historical year-by-month counts.
- Let users select an inclusive calendar-year analysis period.
- Let users search for a North American place or enter coordinates.
- Let users choose a weather data source from a dropdown. Initially offer Open-Meteo Historical Weather (the source used by the reference page). The selection control and data layer should support adding providers later.
- Default to Winnipeg, Manitoba (49.8951° N, 97.1384° W).
- Make the calculation, time window, and limitations understandable and reproducible.

### Out of scope for the initial release

- Forecasting the weather for a future date or providing alerts.
- Declaring a night definitively suitable for astrophotography.
- Measuring light pollution, sky brightness, transparency, seeing, smoke, aurora, moon interference, equipment availability, or observatory safety.
- Provider integrations that are not actually implemented. In particular, do not list IPMA as a selectable weather source based only on the reference page's link to it; it is not used to calculate that page's statistics.

## 3. Users and primary workflow

An astrophotographer wants to compare how often a location has cloud-free time during the dark part of the night.

1. Open the chart and see Winnipeg's results by default.
2. Search a city, town, region, or named place in North America, or enter latitude and longitude.
3. Select the weather source (Open-Meteo Historical Weather for the first release).
4. Select a start and end year; the requested period always starts January 1 and ends December 31.
5. Review the annual estimate, monthly distribution pooled across the selected period, and year/month breakdown.
6. Change location, period, or source and see results refresh with the selected settings clearly identified.

## 4. Functional requirements

### 4.1 Location selection

- Initialize the page with Winnipeg, Manitoba and display its coordinates.
- Provide a searchable location input with suggestions and an explicit selection action. Searches must support Canada, the United States, and Mexico, including territories/regions in North America that the geocoder supports.
- Provide latitude/longitude entry for locations not found by name. Validate latitude in [-90, 90] and longitude in [-180, 180], and identify the resolved place when possible.
- Store the selected location in the page URL so it can be bookmarked/shared. A location should be represented by coordinates, not only a potentially ambiguous place name.
- Store the selected start and end years in the URL. Default to the latest five complete calendar years; allow year selection from 1940 through the current calendar year.
- Provide an optional, unchecked-by-default **Count clear nights only** checkbox below the selected place name and coordinates. Store the checkbox state in the URL so filtered results can be shared.
- Treat selected years as full calendar-year boundaries: January 1 of the start year through December 31 of the end year. For the current year, use only historical data available from the provider and clearly show the actual returned date range and partial-year status.
- Preserve the current location when the weather source is changed.
- Handle zero results, ambiguous search results, invalid coordinates, and locations outside supported geographic/data coverage with clear messages.

### 4.2 Weather source selection

- Provide a labeled dropdown named **Weather source**.
- Initial option: **Open-Meteo Historical Weather**. Show the provider name in the results and methodology/source notes.
- Each provider adapter must declare its available date range, variables, units, spatial resolution (if documented), and missing-data behavior. Do not imply provider equivalence when methods or coverage differ.
- If a provider does not cover the selected location/date range or fails, explain the issue and allow retry or provider/location change. Do not silently substitute another provider.
- Keep source selection and the selected year range in the URL; persist the user's last source selection locally.

### 4.3 Summary metrics

For the selected location and source, show:

- **Clear or mostly clear nights per year** by default; when the strict checkbox is selected, show **clear nights per year** instead. Both are annualized from adequately observed nights.
- **Share of nights meeting the threshold** and the complementary share below it.
- Provide a **Count clear nights only** checkbox that switches the threshold from qualifying (at least 30% clear hours) to clear (at least 80% clear hours) for the annualized estimate, share, monthly chart, and year-by-month counts. Keep all adequately observed nights in the denominator.
- Describe this as a clear-cloud criterion, not a guarantee that all astrophotography conditions are ready.
- Number of observed nights and exact first/last dates included.
- A short definition adjacent to the metrics. Label all values as historical estimates.

### 4.4 Charts and tables

- A monthly chart shows the percentage of nights in each month that meet the clear-or-mostly-clear criterion, with the remaining percentage visible for context.
- Pool monthly percentages across all included years in the selected period, rather than showing only the latest year or averaging yearly percentages.
- When **Count clear nights only** is checked, use the 80% clear-night threshold in the monthly chart and its tabular equivalent.
- A year-by-month table shows qualifying night counts for each calendar year and month. Partial years must be visibly identified and must not be presented as full-year totals.
- Include accessible chart labels/tooltips and a tabular equivalent for chart data.
- Explain that month percentages are pooled from all included nights across the selected period, rather than averaged across years.

## 5. Calculation and data requirements

### 5.1 Definitions and defaults

Use these initial thresholds, matching the reference site's stated night categories:

- A **clear hour** has cloud cover at or below **12.5%**.
- A **clear night** has at least **80%** of eligible dark-time samples clear.
- A **mostly clear night** has at least **30%** and less than **80%** of eligible dark-time samples clear.
- A **qualifying night** for the headline and monthly opportunity metrics is clear or mostly clear: at least **30%** of eligible dark-time samples clear.
- A night below 30% is shown as below threshold, not counted as an opportunity.

The thresholds are product definitions, not official meteorological classifications. Keep them centralized/configurable for future preference controls; changing thresholds must be reflected in labels and metadata.

### 5.2 What counts as nighttime

- Use astronomical darkness (Sun altitude at or below -18°) as the default eligible imaging window. This is more directly relevant to deep-sky astrophotography than ordinary sunset-to-sunrise and must be explained in the methodology.
- Use a reliable astronomy calculation/library or a documented source for twilight times. Convert samples and window boundaries consistently, accounting for the location's time zone and daylight-saving transitions.
- Assign each overnight interval to its local evening date. The interval runs from the start of astronomical darkness on that evening until the end of astronomical darkness on the following morning. Handle high-latitude dates where astronomical darkness does not occur or does not cross midnight; exclude those dates from eligible-night denominators and disclose the exclusion.
- If a chosen source does not provide hourly samples or compatible times, adapt its data explicitly and document the method; do not silently mix definitions across sources.

### 5.3 Night classification

- For each eligible night, compute the fraction of eligible hourly samples that meet the cloud-cover cutoff.
- Classify using the thresholds above. Cap the fraction at 100% and do not count missing samples as clear.
- Define a minimum completeness rule before counting a night (initial default: at least 75% of expected hourly samples). Exclude nights below that rule from the denominator and report how many were excluded for missing data.
- Preserve per-night values and classification so aggregate charts can be recomputed consistently.

### 5.4 Aggregation

- Calculate qualifying-night share as qualifying eligible nights divided by all eligible nights with adequate data.
- Annualize the headline as qualifying share × 365.25. Clearly label it as an annualized historical equivalent, not a predicted number for a particular year.
- Monthly share is pooled qualifying nights divided by pooled eligible nights for that calendar month across the full selected date range.
- Month/year counts are counts, not annualized values. Leave unavailable cells blank/marked unavailable rather than zero.
- Report the actual date range and eligible/used/excluded night counts with the results.

### 5.5 Initial weather data source

- Use Open-Meteo Historical Weather API hourly cloud-cover data for the initial source.
- Request the selected coordinates from January 1 of the selected start year through December 31 of the selected end year. Default to the latest five complete calendar years. The selector allows periods ending in the current calendar year.
- For a current-year selection, cap the API request end date to five days before the request date to avoid unavailable future/recent archive dates. Show the actual returned date range; current-year results may be partial.
- Record the requested product/model when the API permits explicit selection. If the provider chooses a model automatically or the exact model is not exposed, label it as Open-Meteo historical model data and do not claim a specific model or resolution.
- Validate hourly timestamps and cloud-cover percentages before classification. The initial implementation consumes hourly timestamps, cloud-cover percentage, and missing values; provider and model metadata are shown with the results.
- Respect provider terms, rate limits, and attribution requirements. Cache responses where appropriate and avoid repeated identical requests.

## 6. User interface and accessibility

- Present location, source, date range, and methodology near the results so charts are not detached from their context.
- Show loading, empty, partial-data, and error states.
- Make the dropdown, location search, coordinate entry, charts, and data table keyboard accessible and usable with screen readers.
- Use both labels and visual encoding (not color alone) to distinguish qualifying and below-threshold nights.
- Format coordinates and dates clearly; use the selected location's local calendar for night and month labels.
- Ensure the layout works on desktop and mobile widths.

## 7. Transparency and limitations

Display a concise note that:

- Results are based on gridded/modelled cloud cover, not a local all-sky camera or direct observing log.
- Cloud cover alone does not establish imaging suitability. Thin/local clouds can be missed; smoke, dust, haze, seeing, transparency, moonlight, aurora, wind, precipitation, horizon obstruction, and equipment constraints are not represented unless a future source explicitly adds them.
- Historical statistics describe the selected dataset and period and do not predict an individual night.
- The night window and thresholds are operational choices. Explain the 12.5% hourly cutoff, 30% qualifying threshold, 80% clear threshold, astronomical-darkness interval, and missing-data rule.

## 8. Non-functional requirements

- Keep weather-provider access behind a service/adapter boundary so another source can be added without rewriting chart logic.
- Allow the static server bind host and port to be configured through environment variables. Default to loopback for local development; container deployment may bind to all container interfaces and publish on host interfaces for LAN access.
- Validate the provider's hourly timestamps and cloud-cover percentages before aggregation; surface source errors without presenting stale results as current.
- Make calculations deterministic for a fixed dataset, location, source, and method version.
- If aggregate statistics are cached or persisted, include the method/version and source metadata so changes in thresholds or algorithms do not silently mix incompatible statistics. The current implementation caches raw hourly provider responses and recomputes aggregates.
- Avoid exposing provider credentials in client code if a future provider requires secrets.

## 9. Acceptance criteria

1. A fresh visit selects Winnipeg and displays its name and coordinates.
2. A user can select a North American place by search or provide valid coordinates, and the displayed statistics correspond to that location.
3. The user can select Open-Meteo Historical Weather from a clearly labeled source dropdown; source changes refresh results without changing the location.
4. Results identify the provider, exact data period, sample/night counts, and the calculation method.
5. The headline annualized estimate, monthly pooled percentages, and year-by-month counts follow the definitions in Section 5 and can be traced to per-night classifications.
6. Partial years and missing/ineligible nights are not misrepresented as complete observations or clear nights.
7. Search, invalid coordinates, no astronomical darkness, insufficient data, API failure, and loading conditions have understandable UI states.
8. A user can bookmark/share the selected coordinates, source, inclusive year range, and clear-nights-only filter state through the URL. Selected periods use January 1 and December 31 boundaries; current-year results may end earlier based on data availability and are visibly partial.
9. Results make clear that “clear” means cloud-cover conditions meeting the stated threshold during astronomical darkness; it is not a guarantee of astrophotography success.

## 10. Reference

- Astro ARO Sky Stats: https://astroaro.fr/sky-stats
- Open-Meteo Historical Weather API: https://open-meteo.com/en/docs/historical-weather-api

The reference describes an hourly cloud-cover cutoff of 12.5%, clear/mostly clear night boundaries of 80%/30%, five-year historical statistics, and Open-Meteo historical data. This product retains those baseline thresholds and provider while using astronomical darkness as the default imaging window, defining missing-data handling explicitly, and allowing the analysis period to be changed by calendar year.
