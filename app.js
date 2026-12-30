const STORAGE = {
  trips: "elima-go.trips",
  operators: "elima-go.operators",
  activeOperator: "elima-go.active-operator",
};

const $ = (selector) => document.querySelector(selector);
const destinationInput = $("#destination");
const trackingButton = $("#tracking-button");
const trackingTitle = $("#tracking-title");
const livePill = $("#live-pill");
const trackingPlace = $("#tracking-place");
const trackingCoords = $("#tracking-coords");
const trackingStatus = $("#trip-status");
const distanceOutput = $("#distance");
const lastUpdate = $("#last-update");
const mapPin = $(".map-pin");
let currentLocation = null;
let watchId = null;
let activeTrip = null;
let lastPoint = null;
let distanceKm = 0;
let toastTimeout;

function readStorage(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove("show"), 2600);
}

function placeQuery() {
  const value = destinationInput.value.trim();
  if (!value) return currentLocation ? `${currentLocation.latitude},${currentLocation.longitude}` : "";
  const coordinates = coordinatesFromText(value);
  if (coordinates) return `${coordinates.latitude},${coordinates.longitude}`;
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      const query = url.searchParams.get("query") || url.searchParams.get("q");
      if (query) return query.replace(/\+/g, " ");
      if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(url.hostname + url.pathname)) return "";
    } catch {
      return value;
    }
  }
  return value;
}

