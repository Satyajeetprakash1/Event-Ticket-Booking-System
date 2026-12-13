import React from "react";
import kolkata from "./art/kolkata.png";
import world from "./art/world.png";
import "./poster.css";

// Each illustration sheet is two columns by three rows. Use the event code
// so changing the order of the results never changes the artwork.
const prints = {
  ORB: [
    kolkata,
    0,
    0,
    "A ringed planet over Aquatica’s illuminated waterslides and festival stage",
  ],
  PLAY: [
    kolkata,
    1,
    0,
    "A theatre mask and an empty chair lit between velvet curtains",
  ],
  RUN: [kolkata, 0, 1, "Runners on the lakeside track at Eco Park at dawn"],
  FORM: [kolkata, 1, 1, "Architectural forms suspended over Biswa Bangla"],
  LATE: [
    kolkata,
    0,
    2,
    "Saxophone and smoky amber lights at a Kolkata music club",
  ],
  INK: [
    kolkata,
    1,
    2,
    "An origami crane rising from a wave of ink in a gallery",
  ],
  NYC: [
    world,
    0,
    0,
    "A neon sound wave above Madison Square Garden at midnight",
  ],
  LON: [world, 1, 0, "A violin among spring blossoms beside Royal Albert Hall"],
  TYO: [world, 0, 1, "A baseball soaring above the diamond at Tokyo Dome"],
  SYD: [world, 1, 1, "A ballet leap against the sails of Sydney Opera House"],
  BOM: [
    world,
    0,
    2,
    "A guitar and a yellow umbrella outside a rain-soaked Mumbai concert hall",
  ],
  DEL: [
    world,
    1,
    2,
    "A vintage microphone beneath Delhi’s colorful courtyard canopy",
  ],
};

export function Poster({ event }) {
  const print = prints[event.code];
  if (!print)
    return (
      <div className="guestPoster">
        <small>{event.city || event.venue}</small>
        <strong>{event.name}</strong>
      </div>
    );
  const [sheet, x, y, description] = print;
  return (
    <div className="poster" data-scene={event.code}>
      <img
        src={sheet}
        alt={description}
        draggable={false}
        style={{ left: `-${100 * x}%`, top: `-${100 * y}%` }}
      />
      <div className="atmosphere" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <i
            key={i}
            style={{
              "--position": ((i * 37 + 9) % 96) + "%",
              "--delay": -i * 0.69 + "s",
            }}
          />
        ))}
      </div>
    </div>
  );
}
