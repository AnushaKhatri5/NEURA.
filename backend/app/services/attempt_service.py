# app/services/attempt_service.py(Handles a submitted answer from start to finish)

from NEURA.backend.app.db.models import user
from NEURA.backend.app.db.models import user
from fastapi import HTTPException
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from app.db.models import Question, QuestionConcept, Attempt, AttemptConcept
from app.db.models.learner import MasteryState
from app.bkt import bkt_update, p

# grades, stores attempt, updates mastery states for all concepts linked to the question, returns a summary of changes and the new revision number of the student's plan i.e save before/after
def record_attempt(db: Session, user, body) -> dict: 
    q = db.get(Question, body.question_id) #load the question
    if q is None:
        raise HTTPException(404, "Question not found")

    correct = body.selected_option == q.answer_key

    #graded on the server
    attempt = Attempt(student_id= user.id, question_id=q.id, selected_option=body.selected_option, correct=correct, hints=body.hints_used, response_time_s=body.response_time_s)
    db.add(attempt)
    db.flush()  #gives attempt.id without committing, i.e not saved yet

    changes=[]
    links = db.scalars(select(QuestionConcept).where(QuestionConcept.question_id == q.id)).all()
    #For each concept: load the student’s mastery row (or create one at 30%), remember the old value, call bkt_update, add 1 to evidence count, and save an AttemptConcept row with before and after.
    for link in links:
        ms= db.get(MasteryState, (user.id, link.concept_id))
        if ms is None:
            ms = MasteryState(student_id=user.id, concept_id=link.concept_id, estimated_mastery=0.3, evidence_count=0) 
            db.add(ms)
        before= ms.estimated_mastery
        ms.estimated_mastery = bkt_update(before, correct)
        ms.evidence_count += 1
        db.add(AttemptConcept(attempt_id=attempt.id, concept_id=link.concept_id, mastery_before=before, mastery_after=ms.estimated_mastery))
        changes.append({"concept_id": link.concept_id, "before": round(before*100), "after": round(ms.estimated_mastery*100)})

    db.commit()  #every thing saved together
    revision = db.scalar(select(func.count()).select_from(Attempt).where(Attempt.student_id == user.id))
    return {"correct": correct, "explanation": q.explanation, "mastery_changes": changes, "plan_revision": revision} #plan revision is the number of attempts by this student
            
                      
