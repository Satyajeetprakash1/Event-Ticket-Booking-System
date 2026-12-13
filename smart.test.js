import { test } from "node:test";
import assert from "node:assert/strict";
import { suggest, recommend } from "./src/smart.js";
test("seat finder respects aisles, rows and occupied chairs", () => {
  assert.deepEqual(suggest(10, [], 3, "center"), [3, 4, 5]);
  assert.deepEqual(suggest(12, [3, 8], 3, "front"), []);
  assert.deepEqual(suggest(12, [3, 8], 2, "back"), [11, 12]);
});
test("recommendations learn from saved shows and exclude sold out shows", () => {
  const shows = ["Music", "Sports", "Music", "Music"].map((category, id) => ({
    category,
    id,
    name: "Show " + id,
    venue_type: "indoor",
    city: "Mumbai",
    seats: id === 3 ? 0 : 5,
  }));
  assert.equal(recommend(shows, shows, [0], [])[0].id, 2);
});
test("natural language handles an INR budget and group size", async () => {
  const { intentSearch } = await import("./src/smart.js");
  const query = intentSearch("concerts in Kolkata under ₹1,500 for 3 people");
  const show = {
    category: "Music",
    name: "Orbit",
    venue: "Aquatica",
    city: "Kolkata",
    country: "India",
    currency: "INR",
    price: 1450,
    seats: 4,
  };
  assert.equal(query(show), true);
  for (const update of [
    { price: 1750 },
    { currency: "USD" },
    { city: "Mumbai" },
    { seats: 2 },
  ])
    assert.equal(query({ ...show, ...update }), false);
});
