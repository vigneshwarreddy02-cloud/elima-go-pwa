# Elima Go — pickup logistics pilot

Elima Go is a mobile-first installable web app for planning recycle-material pickup trips. It runs in current iPhone and Android browsers and can be added to the home screen.

## What works in this pilot

- Create pickup trips with a destination, material, and vehicle.
- Open Google Maps searches for hotels/OYOs, weighbridges, transport partners, and fuel stations around the entered destination or current GPS position. Full Maps links with coordinates are supported; short links must be replaced with a place name or address.
- Start/stop browser GPS tracking while the trip page is open, see a distance estimate, and share a Google Maps link for the current position.
- Keep a local trip list and switch between operator names saved on the same device.
- Cache the app shell for repeat/offline loading.

## Run locally

Geolocation and service workers require HTTPS or localhost. From this folder, run:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000` on the computer or on a phone connected to the same network (use the computer's LAN IP on the phone; GPS may require HTTPS there).

## Open and install on a phone

The `main` branch deploys to GitHub Pages. After the first successful **Deploy Elima Go PWA** workflow, open `https://vigneshwarreddy02-cloud.github.io/elima-go-pwa/` in Safari or Chrome and choose **Add to Home Screen** / **Install app**. This creates a home-screen PWA, not a standalone Android APK or an App Store app.

## Important pilot limitations

This repository currently contains a front-end pilot only. Operator names and trips are saved in that browser's local storage; there is no real login, administrator-controlled access, shared trip database, or team live-tracking dashboard. Browser GPS tracking stops when the page is closed or suspended, and location is not transmitted to other users. Do not use this version as a secure company system or for employee monitoring.

Nearby searches open Google Maps search results; the app does not verify businesses, availability, pricing, or service quality. The route preview is illustrative and does not provide turn-by-turn navigation.

To turn this into a team product, the next integration needs a shared backend with authenticated accounts, role-based access, trip storage, and explicit location-sharing consent. Background tracking and native APK/iOS distribution require additional native packaging, permissions, signing, and ongoing platform setup.
