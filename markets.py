import json
from pathlib import Path

currencies = json.loads(
    Path(__file__).with_name("countries.json").read_text(encoding="utf-8")
)
locations = {
    "New York": "United States",
    "London": "United Kingdom",
    "Tokyo": "Japan",
    "Sydney": "Australia",
}


def country_for(city):
    return locations.get(city, "India")


def migrate(db):
    if "country" not in {r[1] for r in db.execute("PRAGMA table_info(events)")}:
        db.execute("ALTER TABLE events ADD COLUMN country TEXT DEFAULT 'India'")
        for city, country in locations.items():
            db.execute("UPDATE events SET country=? WHERE city=?", (country, city))
        # Update original demo prices once. Existing receipts retain their INR amounts.
        for code, old, new in [
            ("NYC", 4250, 55),
            ("LON", 3100, 35),
            ("TYO", 2200, 4200),
            ("SYD", 3700, 69),
        ]:
            db.execute(
                "UPDATE events SET cents=? WHERE code=? AND cents=? AND country!='India'",
                (new * 100, code, old * 100),
            )
        db.execute("ALTER TABLE bookings ADD COLUMN currency TEXT DEFAULT 'INR'")
        db.execute("ALTER TABLE bookings ADD COLUMN payment_method TEXT")
    db.execute(
        "CREATE TABLE IF NOT EXISTS account_pass(user_id INTEGER PRIMARY KEY REFERENCES users,reference TEXT UNIQUE NOT NULL)"
    )
    db.execute(
        "INSERT INTO account_pass SELECT id,hex(randomblob(12)) FROM users WHERE id NOT IN (SELECT user_id FROM account_pass)"
    )
    db.execute("""CREATE TRIGGER IF NOT EXISTS assign_pass AFTER INSERT ON users BEGIN
        INSERT INTO account_pass VALUES(NEW.id,hex(randomblob(12)));
        END""")
