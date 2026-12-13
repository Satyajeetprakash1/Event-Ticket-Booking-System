# Encore · Event ticket booking

Encore is a React single-page ticket desk for local events. Discover a show, save it, book seats and export a calendar entry. Organizers can create events, update details, add inventory and remove events without booking history. Twelve sample events span Kolkata, Mumbai, New Delhi, New York, London, Tokyo and Sydney. Worldwide lists all upcoming events in this database. Organizers can add other cities. Select a country to see all its cities with upcoming events. Prices use the event country's currency.

![Discover upcoming events](docs/discover.png)

## Illustrated event collection

All twelve demo event codes have individual artwork linked to the program and location. For example, ORB shows Aquatica's waterslides and festival stage, BOM shows a guitar in Mumbai monsoon rain, and TYO shows baseball beneath the roof of Tokyo Dome. The illustrations are artistic interpretations. The same scene appears in discovery, saved events, checkout and booking history. New event codes receive a title and location cover until artwork is assigned in `src/Poster.jsx`. The motion layer in `src/poster.css` respects reduced-motion preferences.

[See all twelve event covers](docs/catalogue.png)

## Account and checkout

![Sign in](docs/login.png)

The cinematic opening lasts about two seconds. The dashboard opens automatically. The operating system’s reduced-motion preference bypasses the animation.

Select **Book**, select seats and choose **Continue to payment**. Pick UPI, credit or debit card, Pay later, Gift card or Wallet. **Confirm demo payment** rechecks the quoted unit price, currency and availability in the same transaction as the booking. Seats remain available to others until confirmation. The simulation stores the selected method and collects no financial credentials. Use **Change seats** to revise a selection.

![Demo checkout](docs/payment.png)

Countries come from upcoming events. The admin country list uses territory and currency data from Babel 2.19 (Unicode CLDR). Organizers set local face values. The five example currencies are INR, USD, GBP, JPY and AUD. Worldwide price filters compare numeric face values across currencies. Existing INR receipts retain their original amount and currency. Upgrading assigns country names to the original demo cities and defaults other legacy entries to India. Review custom events after upgrading, especially prices and locations. Back up encore.db before the first run.

## Discovery and seating

**For you** ranks upcoming events using a local TF-IDF model and cosine similarity. It learns a preference vector from saved events and confirmed purchases, weighting bookings twice as heavily as saves. It skips sold-out and previously selected shows. Recommendations appear after a save or a booking when the current results contain a match. The browser computes them locally without an external AI service.

Search understands common group sizes and price phrases, such as “concerts in Kolkata under ₹1,500 for 3 people”. This is a rule-based parser with limited English vocabulary. Amounts without currency symbols use the numeric price of each result. **Find seats** ranks contiguous blocks of one to five in a row, respecting the central aisle, availability and the selected front, center or back preference. Manual booking allows more seats.

## Venue explorer

**Explore 3D** opens a Three.js simulation on each card. Drag to orbit, pinch or scroll to zoom, and switch between Inside, Outside, Audience and Stage. The viewer renders schematic models using the organizer’s venue type and the event’s inventory. These are illustrative environments, not scanned replicas or live video. The separate Mapbox tab uses the actual coordinates provided for each event. If WebGL is unavailable, use Top view for numbered seats or Capacity for general admission.

| Venue type | Example | Reservation |
| --- | --- | --- |
| Indoor hall | Academy of Fine Arts | Numbered chairs |
| Stadium | Tokyo Dome | Numbered chairs in the current 80-seat section |
| Open ground | Eco Park | General admission up to available capacity |

The audience figures and stadium surround are scenery. The ticket selector and capacity counter are authoritative. In the 3D tour, tap a colored chair to toggle it, or select a group with Find seats. On open grounds choose a quantity. The server allocates internal inventory slots and the receipt shows the quantity. Organizers can choose the type when creating events. The first booking locks that layout to protect receipts. Older custom events default to indoor unless they match one of the original sample venue names.

![Open ground](docs/open.png)
![Stadium exterior](docs/outside.png)
![Stadium interior](docs/stadium.png)
![Separate passes for repeat bookings](docs/repeat.png)


![Selecting individual seats](docs/seating.png)

