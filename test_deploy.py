import os, tempfile, unittest, subprocess, sys
class Deployment(unittest.TestCase):
    def test_vercel(self):
        with tempfile.TemporaryDirectory() as d:
            subprocess.run([sys.executable,"-c","""
from fastapi.testclient import TestClient
from server import app
client=TestClient(app)
origin="https://event-ticket-booking-system-five-omega.vercel.app"
headers={"Origin":origin,"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"content-type,authorization,idempotency-key"}
r=client.options("/api/auth/register",headers=headers)
assert r.headers.get("access-control-allow-origin")==origin
assert client.get("/api/health").json()=={"status":"ok"}
body={"email":"demo@example.org","password":"demo-only-password"}
for route,status in [('register',201),('login',200)]:
    r=client.post("/api/auth/"+route,json=body,headers={"Origin":origin})
    assert r.status_code==status and r.json()['token']
    assert r.headers["access-control-allow-origin"]==origin
"""],env=os.environ|{"ENCORE_DB":d+"/demo.db"},check=True)
