import Directions from "./Directions";
import { Poster } from "./Poster";
import { recommend, intentSearch } from "./smart";
import { BookingPass, label } from "./Venue";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  SlidersHorizontal,
  MapPin,
  CalendarDays,
  Heart,
  LogOut,
  Plus,
  ArrowUpRight,
} from "lucide-react";
import { Auth, Action, Logo, money, local } from "./ui";
import "./style.css";

async function api(path, method = "GET", body, key) {
  const token = JSON.parse(sessionStorage.getItem("session"))?.token;
  const origin = (import.meta.env.VITE_API_ORIGIN || "").trim().replace(/\/+$/, "");
  const response = await fetch(origin + "/api" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw Error("Encore API unavailable (HTTP " + response.status + "). Check VITE_API_ORIGIN and the backend deployment.");
  }
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401 && token) {
      sessionStorage.removeItem("session");
      location.reload();
    }
    throw Error(
      Array.isArray(data.detail)
        ? data.detail.map((x) => x.loc.at(-1) + " • " + x.msg).join(", ")
        : data.detail,
    );
  }
  return data;
}
function calendar(b) {
  const stamp = (d) =>
    new Date(d).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const clean = (s) =>
    s.replace(/[\\,;]/g, (x) => "\\" + x).replace(/[\r\n]+/g, "\\n");
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Encore//Events//EN",
    "BEGIN:VEVENT",
    "UID:" + b.id + "@encore.local",
    "DTSTAMP:" + stamp(Date.now()),
    "DTSTART:" + stamp(b.starts_at),
    "SUMMARY:" + clean(b.name),
    "LOCATION:" + clean(b.venue),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  return (
    <a
      download={"encore-" + b.id + ".ics"}
      href={"data:text/calendar;charset=utf-8," + encodeURIComponent(body)}
    >
      Add to calendar
    </a>
  );
}
function Card({ bookmarked, togglePass, e, admin, open, saved, toggle }) {
  const started = Date.parse(e.starts_at) <= Date.now();
  const ticket = !!e.status;
  return (
    <article>
      <Poster event={e} />
      {!ticket && (
        <button
          className="heart"
          aria-label={`Save ${e.name} to favourites`}
          aria-pressed={saved}
          onClick={toggle}
        >
          <Heart size={18} fill={saved ? "currentColor" : "none"} />
        </button>
      )}
      <div className="cardbody">
        <div className="flex justify-between items-center">
          <small>{e.category}</small>
          <span className="tag">
            {ticket
              ? e.status === "confirmed"
                ? "Confirmed"
                : "Cancelled"
              : e.seats + " seats left"}
          </span>
        </div>
        <h3>{e.name}</h3>
        <p>
          <CalendarDays />
          {local(e.starts_at)}
        </p>
        <p>
          <MapPin />
          {e.venue}
          {e.city && !e.venue.includes(e.city) ? ", " + e.city : ""} ·{" "}
          {e.country}
        </p>
        {ticket ? (
          <>
            <p className="mt-3">
              #{e.id} · {e.tickets} ticket{e.tickets === 1 ? "" : "s"} ·{" "}
              {money(e.total, e.currency)}
            </p>
            <strong>
              {e.venue_type === "ground"
                ? "General admission · " + e.tickets + " places"
                : "Seats · " + e.seat_ids.map(label).join(", ")}
            </strong>
            {e.status === "confirmed" ? (
              <BookingPass reference={e.reference} />
            ) : (
              <p>Cancelled · {e.reference}</p>
            )}
            {e.status === "confirmed" && <Directions ticket={e} />}
            {e.payment_method && <p>Demo payment · {e.payment_method}</p>}
            <button className="bookmark" onClick={() => togglePass(e)}>
              {bookmarked ? "Unsave ticket" : "Save ticket"}
            </button>
            {e.status === "confirmed" && !started && (
              <footer>
                {calendar(e)}
                <button onClick={() => open("Cancel", e)}>Cancel</button>
              </footer>
            )}
          </>
        ) : (
          <>
            <button className="tourLink" onClick={() => open("Explore", e)}>
              Explore 3D ·{" "}
              {
                {
                  ground: "Open ground",
                  stadium: "Stadium",
                  indoor: "Indoor hall",
                }[e.venue_type]
              }
            </button>
            <footer>
              <strong>{money(e.price, e.currency)}</strong>
              <button
                disabled={started || !e.seats}
                className="primary"
                onClick={() => open("Book", e)}
              >
                {started ? (
                  "Started"
                ) : !e.seats ? (
                  "Sold out"
                ) : (
                  <>
                    Book <ArrowUpRight size={17} />
                  </>
                )}
              </button>
            </footer>
            {admin && (
              <div className="flex justify-between mt-3 border-t border-gray-200 pt-2">
                {["Edit", "Add seats", "Delete"].map((a) => (
                  <button key={a} onClick={() => open(a, e)}>
                    {a}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </article>
  );
}
function App() {
  const [intro, play] = useState(false);
  useEffect(() => {
    if (!intro) return;
    const timer = setTimeout(() => play(false), 2100);
    return () => clearTimeout(timer);
  }, [intro]);
  const [user, setUser] = useState(
    JSON.parse(sessionStorage.getItem("session")),
  );
  const [tab, go] = useState("Discover"),
    [filters, set] = useState({}),
    [expanded, expand] = useState(false);
  const [items, list] = useState(null),
    [modal, show] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [version, reload] = useState(0);
  const [saved, star] = useState([]);
  const key = "saved-" + user?.email;
  const only = tab === "Saved tickets";
  const mine = tab === "My bookings" || only;
  const [ids, setIds] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [history, setHistory] = useState([]);
  useEffect(() => {
    let current = true;
    setHistory([]);
    if (user)
      api("/bookings/me")
        .then((rows) => {
          if (current) setHistory(rows);
        })
        .catch((e) => fail(e.message));
    return () => {
      current = false;
    };
  }, [user, version]);
  const [countries, setCountries] = useState([]);
  useEffect(() => {
    setIds(JSON.parse(localStorage.getItem(key + "-passes") || "[]"));
    if (user)
      api("/events")
        .then((rows) => {
          setCatalog(rows);
          setCountries(
            [...new Set(rows.map((r) => r.country).filter(Boolean))].sort(),
          );
        })
        .catch((e) => fail(e.message));
  }, [key, version, user]);
  function bookmarked(e) {
    return (
      ids.includes(e.id) || e.bookmark_keys?.some((key) => ids.includes(key))
    );
  }
  function togglePass(e) {
    const next = bookmarked(e)
      ? ids.filter((x) => x !== e.id && !e.bookmark_keys.includes(x))
      : [...ids, e.id];
    localStorage.setItem(key + "-passes", JSON.stringify(next));
    setIds(next);
  }
  useEffect(() => {
    star(JSON.parse(localStorage.getItem(key) || "[]"));
  }, [key]);
  useEffect(() => {
    if (!user) return;
    let active = true;
    const query = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => v),
    );
    const match = mine ? null : intentSearch(filters.q);
    if (match) query.delete("q");
    async function refresh() {
      try {
        const rows = await api(
          mine ? "/bookings/me" : "/events/search?" + query,
        );
        if (active) list(match ? rows.filter(match) : rows);
      } catch (e) {
        if (active) fail(e.message);
      }
    }
    const timer = setTimeout(refresh, 150),
      poll = setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(poll);
      clearTimeout(timer);
    };
  }, [user, filters, mine, version]);
  async function perform(fn) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  function navigate(t) {
    list(null);
    set({});
    go(t);
    expand(false);
    fail("");
    window.scrollTo(0, 0);
  }
  if (!user)
    return (
      <Auth
        busy={busy}
        error={error}
        submit={(reg, body) =>
          perform(async () => {
            const u = await api(
              "/auth/" + (reg ? "register" : "login"),
              "POST",
              body,
            );
            sessionStorage.setItem("session", JSON.stringify(u));
            play(
              !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
            );
            setUser(u);
          })
        }
      />
    );
  function open(action, event = {}) {
    fail("");
    show({ action, event, key: crypto.randomUUID() });
  }
  function save(data) {
    perform(async () => {
      const { action: entry, event: e, key } = modal;
      const action = entry === "Explore" ? "Book" : entry;
      const path = "/events/" + e.id;
      const [url, method = "POST"] = {
        Book: [path + "/book"],
        Cancel: ["/bookings/" + e.id + "/cancel"],
        "New event": ["/events"],
        Edit: [path, "PUT"],
        Delete: [path, "DELETE"],
        "Add seats": [path + "/add-seats"],
      }[action];
      if (action !== "Edit" || Object.keys(data).length)
        await api(url, method, data, action === "Book" ? key : undefined);
      show(null);
      reload((v) => v + 1);
      if (action === "Book") navigate("My bookings");
    });
  }
  function field(k, label, type = "text") {
    return (
      <input
        type={type}
        min={type === "number" ? 0 : undefined}
        aria-label={label}
        placeholder={label}
        value={filters[k] || ""}
        onChange={(e) => set({ ...filters, [k]: e.target.value })}
      />
    );
  }
  const visible = items?.filter((e) =>
    only ? bookmarked(e) : tab !== "Saved" || saved.includes(e.id),
  );
  const picks =
    tab === "Discover" && visible
      ? recommend(catalog, visible, saved, history)
      : [];
  return (
    <>
      {intro && (
        <div className="intro">
          <div className="lights" />
          <div className="wordmark">
            encore<span>.</span>
          </div>
        </div>
      )}
      <header>
        <div className="wrap flex items-center justify-between">
          <Logo />
          <nav className="flex">
            {["Discover", "Saved", "My bookings", "Saved tickets"].map((t) => (
              <button
                key={t}
                className={tab === t ? "active" : ""}
                onClick={() => navigate(t)}
              >
                {t}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <span className="avatar" title={user.email}>
              {user.email[0].toUpperCase()}
            </span>
            <button
              aria-label="Sign out"
              onClick={() =>
                perform(async () => {
                  await api("/auth/logout", "POST");
                  sessionStorage.removeItem("session");
                  setUser(null);
                  navigate("Discover");
                })
              }
            >
              <LogOut size={19} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <h1>
            {tab === "Discover" ? "Upcoming events" : tab}
            <span>.</span>
          </h1>
          {user.admin && !mine && (
            <button className="primary" onClick={() => open("New event")}>
              <Plus size={18} />
              New event
            </button>
          )}
        </div>
        {!mine && (
          <>
            <select
              className="city"
              aria-label="Country"
              value={filters.country || ""}
              onChange={(e) => set({ ...filters, country: e.target.value })}
            >
              <option value="">Worldwide</option>
              {countries.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <div className="flex gap-3 mb-4">
              <div className="relative grow">
                <Search className="absolute top-4 left-4" size={19} />
                {field("q", "Search events")}
              </div>
              <button
                className="filter"
                aria-expanded={expanded}
                onClick={() => expand(!expanded)}
              >
                <SlidersHorizontal size={17} /> Filters
              </button>
            </div>
            {!filters.q && (
              <p className="trySearch">
                Try “concerts in Kolkata under ₹1,500 for 3 people”
              </p>
            )}
            {expanded && (
              <section className="grid grid-cols-2 md:grid-cols-3 gap-x-4 pb-5">
                {[
                  ["name", "Name"],
                  ["venue", "Venue"],
                  ["date_from", "From (UTC)", "date"],
                  ["date_to", "Through (UTC)", "date"],
                  ["min_price", "Min price", "number"],
                  ["max_price", "Max price", "number"],
                ].map((a) => (
                  <label key={a[0]}>
                    {a[1]}
                    {field(...a)}
                  </label>
                ))}
                <button onClick={() => set({})}>Clear filters</button>
              </section>
            )}
            <div className="flex gap-2 flex-wrap chips">
              {[
                "All",
                "Music",
                "Theatre",
                "Sports",
                "Conference",
                "Workshop",
              ].map((t) => (
                <button
                  key={t}
                  className={(filters.category || "All") === t ? "chosen" : ""}
                  onClick={() =>
                    set({ ...filters, category: t === "All" ? "" : t })
                  }
                >
                  {t}
                </button>
              ))}
            </div>
          </>
        )}

        {picks.length > 0 && (
          <aside className="matches">
            <strong>For you</strong>
            <span>Based on saves and bookings</span>
            {picks.map((e) => (
              <button key={e.id} onClick={() => open("Book", e)}>
                {e.name} ↗
              </button>
            ))}
          </aside>
        )}
        {!modal && <p role="alert">{error}</p>}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visible?.map((e) => (
            <Card
              bookmarked={bookmarked(e)}
              togglePass={togglePass}
              key={e.id}
              e={e}
              admin={user.admin}
              open={open}
              saved={saved.includes(e.id)}
              toggle={() => {
                const next = saved.includes(e.id)
                  ? saved.filter((x) => x !== e.id)
                  : [...saved, e.id];
                star(next);
                localStorage.setItem(key, JSON.stringify(next));
              }}
            />
          ))}
        </div>
        {!visible && !error && <p>Loading…</p>}
        {visible?.length === 0 && (
          <section className="py-12 text-center">
            <h3>
              {mine
                ? "No bookings yet"
                : tab === "Saved"
                  ? "No saved events found"
                  : "No matching events"}
            </h3>
            <button
              className="primary mx-auto"
              onClick={() => navigate("Discover")}
            >
              Explore all events
            </button>
          </section>
        )}
      </main>
      {modal && (
        <Action
          api={api}
          modal={modal}
          error={error}
          busy={busy}
          close={() => {
            show(null);
            fail("");
          }}
          save={save}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
