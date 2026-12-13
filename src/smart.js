// A local content-based recommender. Fit TF-IDF vectors on the current catalogue
// and use the weighted centroid of recent bookings and saves as the user profile.
function features(event) {
  const words = event.name.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  return new Map([
    ...words.map((w) => ["word:" + w, 1]),
    ["category:" + event.category, 4],
    ["city:" + event.city, 2],
    ["type:" + event.venue_type, 1],
    ["venue:" + event.venue, 1],
  ]);
}
function unit(vector) {
  const length =
    Math.sqrt([...vector.values()].reduce((sum, n) => sum + n * n, 0)) || 1;
  return new Map([...vector].map(([k, v]) => [k, v / length]));
}
export function recommend(catalog, candidates, saved, bookings) {
  const history = bookings.filter((b) => b.status === "confirmed");
  const sources = [
    ...catalog.filter((e) => saved.includes(e.id)).map((e) => [e, 1]),
    ...history.map((e) => [e, 2]),
  ];
  if (!sources.length) return [];
  const counts = new Map();
  for (const event of catalog)
    for (const key of features(event).keys())
      counts.set(key, (counts.get(key) || 0) + 1);
  function vector(event) {
    const v = features(event);
    for (const [key, n] of v)
      v.set(
        key,
        n * (1 + Math.log((1 + catalog.length) / (1 + (counts.get(key) || 0)))),
      );
    return unit(v);
  }
  const profile = new Map();
  for (const [e, weight] of sources)
    for (const [k, v] of vector(e))
      profile.set(k, (profile.get(k) || 0) + weight * v);
  function score(e) {
    let total = 0;
    for (const [k, v] of vector(e)) total += (profile.get(k) || 0) * v;
    return total;
  }
  const excluded = new Set([...saved, ...history.map((e) => e.event_id)]);
  return candidates
    .filter((e) => e.seats && !excluded.has(e.id))
    .map((e) => ({ ...e, score: score(e) }))
    .filter((e) => e.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

// Five seats on each side of an aisle. No group spans an aisle or row.
export function suggest(capacity, taken, count, preference) {
  const blocked = new Set(taken);
  let best = [],
    cost = Infinity;
  for (let i = 1; i <= capacity - count + 1; i++) {
    if (((i - 1) % 5) + count > 5) continue;
    const row = Math.floor((i - 1) / 10);
    const center = Math.abs(((i - 1) % 10) + (count - 1) / 2 - 4.5);
    const depth =
      preference === "front"
        ? row
        : preference === "back"
          ? Math.floor((capacity - 1) / 10) - row
          : Math.abs(row - Math.floor((capacity - 1) / 20));
    const score = depth * 6 + center;
    if (score >= cost) continue;
    const ids = Array.from({ length: count }, (_, n) => i + n);
    if (ids.some((id) => blocked.has(id))) continue;
    best = ids;
    cost = score;
  }
  return best;
}

// Turn an explicit budget or party-size phrase into local catalogue constraints.
// Leave ordinary text searches to the API.
export function intentSearch(input = "") {
  const text = input.toLowerCase();
  const budget = text.match(
    /\b(under|below|up to|within|max)\s*(₹|inr|usd|aud|gbp|jpy|£|¥|\$)?\s*([\d,]+(?:\.\d+)?)/,
  );
  const group = text.match(
    /\bfor\s+(\d+)\s*(?:people|friends|tickets?|guests?|seats?)?\b/,
  );
  if (!budget && !group) return null;
  const limit = budget ? Number(budget[3].replaceAll(",", "")) : Infinity;
  const symbol = budget?.[2];
  const currency =
    { "₹": "INR", $: "USD", "£": "GBP", "¥": "JPY" }[symbol] ||
    symbol?.toUpperCase();
  const terms =
    text
      .replace(budget?.[0] || "", "")
      .replace(group?.[0] || "", "")
      .replace(
        /\b(show me|find|events?|please|in|near|at|for|tickets?|available|a|the)\b/g,
        " ",
      )
      .replace(/\bconcerts?\b/g, "music")
      .replace(/\boutdoor\b/g, "ground")
      .match(/[\p{L}\p{N}]+/gu) || [];
  return (event) => {
    const metadata = [
      event.name,
      event.category,
      event.venue,
      event.city,
      event.country,
      event.venue_type,
    ]
      .join(" ")
      .toLowerCase();
    if (currency && currency !== event.currency) return false;
    if (event.price > limit || event.seats < Number(group?.[1] || 1))
      return false;
    if (["under", "below"].includes(budget?.[1]) && event.price === limit)
      return false;
    return terms.every((term) => metadata.includes(term));
  };
}
