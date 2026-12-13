import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from app import create_app, database


def when(days):
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


event = dict(
    code="ART1",
    name="Ink",
    venue="Hall",
    category="Art",
    starts_at=when(2),
    price=9.99,
    seats=4,
)


class API(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.path = d.name + "/events.db"
        self.c = TestClient(create_app(self.path))
        self.admin = self.register("admin")
        with database(self.path) as db:
            db.execute("UPDATE users SET admin=1 WHERE email='admin@example.org'")
        self.user = self.register("visitor")

    def register(self, name):
        body = dict(email=name + "@example.org", password="longEnough!", role="admin")
        r = self.c.post("/api/auth/register", json=body)
        self.assertEqual(r.status_code, 201, r.text)
        return {"Authorization": "Bearer " + r.json()["token"]}

    def test_login_and_persistence(self):
        client = TestClient(create_app(self.path))
        for password, status in [("longEnough!", 200), ("invalid!", 401)]:
            r = client.post(
                "/api/auth/login",
                json=dict(email="visitor@example.org", password=password),
            )
            self.assertEqual(r.status_code, status)
            if status == 200:
                self.assertFalse(r.json()["admin"])
        self.assertEqual(
            client.post(
                "/api/auth/register",
                json=dict(email="VISITOR@example.org", password="longEnough!"),
            ).status_code,
            409,
        )

    def test_protected(self):
        for headers in [{}, {"Authorization": "Bearer nope"}]:
            self.assertEqual(
                self.c.get("/api/events", headers=headers).status_code, 401
            )
        for method, path, data in [
            ("post", "", event),
            ("put", "/1", event),
            ("delete", "/1", {}),
            ("post", "/1/add-seats", {"seats": 2}),
        ]:
            self.assertEqual(
                self.c.request(
                    method, "/api/events" + path, headers=self.user, json=data
                ).status_code,
                403,
            )

    def request(
        self, method, path="/events", data=None, status=200, headers=None, params=None
    ):
        r = self.c.request(
            method,
            "/api" + path,
            json=data,
            headers=headers or self.admin,
            params=params,
        )
        self.assertEqual(r.status_code, status, r.text)
        return r.json()

    def add(self, **changes):
        return self.request("POST", data=event | changes, status=201)

    def test_catalog(self):
        self.add()
        self.add(
            code="B",
            name="Jazz",
            venue="Lake",
            category="Music",
            price=20,
            starts_at=when(4),
        )
        self.add(code="C", starts_at=when(-1))
        self.assertEqual(len(self.request("GET")), 2)
        for params in [
            dict(name="in"),
            dict(venue="all"),
            dict(category="art"),
            dict(q="ink"),
            dict(max_price=10),
            dict(date_to=when(3)[:10]),
        ]:
            self.assertEqual(
                [
                    e["code"]
                    for e in self.request("GET", "/events/search", params=params)
                ],
                ["ART1"],
            )
        self.assertEqual(
            self.request(
                "GET",
                "/events/search",
                params=dict(min_price=20, date_from=when(3)[:10]),
            )[0]["code"],
            "B",
        )

    def test_code_and_inventory(self):
        self.add()
        self.add(code="B")
        self.request("POST", data=event | dict(code=" art1 "), status=409)
        self.request("PUT", "/events/2", event, 409)
        self.request("PUT", "/events/1", dict(name="Ink II"))
        self.request("POST", "/events/1/add-seats", dict(seats=0), 422)
        self.request("POST", "/events/1/add-seats", dict(seats=5))
        self.request("DELETE", "/events/2")
        (row,) = self.request("GET")
        self.assertEqual((row["name"], row["seats"]), ("Ink II", 9))

    def book(self, n=1, status=201, headers=None):
        return self.request(
            "POST", "/events/1/book", dict(tickets=n), status, headers or self.user
        )

    def cancel(self, status=200, headers=None):
        return self.request(
            "POST", "/bookings/1/cancel", None, status, headers or self.user
        )

    def seats(self):
        return self.request("GET")[0]["seats"]

    def test_strict_quantity(self):
        self.add()
        for value in [0, -1, 1.5, True, "2", None, 1.0]:
            self.book(value, 422)
        self.book(5, 409)
        self.assertEqual(self.seats(), 4)
        self.assertEqual(self.request("GET", "/bookings/me", headers=self.user), [])

    def test_lifecycle(self):
        self.add()
        receipt = self.book(3)
        self.assertEqual(self.seats(), 1)
        self.assertEqual(receipt["status"], "confirmed")
        self.assertTrue(receipt["booked_at"])
        self.request("PUT", "/events/1", dict(price=100))
        self.request("DELETE", "/events/1", status=409)
        self.assertEqual(self.request("GET", "/bookings/me"), [])
        self.cancel(403, self.admin)
        self.assertEqual(self.seats(), 1)
        self.cancel()
        self.cancel(409)
        self.assertEqual(self.seats(), 4)
        (b,) = self.request("GET", "/bookings/me", headers=self.user)
        self.assertEqual(
            (b["total"], b["tickets"], b["status"]), (29.97, 3, "cancelled")
        )

    def test_started(self):
        self.add()
        self.book()
        self.request("PUT", "/events/1", dict(starts_at=when(-1)))
        self.book(status=409)
        self.cancel(409)

    def test_last_seat(self):
        self.add(seats=1)
        with ThreadPoolExecutor(2) as pool:
            statuses = list(
                pool.map(
                    lambda h: (
                        self.c.post(
                            "/api/events/1/book", headers=h, json=dict(tickets=1)
                        ).status_code
                    ),
                    [self.admin, self.user],
                )
            )
        self.assertEqual(sorted(statuses), [201, 409])
        self.assertEqual(self.seats(), 0)

    def test_replay(self):
        self.add()
        headers = self.user | {"Idempotency-Key": "request-1"}
        self.assertEqual(self.book(headers=headers), self.book(headers=headers))
        self.book(2, 409, headers)
        self.assertEqual(self.seats(), 3)

    def test_missing_records_and_revoked_session(self):
        self.request("DELETE", "/events/77", status=404)
        self.request("PUT", "/events/77", {}, 422)
        self.request("POST", "/bookings/77/cancel", status=404)
        self.request("POST", "/auth/logout", headers=self.user)
        self.request("GET", headers=self.user, status=401)

    def test_simultaneous_cancellation(self):
        self.add()
        self.book(4)

        def attempt(_):
            return self.c.post("/api/bookings/1/cancel", headers=self.user).status_code

        with ThreadPoolExecutor(2) as pool:
            self.assertEqual(sorted(pool.map(attempt, range(2))), [200, 409])
        self.assertEqual(self.seats(), 4)

    def test_reserved_seats(self):
        self.add(city="New York", latitude=40.75, longitude=-73.99)
        self.assertEqual(
            self.request("GET", "/events/search", params={"city": "Kolkata"}), []
        )

        def reserve(*ids, status=201):
            return self.request(
                "POST",
                "/events/1/book",
                dict(tickets=len(ids), seat_ids=list(ids)),
                status,
                self.user,
            )

        first = reserve(1, 3)
        self.assertEqual(first["seat_ids"], [1, 3])
        reserve(3, 4, status=409)
        reserve(5, status=409)
        reserve(2)
        self.cancel()
        self.assertEqual(self.request("GET", "/events/1/seats")["taken"], [2])
        self.assertNotEqual(reserve(1)["reference"], first["reference"])
        reserve(2, status=409)

    def test_race_same_seat(self):
        self.add()

        def attempt(h):
            return self.c.post(
                "/api/events/1/book", headers=h, json={"tickets": 1, "seat_ids": [3]}
            ).status_code

        with ThreadPoolExecutor(2) as pool:
            self.assertEqual(
                sorted(pool.map(attempt, [self.user, self.admin])), [201, 409]
            )
        self.assertEqual(self.seats(), 3)

    def test_legacy_receipt_and_invalid_selection(self):
        self.add()
        self.book(2)
        with database(self.path) as db:
            db.execute("DROP TABLE passes")
        self.c = TestClient(create_app(self.path))
        self.assertEqual(self.request("GET", "/events/1/seats")["taken"], [1, 2])
        self.request("POST", "/events/1/book", dict(tickets=2, seat_ids=[3, 3]), 422)
        self.assertEqual(self.seats(), 2)
        self.cancel()
        self.assertEqual(self.seats(), 4)

    def test_booking_pass_and_demo_payment(self):
        self.add(country="United States", city="New York", seats=20)
        self.add(code="USA2", country="United States", city="Boston")
        self.add(code="JP", country="Japan", price=2900)
        rows = self.request(
            "GET", "/events/search", params={"country": "United States"}
        )
        self.assertEqual({r["city"] for r in rows}, {"New York", "Boston"})
        self.assertEqual(rows[0]["currency"], "USD")
        self.request(
            "POST", "/events/1/book", dict(tickets=1, payment_method="fake"), 422
        )
        self.request(
            "POST",
            "/events/1/book",
            dict(tickets=1, quoted_price=5, payment_method="UPI"),
            409,
        )
        first = self.request(
            "POST",
            "/events/1/book",
            dict(tickets=10, payment_method="Card"),
            201,
            self.user,
        )
        self.assertEqual(first["payment_method"], "Card")
        self.assertEqual(len(first["seat_ids"]), 10)
        self.assertNotEqual(first["reference"], self.book()["reference"])
        self.assertNotEqual(
            first["reference"], self.book(headers=self.admin)["reference"]
        )
        self.assertEqual(self.request("GET", "/bookings/me")[0]["currency"], "USD")

    def test_ground_capacity_and_reference(self):
        self.add(venue_type="ground", seats=3)
        self.assertEqual(self.request("GET")[0]["venue_type"], "ground")
        a = self.book(2)
        b = self.book(1)
        self.assertNotEqual(a["reference"], b["reference"])
        self.book(1, 409)
        self.cancel()
        self.assertEqual(self.seats(), 2)
        self.request("PUT", "/events/1", dict(venue_type="stadium"), 409)
        c = TestClient(create_app(self.path))
        rows = c.get("/api/bookings/me", headers=self.user).json()
        self.assertEqual(rows[0]["reference"], b["reference"])
        self.assertEqual(rows[1]["status"], "cancelled")

    def test_ticket_destination(self):
        self.add(latitude=22.543,longitude=88.3454)
        self.book()
        booking,=self.request("GET","/bookings/me",headers=self.user)
        self.assertEqual((booking["latitude"],booking["longitude"]),(22.543,88.3454))
        self.assertEqual(self.request("GET","/bookings/me"),[])
