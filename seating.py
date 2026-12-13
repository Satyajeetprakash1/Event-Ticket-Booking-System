import secrets
from itertools import islice
from fastapi import HTTPException


def inventory(db, event):
    taken = [
        r[0]
        for r in db.execute(
            "SELECT seat FROM passes WHERE event_id=? AND active=1 ORDER BY seat",
            (event["id"],),
        )
    ]
    return dict(capacity=event["seats"] + len(taken), taken=taken)


def select_seats(db, event, quantity, requested):
    state = inventory(db, event)
    taken = set(state["taken"])
    capacity = state["capacity"]
    if requested is None:
        return list(
            islice((i for i in range(1, capacity + 1) if i not in taken), quantity)
        )
    if len(requested) != quantity or len(set(requested)) != quantity:
        raise HTTPException(422, "Choose one distinct seat per ticket")
    if any(i > capacity or i in taken for i in requested):
        raise HTTPException(409, "Seat unavailable. Choose another seat.")
    return sorted(requested)


def issue(db, event_id, bid, seats, active=True):
    db.executemany(
        "INSERT INTO passes VALUES(?,?,?,?,?)",
        ((secrets.token_hex(12).upper(), event_id, bid, i, active) for i in seats),
    )


def passes(db, bid):
    return [
        dict(row)
        for row in db.execute(
            "SELECT seat,reference FROM passes WHERE booking_id=? ORDER BY seat", (bid,)
        )
    ]


def migrate(db):
    db.execute("BEGIN IMMEDIATE")
    if "city" not in {r[1] for r in db.execute("PRAGMA table_info(events)")}:
        db.execute("ALTER TABLE events ADD COLUMN city TEXT DEFAULT ''")
        db.execute("ALTER TABLE events ADD COLUMN latitude REAL")
        db.execute("ALTER TABLE events ADD COLUMN longitude REAL")
    db.execute(
        """CREATE TABLE IF NOT EXISTS passes(reference TEXT PRIMARY KEY,event_id INTEGER REFERENCES events,booking_id INTEGER REFERENCES bookings,seat INTEGER,active INTEGER)"""
    )
    db.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS occupied ON passes(event_id,seat) WHERE active=1"
    )
    db.execute("CREATE INDEX IF NOT EXISTS by_booking ON passes(booking_id)")
    # Older purchases recorded only a quantity. Give confirmed bookings consecutive seats.
    for b in db.execute(
        "SELECT * FROM bookings WHERE NOT EXISTS(SELECT 1 FROM passes WHERE booking_id=bookings.id) ORDER BY id"
    ):
        active = b["status"] == "confirmed"
        start = db.execute(
            "SELECT COALESCE(MAX(seat),0)+1 FROM passes WHERE active=1 AND event_id=?",
            (b["event_id"],),
        ).fetchone()[0]
        issue(db, b["event_id"], b["id"], range(start, start + b["tickets"]), active)
