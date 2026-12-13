# Encore · Event ticket booking

Encore is a React single-page ticket desk for local events. Discover a show, save it, book seats and export a calendar entry. Organizers can create events, update details, add inventory and remove events without booking history. Six optional Kolkata fixtures include a sold-out show.

![Discover upcoming events](docs/discover.png)

## Run locally

Use Python 3.12, Node.js 24 with npm, and Git. SQLite comes with Python. If starting with the bundle, run the following in the directory containing it.

```sh
git clone Encore.bundle encore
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
| GET /api/events/search | Session | Combine q, name, venue, category, date_from, date_to, min_price and max_price |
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
  "category": "Workshop",
  "starts_at": "2030-09-12T18:30:00+05:30",
  "price": 299.50,
  "seats": 24
}
```

Dates in search use inclusive UTC calendar days (YYYY-MM-DD). The UI displays local times. Prices are INR with at most two decimal places. The server uses integer paise for arithmetic. Codes are trimmed and uppercased. Invalid input yields 422, missing authentication 401, forbidden actions 403, missing records 404 and business conflicts 409.

## How consistency works

- **Two buyers, one seat.** Each writer obtains a SQLite write lock with `BEGIN IMMEDIATE` before checking stock. The seat change and receipt insertion commit together. An exception rolls both back. Cancellation uses the same boundary for ownership, status, time and seat restoration.
- **Repeated requests.** The browser generates a UUID when the booking dialog opens. A repeated request using that key and payload returns the existing booking. Changing the event or count with the same key returns 409. A new dialog represents a new purchase.
- **Price history.** Each booking stores the total charged at confirmation. Later edits change the event listing while preserving that total. Even cancelled receipts prevent hard deletion of the event. Current event names, venue and times are joined when reading receipts.
- **Access.** Passwords use scrypt with per-user random salts. The database stores digests of random opaque tokens. The tab keeps its token in session storage. Admin status is checked in the database on each request.
- **Client features.** Saved IDs persist by email in the current browser. Listings refresh every 15 seconds. A confirmed upcoming booking offers an iCalendar download. This is a one-time calendar file. Cancelling in Encore does not remove an imported entry.

## Tests and screenshots

See the [test report](docs/test-report.txt). Tests create temporary on-disk databases. The browser test launches its own server on a free local port. Run the following after building the frontend.

```sh
python -m coverage run --source=app,models -m unittest -v
python -m coverage report -m
python -m pip install -r requirements-browser.txt
python -m playwright install chromium
python browser_test.py --screenshots
```

On a minimal Linux host, install browser dependencies with `python -m playwright install --with-deps chromium`. Set `CHROMIUM` to an existing compatible executable if needed. Omit `--screenshots` to leave the images alone. The GitHub Actions workflow runs API coverage with a 95% statement threshold, builds the SPA and runs the browser test. To inspect test-first development, run `git log --reverse --format=full` in a bundle clone.

![Confirmed booking](docs/tickets.png)
![Organizer creating a show](docs/admin.png)
<img src="docs/mobile.png" alt="Mobile organizer view" width="320">

## Project map and limits

`app.py` contains the FastAPI factory, SQLite transactions and routes. `models.py` validates inputs. `server.py` mounts the build and `manage.py` handles local operations. React state and API calls live in `src/main.jsx`, with forms and original SVG poster artwork in `src/ui.jsx`. Tailwind and responsive CSS live in `src/style.css`.

This is a local assessment application. Booking records a price without processing payments. SQLite serializes writers and is intended here for a single host. Before public use, add HTTPS, login throttling, a managed session strategy, backups and migration tooling. Test against the expected production load. The client refresh interval can leave a stale button briefly visible, so the API always enforces the time and stock checks.

## My AI Usage

OpenAI Codex in ChatGPT was used throughout this session. The requester supplied the assessment and asked for additional features. Codex chose the architecture, wrote the test cases and implementation, ran the commands, inspected failures, made commits, generated screenshots from the running application and drafted the documentation. The work involved substantial AI authorship. There is no measured percentage or claim of independent manual implementation.

The workflow benefited most from turning rules into executable examples before adding routes. In particular, racing two connections exposed what the transaction boundary had to protect. Browser automation brought another lesson. A successful production build could not establish that an organizer could submit a form. The first browser run encountered an ambiguous accessible label, which prompted a more specific label and another run. Coverage also has limits. Executing every statement in two Python modules does not validate every combination of input, every browser or production readiness.

The local Git author is a project identity. AI-assisted commits carry an OpenAI Codex co-author trailer. The file in `prompts/` is a manual copy of the visible exchange available during packaging. It is not a native export and cannot contain the subsequent delivery message. Before submitting, include the complete unedited conversation export or its share link in that folder and add any later AI sessions. Review the implementation and add your own reflection on what you verified and changed.
