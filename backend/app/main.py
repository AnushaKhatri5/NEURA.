from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app=FastAPI(title="Neura API", version="0.1.0")

app.add_middleware(
    CORSMiddleware, 
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1):\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# testing if backend is connected
@app.get("/health")
def health():
    return {"status":"ok"}

from sqlalchemy import select
from sqlalchemy.orm import Session
from fastapi import Depends
from app.db.session import get_db
from app.db.models import Concept
 
#testing if database is connected 
@app.get("/health/concepts")
def health_concepts(db: Session = Depends(get_db)):
    return [c.name for c in db.scalars(select(Concept).limit(5))]
from app.routers import auth
app.include_router(auth.router)
