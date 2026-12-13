import os, sys
from datetime import datetime, timedelta, timezone
from app import create_app, database
from models import utc

shows = [
    ("ORB", "Orbit Festival", "Aquatica, Kolkata", "Music", 1499, 86),
    ("PLAY", "The Last Act", "Academy of Fine Arts, Kolkata", "Theatre", 550, 9),
    ("RUN", "City Strides 10K", "Eco Park, Kolkata", "Sports", 750, 120),
    ("FORM", "Form & Function", "Biswa Bangla, Kolkata", "Conference", 999, 32),
    ("LATE", "After Hours", "Someplace Else, Kolkata", "Music", 850, 0),
    ("INK", "Ink & Paper", "Experimenter, Kolkata", "Workshop", 450, 15),
]


def seed(path):
    create_app(path)
    with database(path) as db:
        for i, (code, name, venue, category, price, seats) in enumerate(shows):
            start = datetime.now(timezone.utc).replace(
                hour=13, minute=30, second=0, microsecond=0
            ) + timedelta(days=4 + i * 3)
            db.execute(
                "INSERT OR IGNORE INTO events(code,name,venue,category,starts_at,cents,seats) VALUES(?,?,?,?,?,?,?)",
                (code, name, venue, category, utc(start), price * 100, seats),
            )


if __name__ == "__main__":
    path = os.getenv("ENCORE_DB", "encore.db")
    if sys.argv[1:] == ["seed"]:
        seed(path)
    elif len(sys.argv) == 3 and sys.argv[1] == "promote":
        create_app(path)
        with database(path) as db:
            if not db.execute(
                "UPDATE users SET admin=1 WHERE email=?", (sys.argv[2].lower(),)
            ).rowcount:
                sys.exit("Register first")
        print("Admin enabled. Sign out and back in.")
    else:
        sys.exit("Use seed or promote EMAIL")
