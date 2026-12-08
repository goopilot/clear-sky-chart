# Clear Sky Chart

Clear Sky Chart estimates historical astrophotography opportunities from hourly cloud-cover data during astronomical darkness. It defaults to Winnipeg and supports searched locations or coordinates throughout North America.

The estimate is based on cloud cover alone. It does not represent an observing log or guarantee that a night is suitable for imaging.

## Requirements

- Node.js 22 or newer
- Docker Engine with the Docker Compose plugin (optional)

## Run locally

```sh
npm start
```

Open [http://localhost:4173](http://localhost:4173). The local server binds to `127.0.0.1` by default. Set `HOST` or `PORT` to override its bind address or port.

Run the test suite with:

```sh
npm test
```

## Run with Docker Compose

```sh
docker compose up --build
```

Open [http://localhost:4173](http://localhost:4173) on the Docker host. Compose publishes the port on the host's network interfaces, so other devices on the same LAN can connect using the host's LAN IP, such as `http://192.168.0.32:4173`. To use another host port, set `PORT`, for example:

```sh
PORT=8080 docker compose up --build
```

Stop the service with `docker compose down`.

## Data and calculation

The app requests hourly cloud-cover percentages from Open-Meteo Historical Weather. Open-Meteo selects the historical model automatically. The browser also uses Open-Meteo's geocoding and timezone services. No API credentials or backend data service are required.

For each night, the app evaluates hourly samples during astronomical darkness (Sun altitude at or below −18°). A sample at or below 12.5% cloud cover counts as clear. Nights with at least 30% clear samples qualify as clear or mostly clear; the optional **Count clear nights only** setting uses the 80% threshold. Nights with less than 75% of expected samples are excluded. The results are estimates and can differ from local sky conditions.

## Project files

- `app.js` — browser UI, data requests, and rendering
- `core.js` — solar-darkness intervals, night classification, and aggregation
- `server.js` — small static-file server
- `REQUIREMENTS.md` — product requirements and calculation rules
- `test/` — calculation tests

The container image runs the same static server as local development; it does not include an API proxy or persist user data.

## License

This project is licensed under the [MIT License](LICENSE). Open-Meteo data and services remain subject to their own terms.
