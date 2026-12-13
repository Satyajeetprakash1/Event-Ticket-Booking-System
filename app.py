import hashlib, secrets, sqlite3, time
from contextlib import contextmanager
from fastapi import FastAPI, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field

@contextmanager
def database(path,write=False):
    db=sqlite3.connect(path,timeout=10)
    db.row_factory=sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys=ON")
        with db:
            if write:
                db.execute("BEGIN IMMEDIATE")
            yield db
    finally:
        db.close()

class Credentials(BaseModel):
    email:str=Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",max_length=254)
    password:str=Field(min_length=8,max_length=256)

def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

def password_hash(password,salt):
    return hashlib.scrypt(password.encode(),salt=salt,n=2**15,r=8,p=1,maxmem=67108864)

def create_app(path="encore.db",test_admin=None):
    api=FastAPI(title="Encore")
    with database(path) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,salt BLOB,hash BLOB,admin INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES users,expires REAL);
        """)

    def current(auth:HTTPAuthorizationCredentials=Depends(HTTPBearer())):
        with database(path) as db:
            row=db.execute("SELECT users.* FROM sessions JOIN users ON users.id=user_id WHERE token=? AND expires>?",(digest(auth.credentials),time.time())).fetchone()
            if not row: raise HTTPException(401,"Please sign in again")
            return row

    def admin(user=Depends(current)):
        if not user["admin"]: raise HTTPException(403,"Admin only")

    def authenticate(body,register):
        email=body.email.lower()
        with database(path) as db:
            row=db.execute("SELECT * FROM users WHERE email=?",(email,)).fetchone()
            salt=row["salt"] if row else secrets.token_bytes(16)
            hashed=password_hash(body.password,salt)
            if register:
                try:
                    db.execute("INSERT INTO users(email,salt,hash,admin) VALUES(?,?,?,?)",(email,salt,hashed,email==test_admin))
                except sqlite3.IntegrityError:
                    raise HTTPException(409,"Email already registered")
                row=db.execute("SELECT * FROM users WHERE email=?",(email,)).fetchone()
            elif not row or not secrets.compare_digest(hashed,row["hash"]):
                raise HTTPException(401,"Invalid email or password")
            token=secrets.token_urlsafe(32)
            db.execute("INSERT INTO sessions VALUES(?,?,?)",(digest(token),row["id"],time.time()+86400))
            return dict(token=token,email=email,admin=bool(row["admin"]))

    @api.post("/api/auth/register",status_code=201)
    def register(body:Credentials): return authenticate(body,True)

    @api.post("/api/auth/login")
    def login(body:Credentials): return authenticate(body,False)

    @api.post("/api/auth/logout")
    def logout(auth:HTTPAuthorizationCredentials=Depends(HTTPBearer())):
        with database(path) as db:
            db.execute("DELETE FROM sessions WHERE token=?",(digest(auth.credentials),))

    @api.get("/api/events")
    def events(user=Depends(current)): return []

    @api.post("/api/events")
    @api.put("/api/events/{id}")
    @api.delete("/api/events/{id}")
    @api.post("/api/events/{id}/add-seats")
    def manage(_=Depends(admin)): raise HTTPException(501)
    return api