Select a country, choose **Book**, then use **Venue map** to see the venue with Mapbox Standard. Drag to pan, zoom in and use right-drag to tilt or rotate. A WebGL-capable browser, internet access, and an authorized public token are needed. The local ZIP includes a Git-ignored `.env.local`. For a bundle clone, create this file beside package.json before building and set `VITE_MAPBOX_TOKEN=your_public_token`. Restart Vite or rebuild after changing it. Browser builds expose public tokens to visitors. Keep secret tokens out of this file.

Use **3D seats** to rotate the illustrated auditorium or **Top view** for a flat plan. Sample pins are approximate. The consistent ten-seat rows are a simulation, independent of actual venue floor plans. Inventory comes from Encore and refreshes every 2.5 seconds in the picker. Each performance has its own inventory. A seat is secured when the server confirms the booking. A conflict rejects the entire request. Cancelling a booking releases its seats together. Existing quantity-only bookings get assigned numbers on first startup. Back up an existing database before upgrading and rerun the seed command to add new examples.

The booking API accepts `{"tickets":2,"seat_ids":[1,2]}` (A1 and A2) or assigns available seats for a quantity-only request. GET `/api/events/{id}/seats` returns capacity and occupied seat numbers. Search accepts country and city parameters. The database assigns one unique random reference per booking. All tickets purchased together share that reference and QR. Replaying the same idempotency key returns the original receipt. A fresh booking gets a fresh pass, even at the same event. The booking ID and seat list identify a particular reservation. Gate validation and external ticket sales feeds are outside this demo. **Save ticket** bookmarks a pass on this browser under **Saved tickets**. Only confirmed booking cards display their QR. On first launch the upgrade assigns individual references to old receipts. Retire any printed account-level codes and use the new passes in My bookings.

## Run locally

Use Python 3.12, Node.js 24 with npm, and Git. SQLite comes with Python. If starting with the bundle, run the following in the directory containing it.

```sh
git clone Encore-Gallery.bundle encore
cd encore
```

For a ZIP, extract it and open the folder containing this README. Run all remaining commands there. On Windows use `.venv\Scripts\Activate.ps1` in PowerShell for activation.

```sh
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm ci
npm run build
python manage.py seed
python -m uvicorn server:app --host 127.0.0.1 --port 8000
```

