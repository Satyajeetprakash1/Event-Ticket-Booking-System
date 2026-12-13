import markets
import seating
from fastapi import Header
from models import Purchase
from datetime import date
from models import Event, Edit, Add, utc, Price
import hashlib, secrets, sqlite3, time
from contextlib import contextmanager
from fastapi import FastAPI, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field


@contextmanager
def database(path, write=False):
    db = sqlite3.connect(path, timeout=10)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys=ON")
        with db:
            if write:
                db.execute("BEGIN IMMEDIATE")
            yield db
    finally:
        db.close()


class Credentials(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=254)
    password: str = Field(min_length=8, max_length=256)


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def password_hash(password, salt):
    return hashlib.scrypt(
        password.encode(), salt=salt, n=2**15, r=8, p=1, maxmem=67108864
    )


def create_app(path="encore.db"):
    api = FastAPI(title="Encore")
    with database(path) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT,code TEXT UNIQUE,name TEXT,venue TEXT,category TEXT,starts_at TEXT,cents INTEGER,seats INTEGER CHECK(seats>=0));
        CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY,user_id INTEGER REFERENCES users,event_id INTEGER REFERENCES events,tickets INTEGER,total_cents INTEGER,booked_at TEXT,status TEXT DEFAULT "confirmed",request_key TEXT,UNIQUE(user_id,request_key));
        CREATE INDEX IF NOT EXISTS event_bookings ON bookings(event_id);
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,salt BLOB,hash BLOB,admin INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES users,expires REAL);
        """)

        seating.migrate(db)
        markets.migrate(db)

    def current(auth: HTTPAuthorizationCredentials = Depends(HTTPBearer())):
        with database(path) as db:
            row = db.execute(
                "SELECT users.* FROM sessions JOIN users ON users.id=user_id WHERE token=? AND expires>?",
                (digest(auth.credentials), time.time()),
            ).fetchone()
            if not row:
                raise HTTPException(401, "Please sign in again")
            return row

    def admin(user=Depends(current)):
        if not user["admin"]:
            raise HTTPException(403, "Admin only")

    def authenticate(body, register):
        email = body.email.lower()
        with database(path) as db:
            row = db.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
            salt = row["salt"] if row else secrets.token_bytes(16)
            hashed = password_hash(body.password, salt)
            if register:
                try:
                    db.execute(
                        "INSERT INTO users(email,salt,hash,admin) VALUES(?,?,?,?)",
                        (email, salt, hashed, False),
                    )
                except sqlite3.IntegrityError:
                    raise HTTPException(409, "Email already registered")
                row = db.execute(
                    "SELECT * FROM users WHERE email=?", (email,)
                ).fetchone()
            elif not row or not secrets.compare_digest(hashed, row["hash"]):
                raise HTTPException(401, "Invalid email or password")
            token = secrets.token_urlsafe(32)
            db.execute(
                "INSERT INTO sessions VALUES(?,?,?)",
                (digest(token), row["id"], time.time() + 86400),
            )
            return dict(token=token, email=email, admin=bool(row["admin"]))

    @api.post("/api/auth/register", status_code=201)
    def register(body: Credentials):
        return authenticate(body, True)

    @api.post("/api/auth/login")
    def login(body: Credentials):
        return authenticate(body, False)

    @api.post("/api/auth/logout")
    def logout(auth: HTTPAuthorizationCredentials = Depends(HTTPBearer())):
        with database(path) as db:
            db.execute(
                "DELETE FROM sessions WHERE token=?", (digest(auth.credentials),)
            )

    def lookup(db, id):
        row = db.execute("SELECT * FROM events WHERE id=?", (id,)).fetchone()
        if not row:
            raise HTTPException(404, "Event not found")
        return row

    def public(row):
        data = dict(row)
        data["currency"] = markets.currencies[data["country"]]
        data["price"] = data.pop("cents") / 100
        return data

    @api.get("/api/events")
    @api.get("/api/events/search")
    def events(
        country: str = "",
        city: str = "",
        q: str = "",
        name: str = "",
        venue: str = "",
        category: str = "",
        date_from: date | None = None,
        date_to: date | None = None,
        min_price: Price | None = None,
        max_price: Price | None = None,
        user=Depends(current),
    ):
        clauses = ["starts_at>?"]
        args = [utc()]
        if country:
            clauses.append("country=? COLLATE NOCASE")
            args.append(country.strip())
        if city:
            clauses.append("city=? COLLATE NOCASE")
            args.append(city.strip())
        for key, value in [
            ("name", name),
            ("venue", venue),
            ("category", category),
            ("name||' '||venue||' '||category", q),
        ]:
            if value:
                clauses.append(f"instr(lower({key}),lower(?))>0")
                args.append(value)
        for key, value in [
            ("substr(starts_at,1,10)>=", date_from),
            ("substr(starts_at,1,10)<=", date_to),
            ("cents>=", min_price),
            ("cents<=", max_price),
        ]:
            if value is not None:
                clauses.append(key + "?")
                args.append(
                    int(value * 100) if key.startswith("cents") else value.isoformat()
                )
        with database(path) as db:
            return [
                public(row)
                for row in db.execute(
                    "SELECT * FROM events WHERE "
                    + " AND ".join(clauses)
                    + " ORDER BY starts_at,id",
                    args,
                )
            ]

    def save(body, id=None):
        data = body.values()
        if not data:
            raise HTTPException(422, "No changes supplied")
        with database(path, True) as db:
            current_event = lookup(db, id) if id is not None else None
            country = data.get("country") or (
                current_event["country"]
                if current_event
                else markets.country_for(data.get("city", ""))
            )
            if country not in markets.currencies:
                raise HTTPException(422, "Select a supported country")
            if (
                current_event
                and markets.currencies[current_event["country"]]
                != markets.currencies[country]
                and "cents" not in data
            ):
                raise HTTPException(422, "Enter a price in the new currency")
            if markets.currencies[country] == "JPY" and data.get("cents", 0) % 100:
                raise HTTPException(422, "Enter a whole yen amount")
            try:
                if id is None:
                    data.setdefault("venue_type", "indoor")
                    data["country"] = country
                    data = {"city": "", "latitude": None, "longitude": None, **data}
                    id = db.execute(
                        "INSERT INTO events(code,name,venue,category,starts_at,cents,seats,city,latitude,longitude,country,venue_type) VALUES(:code,:name,:venue,:category,:starts_at,:cents,:seats,:city,:latitude,:longitude,:country,:venue_type)",
                        data,
                    ).lastrowid
                else:
                    if (
                        "venue_type" in data
                        and data["venue_type"] != current_event["venue_type"]
                        and db.execute(
                            "SELECT 1 FROM bookings WHERE event_id=?", (id,)
                        ).fetchone()
                    ):
                        raise HTTPException(
                            409, "Venue layout is locked after the first booking"
                        )
                    if "seats" in data:
                        state = seating.inventory(db, lookup(db, id))
                        if state["taken"] and state["taken"][-1] > data["seats"] + len(
                            state["taken"]
                        ):
                            raise HTTPException(409, "Cannot remove a booked seat")
                    # Only validated model field names become SQL identifiers.
                    assignments = ",".join(f"{key}=:{key}" for key in data)
                    db.execute(
                        f"UPDATE events SET {assignments} WHERE id=:id",
                        data | dict(id=id),
                    )
            except sqlite3.IntegrityError:
                raise HTTPException(409, "Event code already exists")
            return public(lookup(db, id))

    @api.post("/api/events", status_code=201)
    def add(body: Event, _=Depends(admin)):
        return save(body)

    @api.put("/api/events/{id}")
    def update(id: int, body: Edit, _=Depends(admin)):
        return save(body, id)

    @api.delete("/api/events/{id}")
    def delete(id: int, _=Depends(admin)):
        with database(path, True) as db:
            lookup(db, id)
            if db.execute("SELECT 1 FROM bookings WHERE event_id=?", (id,)).fetchone():
                raise HTTPException(
                    409, "This event has booking history and cannot be deleted"
                )
            db.execute("DELETE FROM events WHERE id=?", (id,))
            return {"deleted": id}

    @api.post("/api/events/{id}/add-seats")
    def increase(id: int, body: Add, _=Depends(admin)):
        with database(path, True) as db:
            db.execute("UPDATE events SET seats=seats+? WHERE id=?", (body.seats, id))
            return public(lookup(db, id))

    @api.get("/api/events/{id}/seats")
    def seat_map(id: int, user=Depends(current)):
        with database(path) as db:
            db.execute("BEGIN")
            return seating.inventory(db, lookup(db, id))

    def receipt(db, row):
        data = dict(row)
        seats = seating.passes(db, row["id"])
        data["seat_ids"] = [p["seat"] for p in seats]
        data["bookmark_keys"] = [p["reference"] for p in seats]
        data.pop("request_key")
        data["total"] = data.pop("total_cents") / 100
        return data

    @api.post("/api/events/{id}/book", status_code=201)
    def book(
        id: int,
        body: Purchase,
        user=Depends(current),
        idempotency_key: str | None = Header(
            default=None, min_length=1, max_length=128
        ),
    ):
        # Acquire the SQLite writer lock before reading stock or the retry key.
        with database(path, True) as db:
            if idempotency_key:
                previous = db.execute(
                    "SELECT * FROM bookings WHERE user_id=? AND request_key=?",
                    (user["id"], idempotency_key),
                ).fetchone()
                if previous:
                    if (
                        previous["event_id"] != id
                        or previous["tickets"] != body.tickets
                        or previous["payment_method"] != body.payment_method
                    ):
                        raise HTTPException(
                            409, "Request key already used for another purchase"
                        )
                    if body.seat_ids is not None and sorted(body.seat_ids) != [
                        p["seat"] for p in seating.passes(db, previous["id"])
                    ]:
                        raise HTTPException(409, "Retry with the original seats")
                    return receipt(db, previous)
            event = lookup(db, id)
            currency = markets.currencies[event["country"]]
            if (
                body.quoted_price is not None
                and body.quoted_price * 100 != event["cents"]
            ) or (body.quoted_currency and body.quoted_currency != currency):
                raise HTTPException(
                    409, "Price changed. Reopen the event to review the new total."
                )
            now = utc()
            if event["starts_at"] <= now:
                raise HTTPException(409, "Event already started")
            if event["seats"] < body.tickets:
                raise HTTPException(409, "Not enough seats available")
            seats = seating.select_seats(db, event, body.tickets, body.seat_ids)
            db.execute("UPDATE events SET seats=seats-? WHERE id=?", (body.tickets, id))
            bid = db.execute(
                "INSERT INTO bookings(user_id,event_id,tickets,total_cents,booked_at,request_key,currency,payment_method,reference) VALUES(?,?,?,?,?,?,?,?,hex(randomblob(12)))",
                (
                    user["id"],
                    id,
                    body.tickets,
                    event["cents"] * body.tickets,
                    now,
                    idempotency_key,
                    currency,
                    body.payment_method,
                ),
            ).lastrowid
            seating.issue(db, id, bid, seats)
            return receipt(
                db, db.execute("SELECT * FROM bookings WHERE id=?", (bid,)).fetchone()
            )

    @api.get("/api/bookings/me")
    def mine(user=Depends(current)):
        with database(path) as db:
            return [
                receipt(db, row)
                for row in db.execute(
                    """SELECT b.*,e.name,e.venue,e.category,e.starts_at,e.code,e.city,e.country,e.venue_type,e.latitude,e.longitude
                FROM bookings b JOIN events e ON e.id=b.event_id WHERE user_id=? ORDER BY b.id DESC""",
                    (user["id"],),
                )
            ]

    @api.post("/api/bookings/{id}/cancel")
    def cancel(id: int, user=Depends(current)):
        with database(path, True) as db:
            b = db.execute("SELECT * FROM bookings WHERE id=?", (id,)).fetchone()
            if not b:
                raise HTTPException(404, "Booking not found")
            if b["user_id"] != user["id"]:
                raise HTTPException(403, "Only the buyer can cancel")
            if b["status"] != "confirmed":
                raise HTTPException(409, "Already cancelled")
            if lookup(db, b["event_id"])["starts_at"] <= utc():
                raise HTTPException(409, "Event already started")
            db.execute("UPDATE passes SET active=0 WHERE booking_id=?", (id,))
            db.execute("UPDATE bookings SET status='cancelled' WHERE id=?", (id,))
            db.execute(
                "UPDATE events SET seats=seats+? WHERE id=?",
                (b["tickets"], b["event_id"]),
            )
            return receipt(
                db, db.execute("SELECT * FROM bookings WHERE id=?", (id,)).fetchone()
            )

    return api
