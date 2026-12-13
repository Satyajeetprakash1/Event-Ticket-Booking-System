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
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,salt BLOB,hash BLOB,admin INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES users,expires REAL);
        """)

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
        data["price"] = data.pop("cents") / 100
        return data

    @api.get("/api/events")
    @api.get("/api/events/search")
    def events(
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
            try:
                if id is None:
                    id = db.execute(
                        "INSERT INTO events(code,name,venue,category,starts_at,cents,seats) VALUES(:code,:name,:venue,:category,:starts_at,:cents,:seats)",
                        data,
                    ).lastrowid
                else:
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
            db.execute("DELETE FROM events WHERE id=?", (id,))
            return {"deleted": id}

    @api.post("/api/events/{id}/add-seats")
    def increase(id: int, body: Add, _=Depends(admin)):
        with database(path, True) as db:
            db.execute("UPDATE events SET seats=seats+? WHERE id=?", (body.seats, id))
            return public(lookup(db, id))

    return api
