import React, { useState, useEffect, useRef } from "react";
import { Navigation, Car, Footprints, Bike, X } from "lucide-react";
import "./directions.css";

const token = import.meta.env.VITE_MAPBOX_TOKEN?.trim();
const modes = [
  ["driving", "Drive", Car],
  ["walking", "Walk", Footprints],
  ["bicycling", "Cycle", Bike],
];
const profiles = {
  driving: "driving-traffic",
  walking: "walking",
  bicycling: "cycling",
};

function TripMap({ lon, lat, position, route }) {
  const host = useRef();
  const [map, setMap] = useState(null);
  const [unavailable, fail] = useState(false);
  useEffect(() => {
    let disposed = false,
      instance;
    import("mapbox-gl")
      .then(({ default: gl }) => {
        if (disposed) return;
        if (!gl.supported()) throw Error();
        instance = new gl.Map({
          container: host.current,
          accessToken: token,
          style: "mapbox://styles/mapbox/streets-v12",
          center: [lon, lat],
          zoom: 15,
        });
        new gl.Marker({ color: "#693cd5" })
          .setLngLat([lon, lat])
          .addTo(instance);
        instance.addControl(new gl.NavigationControl({ showCompass: false }));
        instance.on("error", () => {
          if (!disposed) fail(true);
        });
        instance.on("load", () => {
          if (disposed) return;
          instance.addSource("trip", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
          instance.addLayer({
            id: "path",
            type: "line",
            source: "trip",
            paint: {
              "line-color": "#5939da",
              "line-width": 6,
              "line-opacity": 0.85,
            },
          });
          setMap({ instance, marker: new gl.Marker({ color: "#0578cb" }) });
        });
      })
      .catch(() => {
        if (!disposed) fail(true);
      });
    return () => {
      disposed = true;
      instance?.remove();
    };
  }, [lon, lat]);
  useEffect(() => {
    if (!map) return;
    if (position) map.marker.setLngLat(position).addTo(map.instance);
    else map.marker.remove();
  }, [map, position]);
  useEffect(() => {
    if (!map) return;
    const m = map.instance;
    m.getSource("trip").setData(
      route?.geometry || { type: "FeatureCollection", features: [] },
    );
    if (route) {
      const bounds = m.getBounds().constructor;
      const box = new bounds([lon, lat], [lon, lat]);
      for (const point of route.geometry.coordinates) box.extend(point);
      m.fitBounds(box, { padding: 45, maxZoom: 16, duration: 0 });
    } else m.jumpTo({ center: [lon, lat], zoom: 15 });
  }, [map, route, lon, lat]);
  return (
    <>
      {!unavailable && <div ref={host} className="tripMap" />}
      {unavailable && (
        <p>Map tiles unavailable. Open Google Maps for navigation.</p>
      )}
    </>
  );
}

function Trip({ ticket, close }) {
  const dialog = useRef();
  const [mode, select] = useState("driving");
  const [live, track] = useState(false);
  const [position, locate] = useState(null);
  const [route, show] = useState(null);
  const [error, warn] = useState("");
  const { latitude: lat, longitude: lon, venue, city, country } = ticket;
  const destination = [
    venue,
    city && !venue.includes(city) ? city : null,
    country,
  ]
    .filter(Boolean)
    .join(", ");
  const ready = token && Number.isFinite(lat) && Number.isFinite(lon);
  const params = new URLSearchParams({
    api: "1",
    destination,
    travelmode: mode,
    dir_action: "navigate",
  });
  function stop() {
    track(false);
    locate(null);
    show(null);
    warn("");
  }
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  useEffect(() => {
    if (!live) return;
    if (!navigator.geolocation) {
      track(false);
      warn("Location unavailable. Use Google Maps instead.");
      return;
    }
    let active = true,
      last = 0,
      request;
    const watch = navigator.geolocation.watchPosition(
      async ({ coords }) => {
        if (!active) return;
        const here = [coords.longitude, coords.latitude];
        locate(here);
        // Update the marker on each fix, but limit calls to the directions service.
        if (Date.now() - last < 20000) return;
        last = Date.now();
        request?.abort();
        const controller = new AbortController();
        request = controller;
        const timeout = setTimeout(() => controller.abort(), 15000);
        try {
          const url = new URL(
            "https://api.mapbox.com/directions/v5/mapbox/" +
              profiles[mode] +
              "/" +
              here.join(",") +
              ";" +
              lon +
              "," +
              lat,
          );
          url.search = new URLSearchParams({
            geometries: "geojson",
            overview: "full",
            steps: "true",
            access_token: token,
          });
          const response = await fetch(url, { signal: controller.signal });
          const path = (await response.json()).routes?.[0];
          if (!response.ok || !path?.geometry?.coordinates?.length)
            throw Error();
          if (active && controller === request) {
            show(path);
            warn("");
          }
        } catch {
          if (active && controller === request) {
            show(null);
            warn("Route unavailable. Check Mapbox access or open Google Maps.");
          }
        } finally {
          clearTimeout(timeout);
        }
      },
      (err) => {
        if (!active) return;
        stop();
        warn(
          err.code === 1
            ? "Location permission denied. Allow location in your browser or open Google Maps."
            : "Could not find your location. Please try again.",
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );
    return () => {
      active = false;
      navigator.geolocation.clearWatch(watch);
      request?.abort();
    };
  }, [live, mode, lon, lat]);
  return (
    <dialog
      className="trip"
      aria-label="Venue directions"
      ref={dialog}
      onCancel={close}
      onClose={close}
    >
      <div className="flex justify-between items-center">
        <h2>Directions</h2>
        <button aria-label="Close directions" onClick={close}>
          <X />
        </button>
      </div>
      <strong>{destination}</strong>
      <p>{ticket.name}</p>
      <div className="travelModes">
        {modes.map(([id, text, Icon]) => (
          <button
            key={id}
            aria-pressed={mode === id}
            onClick={() => {
              stop();
              select(id);
            }}
          >
            <Icon size={17} />
            {text}
          </button>
        ))}
      </div>
      {ready ? (
        <>
          <TripMap
            key={lon + "," + lat}
            lon={lon}
            lat={lat}
            position={position}
            route={route}
          />
          <p>Venue pin is approximate. Check the entrance before leaving.</p>
          {route && (
            <section className="rideSummary">
              <strong>
                {(route.distance / 1000).toFixed(1)} km ·{" "}
                {Math.ceil(route.duration / 60)} min
              </strong>
              <details open>
                <summary>Route steps</summary>
                <ol>
                  {route.legs
                    .flatMap((l) => l.steps)
                    .map((s, i) => (
                      <li key={i}>{s.maneuver.instruction}</li>
                    ))}
                </ol>
              </details>
            </section>
          )}
          {live && !route && !error && (
            <p role="status">
              {position ? "Finding a route…" : "Waiting for GPS permission…"}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <button
            className="primary w-full"
            onClick={() => {
              if (live) stop();
              else {
                warn("");
                track(true);
              }
            }}
          >
            <Navigation size={17} />
            {live ? "Stop live trip" : "Start live trip"}
          </button>
          <p>
            {live
              ? "Blue marks your location. Purple marks the venue. Closing this panel stops tracking."
              : "Starting shares your location with Mapbox for routing. Encore does not save your trip."}
          </p>
        </>
      ) : (
        <p>Open Google Maps for directions from your current location.</p>
      )}
      <a
        className="tourLink"
        href={"https://www.google.com/maps/dir/?" + params}
        target="_blank"
        rel="noopener noreferrer"
      >
        Navigate in Google Maps
      </a>
    </dialog>
  );
}

export default function Directions({ ticket }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="tourLink" onClick={() => setOpen(true)}>
        <Navigation size={17} />
        Get directions
      </button>
      {open && <Trip ticket={ticket} close={() => setOpen(false)} />}
    </>
  );
}
