"""End-to-end test against an isolated, real HTTP server and built SPA."""

import os, subprocess, sys, time, tempfile, socket
from playwright.sync_api import sync_playwright, expect
from app import database
from manage import seed


def run(url, path):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.getenv("CHROMIUM"), args=["--no-sandbox"]
        )
        p = browser.new_page(
            viewport={"width": 1440, "height": 1060}, timezone_id="Asia/Kolkata"
        )
        p.set_default_timeout(10000)
        errors = []
        p.on("pageerror", lambda error: errors.append(str(error)))

        def click(label):
            p.get_by_role("button", name=label, exact=True).first.click()

        def fill(label, value):
            (p.locator("dialog") if p.locator("dialog").count() else p).get_by_label(
                label, exact=True
            ).fill(value)

        def credentials():
            fill("Email", "demo@example.org")
            fill("Password", "browser-only-example")

        def shot(name):
            if "--screenshots" in sys.argv:
                p.evaluate("document.fonts.ready")
                p.screenshot(path=f"docs/{name}.png")

        p.goto(url)
        p.wait_for_timeout(650)
        shot("login")
        click("Register")
        credentials()
        click("Create account")
        expect(p.locator("article")).to_have_count(12)
        expect(p.locator(".intro")).to_be_visible()
        p.wait_for_timeout(800)
        expect(p.get_by_text("Skip intro")).to_have_count(0)
        shot("intro")
        expect(p.locator(".intro")).to_have_count(0)
        posters=p.locator("article .poster[data-scene]")
        expect(posters).to_have_count(12)
        assert len(set(posters.evaluate_all("nodes => nodes.map(n => n.dataset.scene)")))==12
        assert posters.evaluate_all("""async nodes => {
          const images = nodes.map(n => n.querySelector('img'))
          await Promise.all(images.map(img => img.decode()))
          return images.every(img => img.naturalWidth === 1536)
        }""")
        shot("discover")
        if "--screenshots" in sys.argv:
            p.screenshot(path="docs/catalogue.png",full_page=True)
        fill("Search events","concerts in Kolkata under ₹1,500 for 3 people")
        expect(p.locator("article")).to_have_count(1)
        expect(p.locator("article")).to_contain_text("Orbit Festival")
        fill("Search events","")
        expect(p.locator("article")).to_have_count(12)
        p.get_by_label("Country", exact=True).select_option(label="United States")
        expect(p.locator("article")).to_have_count(1)
        p.get_by_label("Country", exact=True).select_option(label="India")
        expect(p.locator("article")).to_have_count(8)
        click("Save Orbit Festival to favourites")
        expect(p.locator(".matches")).to_be_visible()
        click("Saved")
        expect(p.locator("article")).to_have_count(1)
        click("Discover")
        expect(p.locator("article")).to_have_count(12)
        for query, layout in [
            ("Eco Park", "Open ground"),
            ("Tokyo Dome", "Stadium"),
            ("The Last Act", "Indoor hall"),
        ]:
            fill("Search events", query)
            expect(p.locator("article")).to_have_count(1)
            expect(p.locator("article")).to_contain_text(query)
            click("Explore 3D · " + layout)
            expect(p.locator(".viewport canvas")).to_be_visible(timeout=20000)
            p.wait_for_timeout(800)
            shot(layout.split()[0].lower())
            click("Outside")
            p.wait_for_timeout(850)
            if layout == "Stadium":
                shot("outside")
            click("Audience")
            click("Stage")
            if layout == "Open ground":
                click("Add admission")
                click("Add admission")
                expect(p.locator(".quantity")).to_contain_text("2 tickets")
            click("Close")
        fill("Search events", "The Last Act")
        expect(p.locator("article")).to_have_count(1)
        click("Explore 3D · Indoor hall")
        click("Venue map")
        expect(p.locator(".map")).to_be_visible()
        if "--check-map" in sys.argv:
            p.wait_for_timeout(6000)
            print(
                "Map status",
                p.locator(".booking [role=status]").first.inner_text(),
                flush=True,
            )
        click("3D seats")
        click("Find seats")
        expect(p.locator(".floor [aria-pressed=true]")).to_have_count(2)
        p.wait_for_timeout(450)
        shot("seating")
        click("Continue to payment")
        click("Credit or debit card")
        p.wait_for_timeout(450)
        shot("payment")
        click("Confirm demo payment")
        expect(p.get_by_text("Confirmed", exact=True)).to_be_visible()
        expect(p.locator(".pass svg")).to_have_count(1)
        click("Save ticket")
        click("Saved tickets")
        expect(p.locator(".pass")).to_have_count(1)
        click("My bookings")
        expect(p.get_by_text("Cancel", exact=True)).to_be_visible()
        expect(p.locator("article .poster")).to_have_attribute("data-scene","PLAY")
        shot("tickets")
        click("Get directions")
        expect(p.get_by_role("link",name="Navigate in Google Maps")).to_have_attribute("href",__import__("re").compile(".*Academy.*Kolkata.*"))
        click("Walk")
        expect(p.get_by_role("link",name="Navigate in Google Maps")).to_have_attribute("href",__import__("re").compile(".*travelmode=walking.*"))
        if "--ride" in sys.argv:
            p.context.grant_permissions(["geolocation"])
            p.context.set_geolocation({"latitude":22.56,"longitude":88.35})
            p.route("https://api.mapbox.com/directions/**",lambda route:route.fulfill(json={"routes":[{"distance":2160,"duration":1500,"geometry":{"type":"LineString","coordinates":[[88.35,22.56],[88.3454,22.543]]},"legs":[{"steps":[{"maneuver":{"instruction":"Walk south"}}]}]}]}))
            click("Start live trip")
            expect(p.get_by_text("Walk south")).to_be_visible()
            click("Stop live trip")
            expect(p.get_by_text("Walk south")).to_have_count(0)
        click("Close directions")
        with p.expect_download() as download:
            p.get_by_text("Add to calendar").click()
        assert "SUMMARY:The Last Act" in download.value.path().read_text()
        click("Cancel")
        click("Cancel booking")
        expect(p.get_by_text("Cancelled", exact=True)).to_be_visible()
        click("Discover")
        fill("Search events", "Eco Park")
        expect(p.locator("article")).to_have_count(1)
        click("Book")
        click("Capacity")
        click("Add admission")
        click("Add admission")
        click("Continue to payment")
        click("UPI")
        click("Confirm demo payment")
        expect(p.locator(".pass svg")).to_have_count(1)
        click("Discover")
        fill("Search events", "Eco Park")
        expect(p.locator("article")).to_have_count(1)
        click("Book")
        click("Capacity")
        click("Add admission")
        click("Continue to payment")
        click("UPI")
        click("Confirm demo payment")
        expect(p.locator(".pass svg")).to_have_count(2)
        assert len(set(p.locator(".pass code").all_text_contents())) == 2
        shot("repeat")
        click("Sign out")
        with database(path) as db:
            db.execute("UPDATE users SET admin=1")
        credentials()
        click("Sign in")
        expect(p.locator(".intro")).to_have_count(0)
        click("New event")
        for label, value in [
            ("Event name", "Opening night"),
            ("Event code", "ABC"),
            ("Venue", "Studio"),
            ("City", "London"),
            ("Latitude", "51.5"),
            ("Longitude", "-0.2"),
            ("Category", "Drama"),
            ("Starts", "2034-01-01T19:00"),
            ("Price", "20"),
            ("Available seats", "0"),
        ]:
            fill(label, value)
        shot("admin")
        click("Save event")
        expect(p.locator("dialog")).to_have_count(0)
        fill("Search events", "opening")
        expect(p.locator("article")).to_have_count(1)
        expect(p.get_by_role("button", name="Sold out")).to_be_disabled()
        click("Add seats")
        fill("Extra seats", "8")
        click("Save seats")
        expect(p.get_by_role("button", name="Book", exact=True)).to_be_enabled()
        click("Edit")
        fill("Event name", "Opening act")
        click("Save event")
        expect(p.locator("dialog")).to_have_count(0)
        expect(p.get_by_role("heading", name="Opening act", exact=True)).to_be_visible()
        click("Delete")
        click("Delete event")
        expect(p.locator("article")).to_have_count(0)
        fill("Search events", "")
        expect(p.locator("article")).to_have_count(12)
        p.set_viewport_size({"width": 390, "height": 844})
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        shot("mobile")
        assert not errors, errors
        browser.close()
        print(
            "PASS Chromium: register, search, purchase, cancel, login, admin CRUD, seats, mobile width"
        )


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as d:
        path = d + "/test.db"
        seed(path)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        proc = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "server:app",
                "--port",
                str(port),
                "--log-level",
                "warning",
            ],
            env=os.environ | {"ENCORE_DB": path},
        )
        try:
            for _ in range(100):
                try:
                    socket.create_connection(("127.0.0.1", port), 0.2).close()
                    break
                except OSError:
                    time.sleep(0.1)
            run(f"http://127.0.0.1:{port}", path)
        finally:
            proc.terminate()
            proc.wait()