Open [Encore](http://127.0.0.1:8000) and select **Register**. Use a valid email and 8–256 character password. Seeding is optional and skips existing codes. The database persists in `encore.db`. Set `ENCORE_DB` consistently for the server and management commands to change its path.

For admin access, register your own account first. In a second terminal activate the same environment and run the following with your registered email.

```sh
python manage.py promote you@example.org
```

Sign out and back in. Choose **New event** or use the controls below a card. The registration API cannot assign roles. The promotion command requires local database access. No administrator password ships with the project.

For development, run `python -m uvicorn server:app --reload` on port 8000 and `npm run dev` in another terminal. Visit [Vite](http://localhost:5173). Its proxy sends API traffic to FastAPI. Rebuild and restart the server to serve fresh static assets directly.

## Explore the API

[Interactive OpenAPI documentation](http://127.0.0.1:8000/docs) lists request schemas. Register or log in with a JSON object containing `email` and `password`. Copy the returned token into **Authorize** or use the header `Authorization: Bearer TOKEN`. The API returns JSON.

| Method and path | Access | Behaviour |
| --- | --- | --- |
| POST /api/auth/register | Public | Create account and session |
| POST /api/auth/login | Public | Issue a 24-hour bearer token |
| POST /api/auth/logout | Session | Revoke that token |
| GET /api/events | Session | Upcoming events by start time |
| GET /api/events/search | Session | Combine country, city, q, name, venue, category, date_from, date_to, min_price and max_price |
| POST /api/events | Admin | Create with the fields below |
| PUT /api/events/{id} | Admin | Update any non-empty subset of event fields |
| DELETE /api/events/{id} | Admin | Delete only if no booking refers to this event |
| POST /api/events/{id}/add-seats | Admin | Add inventory with `{"seats":50}` |
| POST /api/events/{id}/book | Session | Reserve with `{"tickets":2}` and optional Idempotency-Key header |
| GET /api/bookings/me | Session | List only the caller’s receipts, newest first |
| POST /api/bookings/{id}/cancel | Buyer | Cancel once before the start time |

Example event payload

```json
{
  "code": "ART-30",
  "name": "Print Studio",
  "venue": "Gallery One, Kolkata",
  "venue_type": "indoor",
  "category": "Workshop",
  "starts_at": "2030-09-12T18:30:00+05:30",
  "price": 299.50,
  "seats": 24
}
```

Dates in search use inclusive UTC calendar days (YYYY-MM-DD). The UI displays local times. Prices are entered in the local currency with up to two decimal places, or whole yen for JPY. The database stores hundredths as integers. Codes are trimmed and uppercased. Invalid input yields 422, missing authentication 401, forbidden actions 403, missing records 404 and business conflicts 409.

## How consistency works

- **Two buyers, one seat.** Each writer obtains a SQLite write lock with `BEGIN IMMEDIATE` before checking stock. The seat change and receipt insertion commit together. An exception rolls both back. Cancellation uses the same boundary for ownership, status, time and seat restoration.
- **Repeated requests.** The browser generates a UUID when the booking dialog opens. A repeated request using that key and payload returns the existing booking. Changing the event or count with the same key returns 409. A new dialog represents a new purchase.
- **Price history.** Each booking stores the total charged at confirmation. Later edits change the event listing while preserving that total. Even cancelled receipts prevent hard deletion of the event. Current event names, venue and times are joined when reading receipts.
- **Access.** Passwords use scrypt with per-user random salts. The database stores digests of random opaque tokens. The tab keeps its token in session storage. Admin status is checked in the database on each request.
- **Client features.** Saved IDs persist by email in the current browser. Listings refresh every 15 seconds. A confirmed upcoming booking offers an iCalendar download. This is a one-time calendar file. Cancelling in Encore does not remove an imported entry.

## Tests and screenshots

See the [test report](docs/test-report.txt). Tests create temporary on-disk databases. The browser test launches its own server on a free local port. Run the following after building the frontend.

```sh
python -m coverage run --source=app,models,seating,markets -m unittest -v
python -m coverage report -m
node --test smart.test.js
python -m pip install -r requirements-browser.txt
python -m playwright install chromium
python browser_test.py --screenshots
```

On a minimal Linux host, install browser dependencies with `python -m playwright install --with-deps chromium`. Set `CHROMIUM` to an existing compatible executable if needed. Omit `--screenshots` to leave the images alone. The GitHub Actions workflow runs API coverage with a 95% statement threshold, builds the SPA and runs the browser test. To inspect test-first development, run `git log --reverse --format=full` in a bundle clone.

![Confirmed booking](docs/tickets.png)
![Organizer creating a show](docs/admin.png)
<img src="docs/mobile.png" alt="Mobile organizer view" width="320">

## Project map and limits

`app.py` contains the FastAPI factory, SQLite transactions and routes. `models.py` validates inputs. `server.py` mounts the build and `manage.py` handles local operations. React state and API calls live in `src/main.jsx`, with forms in `src/ui.jsx` and event illustrations in `src/Poster.jsx`. Tailwind and responsive CSS live in `src/style.css`.

This is a local assessment application. Booking records a price without processing payments. SQLite serializes writers and is intended here for a single host. Before public use, add HTTPS, login throttling, a managed session strategy, backups and migration tooling. Test against the expected production load. The client refresh interval can leave a stale button briefly visible, so the API always enforces the time and stock checks.

## My AI Usage

ChatGPT image generation produced the twelve original event illustrations in two sheets. Codex implemented the artwork mapping, animated lighting and weather effects, and browser tests for image loading and event identity.

OpenAI Codex in ChatGPT was used throughout this session. The requester supplied the assessment and asked for additional features. Codex chose the architecture, wrote the test cases and implementation, ran the commands, inspected failures, made commits, generated screenshots from the running application and drafted the documentation. The work involved substantial AI authorship. There is no measured percentage or claim of independent manual implementation.

The workflow benefited most from turning rules into executable examples before adding routes. In particular, racing two connections exposed what the transaction boundary had to protect. Browser automation brought another lesson. A successful production build could not establish that an organizer could submit a form. The first browser run encountered an ambiguous accessible label, which prompted a more specific label and another run. Coverage also has limits. Executing most statements in four Python modules does not validate every combination of input, every browser or production readiness.

The local Git author is a project identity. AI-assisted commits carry an OpenAI Codex co-author trailer. The file in `prompts/` is a manual copy of the visible exchange available during packaging. It is not a native export and cannot contain the subsequent delivery message. Before submitting, include the complete unedited conversation export or its share link in that folder and add any later AI sessions. Review the implementation and add your own reflection on what you verified and changed.
