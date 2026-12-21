# backend/app/routers/planner.py
from datetime import date
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.services.planner import ConceptState, build_plan

router = APIRouter(prefix="/planner", tags=["planner"])

class PlanRequest(BaseModel):
    user_id: int          # replace with the logged-in user later
    course_id: int
    mode: str             # "exam" | "normal"
    exam_date: date | None = None
    minutes_per_day: int = 120

@router.post("/generate")
def generate(req: PlanRequest, db: Session = Depends(get_db)):
    rows = db.execute(text("""
        SELECT c.id, c.name, c.exam_weight, c.course_priority,
               COALESCE(m.p_mastery, 0.2) AS p,
               COALESCE(m.evidence_count, 0) AS evidence,
               m.last_practiced_at
        FROM concept c
        LEFT JOIN mastery_state m
               ON m.concept_id = c.id AND m.user_id = :uid
        WHERE c.course_id = :cid
    """), {"uid": req.user_id, "cid": req.course_id}).all()

    rels = db.execute(text("""
        SELECT concept_id, prerequisite_id FROM concept_relation
        WHERE status = 'approved'
    """)).all()
    prereqs: dict[int, list[int]] = {}
    for cid, pid in rels:
        prereqs.setdefault(cid, []).append(pid)

    concepts = [ConceptState(
        id=r.id, name=r.name, exam_weight=float(r.exam_weight),
        course_priority=r.course_priority, p=float(r.p), evidence=r.evidence,
        last_practiced=r.last_practiced_at.date() if r.last_practiced_at else None,
        prereq_ids=prereqs.get(r.id, []),
    ) for r in rows]

    return build_plan(concepts, req.mode, date.today(),
                      req.exam_date, req.minutes_per_day)