function coordinatesFromText(text) {
  let decoded = text;
  try {
    decoded = decodeURIComponent(text);
  } catch {
    decoded = text;
  }
  const patterns = [
    /@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/,
    /!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/,
    /(?:^|[?&])(?:q|query|ll)=(-?\d{1,2}(?:\.\d+)?)[,+\s]+(-?\d{1,3}(?:\.\d+)?)(?:$|[&#])/i,
    /^(-?\d{1,2}(?:\.\d+)?)[,\s]+(-?\d{1,3}(?:\.\d+)?)$/,
  ];
  for (const pattern of patterns) {
    const match = decoded.match(pattern);
    if (match) {
      const latitude = Number(match[1]);
      const longitude = Number(match[2]);
      if (latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180) return { latitude, longitude };
    }
  }
  return null;
}

function mapsSearchUrl(term) {
  const place = placeQuery();
  const query = place ? `${term} near ${place}` : term;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function updateNearbyLinks() {
  const place = placeQuery();
  document.querySelectorAll("[data-search]").forEach((link) => {
    link.href = mapsSearchUrl(link.dataset.search);
  });
  const input = destinationInput.value.trim();
  const shortMapLink = /maps\.app\.goo\.gl|goo\.gl\/maps/i.test(input);
  $("#nearby-context").textContent = shortMapLink
    ? "Short map links cannot be resolved here — enter an address"
    : place ? `Search area: ${input || "your current location"}` : "Set a pickup location to search nearby";
}

function formatCoords(position) {
  return `${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}`;
}

function updateLocation(position) {
  const { latitude, longitude } = position.coords;
  const point = { latitude, longitude };
  if (lastPoint && activeTrip) distanceKm += distanceBetween(lastPoint, point);
  lastPoint = point;
  currentLocation = point;
  trackingCoords.textContent = formatCoords(point);
  trackingPlace.textContent = activeTrip?.destination || "Current location";
  distanceOutput.textContent = `${distanceKm.toFixed(1)} km`;
  lastUpdate.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  $("#share-location").disabled = false;
  updateNearbyLinks();
  if (activeTrip) {
    activeTrip.lastLocation = point;
    activeTrip.distanceKm = distanceKm;
    persistActiveTrip();
  }
}

function distanceBetween(a, b) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const lat1 = radians(a.latitude);
  const lat2 = radians(b.latitude);
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function requestLocation(onSuccess) {
  if (!("geolocation" in navigator)) {
    showToast("Location is not supported by this browser.");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (position) => {
      updateLocation(position);
      if (onSuccess) onSuccess();
      $("#location-help").textContent = "Current position ready. Nearby searches use this location.";
      $("#location-help").classList.remove("error");
    },
    (error) => {
      const message = error.code === error.PERMISSION_DENIED
        ? "Location permission was denied. Allow it in your browser settings or enter a place."
        : "Could not get your location. Check GPS and try again.";
      $("#location-help").textContent = message;
      $("#location-help").classList.add("error");
      showToast(message);
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
  );
}

function createTrip() {
  const destination = destinationInput.value.trim();
  if (!destination) {
    destinationInput.focus();
    $("#location-help").textContent = "Enter the pickup location first.";
    $("#location-help").classList.add("error");
    return;
  }
  if (activeTrip) {
    showToast("Finish the current trip before creating another.");
    return;
  }
  activeTrip = {
    id: `EL-${Date.now().toString().slice(-6)}`,
    destination,
    material: $("#material").value,
    vehicle: $("#vehicle").value,
    operator: getActiveOperator(),
    startedAt: new Date().toISOString(),
    status: "Planned",
    distanceKm: 0,
  };
  lastPoint = null;
  distanceKm = 0;
  const trips = readStorage(STORAGE.trips, []);
  trips.unshift(activeTrip);
  saveStorage(STORAGE.trips, trips);
  renderTrips();
  trackingTitle.textContent = "Pickup trip created";
  trackingPlace.textContent = destination;
  trackingStatus.textContent = "Planned";
  trackingButton.disabled = false;
  trackingButton.textContent = "Start live tracking";
  updateNearbyLinks();
  showToast(`${activeTrip.id} created — nearby searches are ready.`);
}

function persistActiveTrip() {
  if (!activeTrip) return;
  const trips = readStorage(STORAGE.trips, []);
  const index = trips.findIndex((trip) => trip.id === activeTrip.id);
  if (index >= 0) trips[index] = activeTrip;
  saveStorage(STORAGE.trips, trips);
  renderTrips();
}

function startTracking() {
  if (!activeTrip) return;
  if (!navigator.geolocation) {
    showToast("Location is not supported by this browser.");
    return;
  }
  trackingButton.disabled = true;
  trackingButton.textContent = "Waiting for GPS…";
  navigator.geolocation.getCurrentPosition(
    (position) => {
      updateLocation(position);
      watchId = navigator.geolocation.watchPosition(
        updateLocation,
        (error) => {
          trackingStatus.textContent = "GPS issue";
          showToast(error.message || "GPS update failed.");
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
      );
      activeTrip.status = "In progress";
      activeTrip.tracking = true;
      trackingStatus.textContent = "In progress";
      trackingTitle.textContent = "Pickup in progress";
      livePill.classList.add("on");
      livePill.innerHTML = "<i></i> LIVE";
      mapPin.classList.add("moving");
      trackingButton.disabled = false;
      trackingButton.textContent = "Finish pickup trip";
      persistActiveTrip();
      showToast("Live tracking started on this device.");
    },
    (error) => {
      trackingButton.disabled = false;
      trackingButton.textContent = "Start live tracking";
      const message = error.code === error.PERMISSION_DENIED
        ? "Allow location access to start tracking."
        : "Could not get a GPS fix. Check location settings and try again.";
      showToast(message);
    },
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 },
  );
}

function finishTracking() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  activeTrip.status = "Completed";
  activeTrip.tracking = false;
  activeTrip.completedAt = new Date().toISOString();
  persistActiveTrip();
  activeTrip = null;
  livePill.classList.remove("on");
  livePill.innerHTML = "<i></i> OFF";
  mapPin.classList.remove("moving");
  trackingButton.disabled = true;
  trackingButton.textContent = "Start live tracking";
  trackingTitle.textContent = "Not tracking yet";
  trackingStatus.textContent = "Ready";
  showToast("Trip completed and saved on this device.");
}

function getActiveOperator() {
  return localStorage.getItem(STORAGE.activeOperator) || "Local operator";
}

function updateOperator(name) {
  const cleanName = name.trim() || "Local operator";
  localStorage.setItem(STORAGE.activeOperator, cleanName);
  $("#operator-name").textContent = cleanName;
  $("#profile-button").textContent = cleanName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  renderOperators();
}

function renderOperators() {
  let operators = readStorage(STORAGE.operators, []);
  const active = getActiveOperator();
  if (!operators.includes(active) && active !== "Local operator") {
    operators.push(active);
    saveStorage(STORAGE.operators, operators);
  }
  const list = $("#operator-list");
  list.replaceChildren();
  operators.forEach((name) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `operator-chip${name === active ? " active" : ""}`;
    button.textContent = name;
    button.title = "Switch local operator";
    button.addEventListener("click", () => updateOperator(name));
    list.append(button);
  });
}

function renderTrips() {
  const trips = readStorage(STORAGE.trips, []);
  $("#trip-count").textContent = `${trips.length} ${trips.length === 1 ? "trip" : "trips"}`;
  const list = $("#trip-list");
  list.replaceChildren();
  if (!trips.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "Your pickup trips will appear here.";
    list.append(empty);
    return;
  }
  trips.slice(0, 5).forEach((trip) => {
    const row = document.createElement("div");
    row.className = "trip-row";
    const icon = document.createElement("span");
    icon.className = "trip-row-icon";
    icon.textContent = "↗";
    const info = document.createElement("span");
    info.className = "trip-row-info";
    const title = document.createElement("b");
    title.textContent = trip.destination;
    const detail = document.createElement("small");
    detail.textContent = `${trip.id} · ${trip.operator} · ${new Date(trip.startedAt).toLocaleDateString()}`;
    const status = document.createElement("span");
    status.className = `trip-row-status${trip.status === "In progress" ? " active" : ""}`;
    status.textContent = trip.status;
    info.append(title, detail);
    row.append(icon, info, status);
    list.append(row);
  });
}

function restoreActiveTrip() {
  const trips = readStorage(STORAGE.trips, []);
  activeTrip = trips.find((trip) => trip.status === "In progress") || null;
  if (!activeTrip) return;
  activeTrip.status = "Paused";
  activeTrip.tracking = false;
  saveStorage(STORAGE.trips, trips.map((trip) => trip.id === activeTrip.id ? activeTrip : trip));
  distanceKm = Number(activeTrip.distanceKm) || 0;
  trackingTitle.textContent = "Pickup tracking paused";
  trackingPlace.textContent = activeTrip.destination;
  trackingStatus.textContent = "Paused";
  distanceOutput.textContent = `${distanceKm.toFixed(1)} km`;
  trackingButton.disabled = false;
  trackingButton.textContent = "Resume live tracking";
}

$("#start-trip").addEventListener("click", createTrip);
$("#use-location").addEventListener("click", () => requestLocation());
destinationInput.addEventListener("input", updateNearbyLinks);
trackingButton.addEventListener("click", () => {
  if (!activeTrip) return;
  if (activeTrip.tracking) finishTracking();
  else startTracking();
});
$("#share-location").addEventListener("click", async () => {
  if (!currentLocation) return;
  const url = `https://www.google.com/maps?q=${currentLocation.latitude},${currentLocation.longitude}`;
  try {
    if (navigator.share) await navigator.share({ title: "Elima pickup location", url });
    else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      showToast("Location link copied.");
    } else showToast(url);
  } catch (error) {
    if (error.name !== "AbortError") showToast("Could not share the location link.");
  }
});
$("#profile-button").addEventListener("click", () => {
  const name = window.prompt("Set the operator name for this device:", getActiveOperator());
  if (name !== null && name.trim()) updateOperator(name);
});
$("#add-operator-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("#new-operator");
  const name = input.value.trim();
  if (!name) return;
  const operators = readStorage(STORAGE.operators, []);
  if (operators.some((operator) => operator.toLowerCase() === name.toLowerCase())) {
    showToast("That operator is already on this device.");
    return;
  }
  operators.push(name);
  saveStorage(STORAGE.operators, operators);
  updateOperator(name);
  input.value = "";
});

const today = new Date();
$("#today-label").textContent = today.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
updateOperator(getActiveOperator());
renderOperators();
restoreActiveTrip();
renderTrips();
updateNearbyLinks();
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.warn("Elima Go offline cache could not be registered.", error);
  }));
}
