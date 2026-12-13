import { Poster } from "./Poster";
import countries from "../countries.json";
import { Venue, label } from "./Venue";
import React, { useEffect, useRef, useState } from "react";
import {
  Ticket,
  X,
  CreditCard,
  Smartphone,
  Gift,
  Clock,
  Wallet,
} from "lucide-react";
export const money = (value, currency = "INR") =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
const methods = [
  ["UPI", "UPI", Smartphone],
  ["Card", "Credit or debit card", CreditCard],
  ["Pay later", "Pay later", Clock],
  ["Gift card", "Gift card", Gift],
  ["Wallet", "Wallet", Wallet],
];
function Payment({ ground, method, setMethod, back, selected, busy }) {
  return (
    <section className="checkout">
      <p>
        {ground
          ? "General admission · " + selected.length + " places"
          : "Seats · " + selected.map(label).join(", ")}
      </p>
      <p className="simulation">Demo checkout · No money will be charged.</p>
      {methods.map(([id, name, Icon]) => (
        <button
          key={id}
          className="method"
          type="button"
          disabled={busy}
          aria-pressed={method === id}
          onClick={() => setMethod(id)}
        >
          <Icon size={20} />
          {name}
          <i />
        </button>
      ))}
      <button type="button" disabled={busy} onClick={back}>
        ← Change seats
      </button>
    </section>
  );
}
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
      <div className="scene" aria-hidden="true">
        <div className="lights" />
        <div className="orbit">
          {Array.from({ length: 18 }, (_, i) => (
            <i
              key={i}
              style={{ transform: "rotateY(" + i * 10 + "deg) rotateX(33deg)" }}
            />
          ))}
        </div>
        <div className="admit">
          <small>ENCORE　 /　 ADMIT ONE</small>
          <b>
            THE NIGHT
            <br />
            IS YOURS.
          </b>
          <div className="barcode" />
        </div>
      </div>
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
  const [checkout, pay] = useState(false);
  const [method, setMethod] = useState("");
  const [country, setCountry] = useState(modal.event.country || "India");
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [checkout]);

  const [selected, choose] = useState([]);
  const tickets = selected.length;
  const { action, event: e } = modal;
  useEffect(() => {
    ref.current.showModal();
  }, []);
  const editing = ["Edit", "New event"].includes(action);
  const buying = action === "Book" || action === "Explore";
  const title = editing
    ? action
    : buying
      ? checkout
        ? "Choose payment"
        : "Book tickets"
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
          if (buying && !checkout) {
            pay(true);
            return;
          }
          if (editing && e.id && data.venue_type === e.venue_type)
            delete data.venue_type;
          if (editing && e.id && data.country === e.country)
            delete data.country;
          if (editing && data.country && e.id)
            data.price = Number(ev.target.elements.price.value);
          save(
            buying
              ? {
                  tickets,
                  ...(e.venue_type === "ground" ? {} : { seat_ids: selected }),
                  payment_method: method,
                  quoted_price: e.price,
                  quoted_currency: e.currency,
                }
              : data,
          );
        }}
      >
        {editing ? (
          <div className="grid sm:grid-cols-2 gap-x-3">
            <label>
              Country
              <select
                className="country-field"
                name="country"
                value={country}
                onChange={(ev) => setCountry(ev.target.value)}
              >
                {Object.keys(countries).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Venue type
              <select
                name="venue_type"
                className="country-field"
                defaultValue={e.venue_type || "indoor"}
              >
                <option value="indoor">Indoor hall</option>
                <option value="stadium">Stadium</option>
                <option value="ground">Open ground · General admission</option>
              </select>
            </label>
            {fields.map(([k, label, type = "text"]) => (
              <label
                className={k === "starts_at" ? "sm:col-span-2" : ""}
                key={k}
              >
                {label}
                {k === "price" && (
                  <span aria-hidden="true"> · {countries[country]}</span>
                )}
                <input
                  aria-label={label}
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
            {checkout && <Poster event={e} />}
            <h3>{e.name}</h3>
            <p>
              {local(e.starts_at)} · {e.venue}
            </p>
            {buying ? (
              <>
                {checkout ? (
                  <Payment
                    ground={e.venue_type === "ground"}
                    method={method}
                    setMethod={setMethod}
                    back={() => pay(false)}
                    selected={selected}
                    busy={busy}
                  />
                ) : (
                  <Venue
                    explore={action === "Explore"}
                    event={e}
                    selected={selected}
                    choose={choose}
                    api={api}
                  />
                )}
                <h3>
                  Total{" "}
                  {money(Math.round(tickets * e.price * 100) / 100, e.currency)}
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
          disabled={busy || (buying && !tickets) || (checkout && !method)}
        >
          {editing
            ? "Save event"
            : buying
              ? checkout
                ? "Confirm demo payment"
                : "Continue to payment"
              : action === "Add seats"
                ? "Save seats"
                : title}
        </button>
      </form>
    </dialog>
  );
}
