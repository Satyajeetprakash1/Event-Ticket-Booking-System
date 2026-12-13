import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from app import create_app

def when(days):
    return (datetime.now(timezone.utc)+timedelta(days=days)).isoformat()

event=dict(code="ART1",name="Ink",venue="Hall",category="Art",starts_at=when(2),price=9.99,seats=4)

class API(unittest.TestCase):
    def setUp(self):
        d=tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.path=d.name+"/events.db"
        self.c=TestClient(create_app(self.path,"admin@example.org"))
        self.admin=self.register("admin")
        self.user=self.register("visitor")

    def register(self,name):
        body=dict(email=name+"@example.org",password="longEnough!",role="admin")
        r=self.c.post("/api/auth/register",json=body)
        self.assertEqual(r.status_code,201,r.text)
        return {"Authorization":"Bearer "+r.json()["token"]}

    def test_login_and_persistence(self):
        client=TestClient(create_app(self.path))
        for password,status in [("longEnough!",200),("invalid!",401)]:
            r=client.post("/api/auth/login",json=dict(email="visitor@example.org",password=password))
            self.assertEqual(r.status_code,status)
            if status==200:
                self.assertFalse(r.json()["admin"])
        self.assertEqual(client.post("/api/auth/register",json=dict(email="VISITOR@example.org",password="longEnough!")).status_code,409)

    def test_protected(self):
        for headers in [{},{"Authorization":"Bearer nope"}]:
            self.assertEqual(self.c.get("/api/events",headers=headers).status_code,401)
        for method,path,data in [('post','',event),('put','/1',event),('delete','/1',{}),('post','/1/add-seats',{'seats':2})]:
            self.assertEqual(self.c.request(method,"/api/events"+path,headers=self.user,json=data).status_code,403)
