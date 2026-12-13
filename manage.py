import os, sys
from datetime import datetime, timedelta, timezone
from markets import country_for
from app import create_app, database
from models import utc

coordinates = [
    (22.5644, 88.4665),
    (22.543, 88.3454),
    (22.5987, 88.4717),
    (22.578, 88.473),
    (22.554, 88.352),
    (22.519, 88.353),
    (40.7505, -73.9934),
    (51.5009, -0.1774),
    (35.7056, 139.7519),
    (-33.8568, 151.2153),
    (19.055, 72.866),
    (28.59, 77.233),
]
shows = [
    ("ORB", "Orbit Festival", "Aquatica, Kolkata", "Music", 1499, 86),
    ("PLAY", "The Last Act", "Academy of Fine Arts, Kolkata", "Theatre", 550, 9),
    ("RUN", "City Strides 10K", "Eco Park, Kolkata", "Sports", 750, 120),
    ("FORM", "Form & Function", "Biswa Bangla, Kolkata", "Conference", 999, 32),
    ("LATE", "After Hours", "Someplace Else, Kolkata", "Music", 850, 0),
    ("INK", "Ink & Paper", "Experimenter, Kolkata", "Workshop", 450, 15),
    ("NYC", "Midnight Pulse", "Madison Square Garden, New York", "Music", 55, 96),
    ("LON", "Strings in Spring", "Royal Albert Hall, London", "Music", 35, 78),
    ("TYO", "Dome Finals", "Tokyo Dome, Tokyo", "Sports", 4200, 112),
    ("SYD", "Pacific Ballet", "Sydney Opera House, Sydney", "Theatre", 69, 90),
    ("BOM", "Monsoon Sessions", "Jio World Centre, Mumbai", "Music", 1299, 108),
    ("DEL", "Capital Comedy", "India Habitat Centre, New Delhi", "Theatre", 799, 72),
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

            db.execute(
                "UPDATE events SET venue_type=?,country=?,city=?,latitude=?,longitude=? WHERE code=? AND venue=? AND city='' AND latitude IS NULL",
                (
                    "ground"
                    if code in ("RUN", "ORB")
                    else "stadium"
                    if code in ("NYC", "TYO")
                    else "indoor",
                    country_for(venue.split(", ")[-1]),
                    venue.split(", ")[-1],
                    *coordinates[i],
                    code,
                    venue,
                ),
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
