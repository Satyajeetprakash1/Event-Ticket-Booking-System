import { Venue } from "./Venue";
import React, { useEffect, useRef, useState } from "react";
import { Ticket, X, Minus, Plus } from "lucide-react";
export const money = (value) =>
  "₹" + value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const local = (value) =>
  new Date(value).toLocaleString("en-IN", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export function Logo() {
  return (
    <strong className="flex gap-2 items-center text-2xl tracking-tight">
      <span className="brand">
        <Ticket size={24} />
      </span>
      encore
    </strong>
  );
}
const palettes = [
  ["#3323a9", "#bbabff", "#ecff78"],
  ["#9b1937", "#ff674b", "#ffe1af"],
  ["#005a49", "#c8fb4b", "#f8ffd7"],
  ["#004aaa", "#5dc4ff", "#ffdf88"],
  ["#402044", "#fc86bf", "#fff1c9"],
  ["#ad420e", "#ffb737", "#fff2de"],
];
export function Poster({ event, large = false }) {
  const i = (event.id - 1) % 6,
    [bg, line, ink] = palettes[i];
  return (
    <div
      className={"poster " + (large ? "large" : "")}
      style={{ background: bg, color: ink }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 400 180"
        preserveAspectRatio="xMidYMid slice"
        width="100%"
        height="100%"
      >
        <g fill="none" stroke={line} strokeWidth={i % 2 ? 5 : 2}>
          {Array.from({ length: 28 }, (_, j) =>
            i % 3 === 0 ? (
              <ellipse
                key={j}
                cx="298"
                cy="90"
                rx="128"
                ry="45"
                transform={`rotate(${j * 6.4} 298 90)`}
              />
            ) : i % 3 === 1 ? (
              <path
                key={j}
                d={`M${80 + j * 12} -10 Q${430 - j * 4} 90 ${80 + j * 12} 190`}
              />
            ) : (
              <circle key={j} cx={235 + j * 4} cy="90" r={8 + j * 5} />
            ),
          )}
        </g>
        <path
          fill={ink}
          d="M298 52 Q300 88 336 90 Q300 92 298 128 Q296 92 260 90 Q296 88 298 52"
        />
      </svg>
      <b>{event.name.split(" ").slice(0, 3).join(" ")}</b>
    </div>
  );
}
export function Auth({ submit, busy, error }) {
  const [reg, set] = useState(false);
  return (
    <main className="auth">
      <section>
        <Logo />
        <h1>{reg ? "Join Encore" : "Welcome back"}</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(reg, Object.fromEntries(new FormData(e.target)));
          }}
        >
          <label>
            Email
            <input type="email" name="email" required />
          </label>
          <label>
            Password
            <input
              type="password"
              minLength={8}
              name="password"
              placeholder="Minimum 8 characters"
              required
            />
          </label>
          <p role="alert">{error}</p>
          <button className="primary w-full" disabled={busy}>
            {reg ? "Create account" : "Sign in"}
          </button>
        </form>
        <button className="w-full mt-2" onClick={() => set(!reg)}>
          {reg ? "Back to sign in" : "Register"}
        </button>
      </section>
      <Poster large event={{ id: 1, name: "Find your next show" }} />
    </main>
  );
}
const fields = [
  ["name", "Event name"],
  ["code", "Event code"],
  ["category", "Category"],
  ["venue", "Venue"],
  ["city", "City"],
  ["latitude", "Latitude", "number"],
  ["longitude", "Longitude", "number"],
  ["starts_at", "Starts", "datetime-local"],
  ["price", "Price", "number"],
  ["seats", "Available seats", "number"],
];
export function Action({ api, modal, close, save, error, busy }) {
  const ref = useRef();
  const [selected, choose] = useState([]);
  const tickets = selected.length;
  const { action, event: e } = modal;
  useEffect(() => {
    ref.current.showModal();
  }, []);
  const editing = ["Edit", "New event"].includes(action);
  const buying = action === "Book";
  const title = editing
    ? action
    : buying
      ? "Book tickets"
      : action === "Cancel"
        ? "Cancel booking"
        : action === "Delete"
          ? "Delete event"
          : "Add seats";
  const initial = (k) =>
    k === "starts_at" && e[k]
      ? new Date(Date.parse(e[k]) - new Date(e[k]).getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16)
      : (e[k] ?? "");
  return (
    <dialog
      className={buying ? "booking" : ""}
      ref={ref}
      onCancel={(ev) => {
        ev.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="flex justify-between items-center">
        <h2>{title}</h2>
        <button disabled={busy} aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          let data = Object.fromEntries(new FormData(ev.target));
          if (editing) {
            for (const [k] of fields)
              if (String(initial(k)) === data[k] && e.id) delete data[k];
            if (data.starts_at)
              data.starts_at = new Date(data.starts_at).toISOString();
            if (data.price) data.price = Number(data.price);
          }
          if (data.seats) data.seats = Number(data.seats);
          save(buying ? { tickets, seat_ids: selected } : data);
        }}
      >
        {editing ? (
          <div className="grid sm:grid-cols-2 gap-x-3">
            {fields.map(([k, label, type = "text"]) => (
              <label
                className={k === "starts_at" ? "sm:col-span-2" : ""}
                key={k}
              >
                {label}
                <input
                  name={k}
                  required
                  defaultValue={initial(k)}
                  type={type}
                  min={
                    k === "latitude"
                      ? -90
                      : k === "longitude"
                        ? -180
                        : type === "number"
                          ? 0
                          : undefined
                  }
                  step={
                    ["latitude", "longitude"].includes(k)
                      ? "any"
                      : k === "price"
                        ? 0.01
                        : undefined
                  }
                />
              </label>
            ))}
          </div>
        ) : (
          <>
            <h3>{e.name}</h3>
            <p>
              {local(e.starts_at)} · {e.venue}
            </p>
            {buying ? (
              <>
                <Venue
                  event={e}
                  selected={selected}
                  choose={choose}
                  api={api}
                />
                <h3>
                  Total {money(Math.round(tickets * e.price * 100) / 100)}
                </h3>
              </>
            ) : action === "Add seats" ? (
              <label>
                Extra seats
                <input type="number" min="1" name="seats" required />
              </label>
            ) : (
              <p className="my-4">This action cannot be undone.</p>
            )}
          </>
        )}
        <p role="alert">{error}</p>
        <button
          className="primary w-full mt-4"
          disabled={busy || (buying && !tickets)}
        >
          {editing
            ? "Save event"
            : buying
              ? "Confirm booking"
              : action === "Add seats"
                ? "Save seats"
                : title}
        </button>
      </form>
    </dialog>
  );
}
