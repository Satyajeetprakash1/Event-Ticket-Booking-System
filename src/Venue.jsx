import { suggest } from "./smart";
import React, { useState, useEffect, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import "mapbox-gl/dist/mapbox-gl.css";

export function label(number) {
  let row = Math.floor((number - 1) / 10) + 1,
    letters = "";
  while (row) {
    row--;
    letters = String.fromCharCode(65 + (row % 26)) + letters;
    row = Math.floor(row / 26);
  }
  return letters + (((number - 1) % 10) + 1);
}

export function BookingPass({ reference }) {
  return (
    <section className="pass account">
      <QRCodeSVG
        size={115}
        value={"ENCORE:" + reference}
        marginSize={3}
        title="Booking QR code"
      />
      <div>
        <small>Booking reference</small>

        <code>{reference}</code>
      </div>
    </section>
  );
}

function VenueMap({ event }) {
  const container = useRef();
  const [notice, status] = useState("Loading Mapbox…");
  const token = import.meta.env.VITE_MAPBOX_TOKEN;
  useEffect(() => {
    let map,
      disposed = false;
    if (!token || event.latitude == null || event.longitude == null) {
      status("Map coordinates or token missing");
      return;
    }
    const center = [event.longitude, event.latitude];
    import("mapbox-gl")
      .then(({ default: gl }) => {
        if (disposed) return;
        if (!gl.supported()) throw Error();
        map = new gl.Map({
          container: container.current,
          accessToken: token,
          style: "mapbox://styles/mapbox/standard",
          center,
          zoom: 16.3,
          pitch: 62,
          bearing: -25,
        });
        map.addControl(new gl.NavigationControl());
        new gl.Marker({ color: "#6940ef" }).setLngLat(center).addTo(map);
        map.on("load", () => status(""));
        map.on("error", () =>
          status("Map unavailable. Check connection and token permissions."),
        );
      })
      .catch(() =>
        status("3D map unavailable. Check WebGL and your connection."),
      );
    return () => {
      disposed = true;
      map?.remove();
    };
  }, [event, token]);
  return (
    <>
      <div className="map" ref={container} />
      <p role="status">{notice}</p>
      <p>
        {event.venue} · {event.latitude}, {event.longitude}
      </p>
    </>
  );
}

const Tour = React.lazy(() => import("./Tour"));
export function Venue({ event, selected, choose, api, explore }) {
  const ground = event.venue_type === "ground";
  const [view, switchView] = useState(
    explore || ground ? "3D tour" : "3D seats",
  );
  const [group, size] = useState(2),
    [preference, prefer] = useState("center"),
    [message, notify] = useState("");
  const remaining = (state) => state.capacity - state.taken.length;

  const [state, set] = useState(null);
  const [offline, warn] = useState(false);
  const [page, turn] = useState(0);
  const [angle, rotate] = useState(0);
  useEffect(() => {
    let active = true,
      timer;
    async function refresh() {
      try {
        const next = await api("/events/" + event.id + "/seats");
        if (active) {
          set(next);
          warn(false);
        }
      } catch {
        if (active) warn(true);
      }
      if (active) timer = setTimeout(refresh, 2500);
    }
    refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [event.id]);
  const lost =
    state &&
    (ground
      ? selected.length > remaining(state)
      : selected.some((id) => id > state.capacity || state.taken.includes(id)));
  useEffect(() => {
    if (lost) {
      choose([]);
      setConflict(true);
    }
  }, [lost, choose]);
  const [conflict, setConflict] = useState(false);
  const start = page * 80;
  return (
    <>
      <div className="flex flex-wrap gap-1 my-3">
        {(ground
          ? ["3D tour", "Capacity", "Venue map"]
          : ["3D seats", "Top view", "3D tour", "Venue map"]
        ).map((t) => (
          <button
            key={t}
            type="button"
            className={view === t ? "chosen" : ""}
            onClick={() => switchView(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {view === "Venue map" ? (
        <VenueMap event={event} />
      ) : (
        state && (
          <>
            {view === "3D tour" && (
              <React.Suspense fallback={<p>Opening venue…</p>}>
                <Tour
                  event={event}
                  state={state}
                  start={start}
                  selected={selected}
                  choose={choose}
                />
              </React.Suspense>
            )}
            {ground ? (
              <section className="capacity">
                <strong>General admission</strong>
                <p>
                  {remaining(state)} available · {state.capacity} total
                </p>
                <meter
                  min="0"
                  max={state.capacity || 1}
                  value={remaining(state)}
                />
                <div className="quantity">
                  <button
                    type="button"
                    aria-label="Remove admission"
                    disabled={!selected.length}
                    onClick={() => choose((prev) => prev.slice(1))}
                  >
                    −
                  </button>
                  <span>{selected.length} tickets</span>
                  <button
                    type="button"
                    aria-label="Add admission"
                    disabled={selected.length >= remaining(state)}
                    onClick={() => choose((prev) => [...prev, 1])}
                  >
                    +
                  </button>
                </div>
              </section>
            ) : (
              <>
                <div className="finder">
                  <select
                    aria-label="Group size"
                    value={group}
                    onChange={(e) => size(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? "seat" : "seats"}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Seat preference"
                    value={preference}
                    onChange={(e) => prefer(e.target.value)}
                  >
                    {["center", "front", "back"].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const ids = suggest(
                        state.capacity,
                        state.taken,
                        group,
                        preference,
                      );
                      if (!ids.length) {
                        notify(
                          "No adjacent block available. Try a smaller group.",
                        );
                        return;
                      }
                      choose(ids);
                      turn(Math.floor((ids[0] - 1) / 80));
                      notify("");
                    }}
                  >
                    Find seats
                  </button>
                </div>
                {message && <p role="status">{message}</p>}
                {view !== "3D tour" && (
                  <div className={"theatre " + event.venue_type}>
                    <div className="stage">STAGE</div>
                    <div
                      className="floor"
                      style={{
                        transform:
                          view === "3D seats"
                            ? "rotateX(32deg) rotateZ(" + angle + "deg)"
                            : "none",
                      }}
                    >
                      {Array.from(
                        {
                          length: Math.min(
                            80,
                            Math.max(0, state.capacity - start),
                          ),
                        },
                        (_, i) => {
                          const id = start + i + 1,
                            active = selected.includes(id);
                          return (
                            <button
                              type="button"
                              aria-label={"Seat " + label(id)}
                              key={id}
                              aria-pressed={active}
                              disabled={state.taken.includes(id)}
                              onClick={() =>
                                choose((prev) =>
                                  prev.includes(id)
                                    ? prev.filter((n) => n !== id)
                                    : [...prev, id],
                                )
                              }
                            >
                              {label(id)}
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>
                )}
                {view === "3D seats" && (
                  <label className="flex items-center gap-3">
                    Rotate
                    <input
                      aria-label="Rotate venue"
                      type="range"
                      min="-9"
                      max="9"
                      value={angle}
                      onChange={(e) => rotate(e.target.value)}
                    />
                  </label>
                )}
                {state.capacity > 80 && (
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      disabled={!page}
                      onClick={() => turn(page - 1)}
                    >
                      Previous
                    </button>
                    {page + 1} / {Math.ceil(state.capacity / 80)}
                    <button
                      type="button"
                      disabled={start + 80 >= state.capacity}
                      onClick={() => turn(page + 1)}
                    >
                      Next rows
                    </button>
                  </div>
                )}
                <p className="legend">
                  Illustrative layout · Grey seats are booked
                </p>
              </>
            )}
          </>
        )
      )}
      {conflict && !selected.length && (
        <p role="alert">
          A selected seat became unavailable. Please select again.
        </p>
      )}
      {offline && <p role="alert">Reconnecting to seat availability…</p>}
      {!ground && (
        <strong>
          {selected.length
            ? "Selected · " + selected.map(label).join(", ")
            : "Select your seats"}
        </strong>
      )}
    </>
  );
}
